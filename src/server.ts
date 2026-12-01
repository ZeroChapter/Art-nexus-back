import 'dotenv/config';
import express, { Request, Response } from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import compression from 'compression';
import multer from 'multer';
import { Product } from './models/Product.js';
import { Carousel } from './models/Carousel.js';
import {
    getAllProductsFull,
    getProductsList,
    getProductById,
    invalidateProductCache,
} from './services/productService.js';
import {
    processAndStoreImage,
    deleteStoredImage,
    getUploadDir,
    ensureUploadDir,
    UploadError,
} from './services/uploadService.js';
import { submitOrder, startPendingOrderRetryWorker } from './services/orderService.js';
import { isEmailConfigured } from './services/emailService.js';
import { isTelegramConfigured } from './services/telegramService.js';
import { setPublicCache, setImmutableCache } from './middleware/cacheHeaders.js';
import { isAdminRequest, requireAdmin } from './middleware/requireAdmin.js';
import { getCached, setCached, CACHE_TTL_MS, invalidateCache } from './utils/memoryCache.js';
import { toDetailDto } from './utils/productDto.js';
import {
    createProductFromColors,
    updateProductFromColors,
    ProductWriteError,
} from './services/splitProductColors.js';

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/art-nexus';

if (!process.env.ADMIN_API_KEY) {
    console.warn('⚠️  ADMIN_API_KEY is not set — mutating API routes are disabled');
}
if (!isTelegramConfigured()) {
    console.warn('⚠️  Telegram credentials or gateway not configured — notifications will be queued');
}
if (!isEmailConfigured()) {
    console.warn('⚠️  SMTP_USER / SMTP_PASS not set — email notifications will be queued');
}
const CAROUSEL_CACHE_KEY = 'carousel:slides';

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        if (!file.mimetype.startsWith('image/')) {
            cb(new Error('Допустимы только изображения'));
            return;
        }
        cb(null, true);
    },
});

app.use(cors());
app.use(compression());
app.use(express.json({ limit: '2mb' }));

ensureUploadDir().catch((err) => console.error('Upload dir init error:', err));
app.use('/uploads', setImmutableCache(), express.static(getUploadDir()));

mongoose.connect(MONGO_URI)
    .then(() => {
        console.log('✅ MongoDB connected successfully');
        startPendingOrderRetryWorker();
    })
    .catch((err) => console.error('❌ MongoDB connection error:', err));

app.post('/api/orders', async (req: Request, res: Response) => {
    try {
        const result = await submitOrder(req.body);

        if (result.status === 'sent') {
            return res.status(201).json({ message: 'Заказ успешно отправлен менеджеру' });
        }

        return res.status(201).json({
            message: 'Заказ принят и будет отправлен менеджеру при восстановлении связи',
            queued: true,
            id: result.id,
            telegramSent: result.telegramSent,
            emailSent: result.emailSent,
        });
    } catch (error: any) {
        console.error('❌ Order Error:', error.message);

        if (error.code === 'TELEGRAM_NOT_CONFIGURED') {
            return res.status(503).json({
                message: 'Сервис заказов временно недоступен: не настроен Telegram',
            });
        }

        if (error.code === 'INVALID_ORDER') {
            return res.status(400).json({ message: 'Некорректные данные заказа' });
        }

        res.status(500).json({
            message: 'Ошибка при оформлении заказа',
            detail: error.message,
        });
    }
});

function includeHiddenProducts(req: Request): boolean {
    const scope = req.query.scope;
    const value = Array.isArray(scope) ? scope[0] : scope;
    return value === 'admin' && isAdminRequest(req);
}

app.get('/api/goods/list', setPublicCache(60), async (req: Request, res: Response) => {
    try {
        const goods = await getProductsList(includeHiddenProducts(req));
        res.json(goods);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при получении каталога' });
    }
});

app.get('/api/goods', setPublicCache(60), async (req: Request, res: Response) => {
    try {
        const goods = await getAllProductsFull(includeHiddenProducts(req));
        res.json(goods);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при получении товаров' });
    }
});

