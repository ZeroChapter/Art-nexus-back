import express, { Request, Response } from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import compression from 'compression';
import dotenv from 'dotenv';
import axios from 'axios';
import multer from 'multer';
import { Product } from './models/Product.js';
import { Carousel } from './models/Carousel.js';
import {
    getAllProductsFull,
    getProductsList,
    getProductById,
    invalidateProductCache,
} from './services/productService.js';
import { processAndStoreImage, getUploadDir, ensureUploadDir } from './services/uploadService.js';
import { setPublicCache, setImmutableCache } from './middleware/cacheHeaders.js';
import { requireAdmin } from './middleware/requireAdmin.js';
import { getCached, setCached, CACHE_TTL_MS, invalidateCache } from './utils/memoryCache.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/art-nexus';

if (!process.env.ADMIN_API_KEY) {
    console.warn('⚠️  ADMIN_API_KEY is not set — mutating API routes are disabled');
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

const sendOrderToTelegram = async (orderData: any) => {
    const { items, totalPrice, customerName, phone, email, telegram, deliveryMethod } = orderData;
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    const clean = (text: any) => {
        return String(text || '—')
            .replace(/[_*`\[]/g, '\\$&');
    };

    const itemsList = items.map((item: any, index: number) => {
        const color = item.selectedColor?.colorName || '—';
        const size = item.selectedSize?.name || '—';
        const name = item.name || 'Товар без названия';
        const id = item.id || '—';
        const price = item.price || 0;

        return (
            `${index + 1}. 📦 *${clean(name)}*\n` +
            `Артикул: \`${clean(id)}\`\n` +
            `Размер: ${clean(size)}\n` +
            `Цвет: ${clean(color)}\n` +
            `Цена: ${price} ₽`
        );
    }).join('\n\n');

    const message =
        `🚀 *НОВЫЙ ЗАКАЗ ART NEXUS*\n\n` +
        `👤 *Клиент:* ${clean(customerName)}\n` +
        `📞 *Телефон:* ${clean(phone)}\n` +
        `📧 *Email:* ${clean(email)}\n` +
        `✈️ *TG:* ${clean(telegram)}\n` +
        `🚚 *Доставка:* ${clean(deliveryMethod)}\n\n` +
        `🛒 *Товары:*\n${itemsList}\n\n` +
        `💰 *ИТОГО:* ${totalPrice} ₽`;

    try {
        await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
            chat_id: chatId,
            text: message,
            parse_mode: 'Markdown',
        });
    } catch (error: any) {
        if (error.response) {
            console.error('Telegram API Error Data:', error.response.data);
        }
        throw error;
    }
};

mongoose.connect(MONGO_URI)
    .then(() => console.log('✅ MongoDB connected successfully'))
    .catch((err) => console.error('❌ MongoDB connection error:', err));

app.post('/api/orders', async (req: Request, res: Response) => {
    try {
        await sendOrderToTelegram(req.body);
        res.status(201).json({ message: 'Заказ успешно отправлен в Telegram' });
    } catch (error: any) {
        console.error('❌ Order Error:', error.message);
        res.status(500).json({ message: 'Ошибка при отправке заказа' });
    }
});

app.get('/api/goods/list', setPublicCache(60), async (_req: Request, res: Response) => {
    try {
        const goods = await getProductsList();
        res.json(goods);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при получении каталога' });
    }
});

app.get('/api/goods', setPublicCache(60), async (_req: Request, res: Response) => {
    try {
        const goods = await getAllProductsFull();
        res.json(goods);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при получении товаров' });
    }
});

app.get('/api/goods/:id', setPublicCache(60), async (req: Request, res: Response) => {
    try {
        const id = decodeURIComponent(String(req.params.id));
        const data = await getProductById(id);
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
        const newProduct = new Product(req.body);
        const savedProduct = await newProduct.save();
        invalidateProductCache();
        res.status(201).json(savedProduct);
    } catch (error: any) {
        res.status(400).json({ message: 'Ошибка при создании товара', error: error.message });
    }
});

app.patch('/api/goods/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
        const updatedProduct = await Product.findOneAndUpdate(
            { id: req.params.id },
            req.body,
            { new: true },
        );
        if (!updatedProduct) return res.status(404).json({ message: 'Товар не найден' });
        invalidateProductCache();
        res.json(updatedProduct);
    } catch (error) {
        res.status(400).json({ message: 'Ошибка при обновлении', error });
    }
});

app.delete('/api/goods/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
        const deletedProduct = await Product.findOneAndDelete({ id: req.params.id });
        if (!deletedProduct) return res.status(404).json({ message: 'Товар не найден' });
        invalidateProductCache();
        res.json({ message: 'Товар успешно удален', id: req.params.id });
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