app.get('/api/goods/:id', setPublicCache(60), async (req: Request, res: Response) => {
    try {
        const id = productIdParam(req);
        const data = await getProductById(id, includeHiddenProducts(req));
        if (!data) {
            return res.status(404).json({ message: 'Товар не найден' });
        }
        res.json(data);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при получении товара' });
    }
});

app.patch('/api/goods/reorder', requireAdmin, async (req: Request, res: Response) => {
    try {
        const { orderedIds } = req.body;

        const ops = orderedIds.map((id: string, index: number) => ({
            updateOne: {
                filter: { id: id },
                update: { $set: { order: index } },
            },
        }));

        await Product.bulkWrite(ops);
        invalidateProductCache();
        res.json({ message: 'Порядок успешно обновлен' });
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при сохранении порядка', error });
    }
});

app.post('/api/goods', requireAdmin, async (req: Request, res: Response) => {
    try {
        const savedProduct = await createProductFromColors(req.body);
        invalidateProductCache();
        res.status(201).json(toDetailDto(savedProduct as unknown as Record<string, unknown>));
    } catch (error: any) {
        const message = error instanceof ProductWriteError
            ? error.message
            : 'Ошибка при создании товара';
        res.status(400).json({ message, error: error.message });
    }
});

function productIdParam(req: Request): string {
    return decodeURIComponent(String(req.params.id ?? ''));
}

app.patch('/api/goods/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
        const updatedProduct = await updateProductFromColors(productIdParam(req), req.body);
        if (!updatedProduct) return res.status(404).json({ message: 'Товар не найден' });
        invalidateProductCache();
        res.json(toDetailDto(updatedProduct as unknown as Record<string, unknown>));
    } catch (error: any) {
        const message = error instanceof ProductWriteError
            ? error.message
            : 'Ошибка при обновлении';
        res.status(400).json({ message, error: error.message });
    }
});

app.delete('/api/goods/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
        const id = productIdParam(req);
        const deletedProduct = await Product.findOneAndDelete({ id });
        if (!deletedProduct) return res.status(404).json({ message: 'Товар не найден' });
        invalidateProductCache();
        res.json({ message: 'Товар успешно удален', id });
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при удалении', error });
    }
});

app.post('/api/uploads', requireAdmin, upload.single('file'), async (req: Request, res: Response) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'Файл не передан' });
        }

        const variants = await processAndStoreImage(req.file.buffer);
        res.status(201).json(variants);
    } catch (error: any) {
        res.status(500).json({ message: 'Ошибка загрузки изображения', error: error.message });
    }
});

app.delete('/api/uploads/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
        const id = await deleteStoredImage(decodeURIComponent(String(req.params.id)));
        res.json({ message: 'Изображение удалено', id });
    } catch (error: any) {
        if (error instanceof UploadError) {
            return res.status(error.status).json({ message: error.message });
        }
        res.status(500).json({ message: 'Ошибка при удалении изображения', error: error.message });
    }
});

app.get('/api/carousel', setPublicCache(60), async (_req, res) => {
    try {
        const cached = getCached<unknown[]>(CAROUSEL_CACHE_KEY);
        if (cached) {
            return res.json(cached);
        }

        let data = await Carousel.findOne().lean();
        if (!data) {
            data = (await Carousel.create({ slides: [] })).toObject();
        }

        const slides = data.slides ?? [];
        setCached(CAROUSEL_CACHE_KEY, slides, CACHE_TTL_MS);
        res.json(slides);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка сервера' });
    }
});

app.patch('/api/carousel', requireAdmin, async (req, res) => {
    try {
        const { slides } = req.body;
        const updated = await Carousel.findOneAndUpdate(
            {},
            { $set: { slides } },
            { new: true, upsert: true },
        );
        invalidateCache('carousel:');
        res.json(updated?.slides ?? []);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при сохранении карусели' });
    }
});

app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', message: 'Server is running' });
});

app.listen(PORT, () => {
    console.log(`🚀 Server started on http://localhost:${PORT}`);
});
