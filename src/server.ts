import express, { Request, Response } from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios'; 
import { Product } from './models/Product.js';
import { Carousel } from './models/Carousel.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/art-nexus';

app.use(cors());
app.use(express.json());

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
            parse_mode: 'Markdown'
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

app.get('/api/goods', async (req: Request, res: Response) => {
    try {
        const goods = await Product.find().sort({ order: 1 });
        res.json(goods);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при получении товаров' });
    }
});

app.patch('/api/goods/reorder', async (req: Request, res: Response) => {
    try {
        const { orderedIds } = req.body; // Массив ID в новом порядке: ["id1", "id2", ...]

        // Используем bulkWrite для оптимизации, чтобы не делать 50 отдельных запросов
        const ops = orderedIds.map((id: string, index: number) => ({
            updateOne: {
                filter: { id: id },
                update: { $set: { order: index } }
            }
        }));

        await Product.bulkWrite(ops);
        res.json({ message: 'Порядок успешно обновлен' });
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при сохранении порядка', error });
    }
});

app.post('/api/goods', async (req: Request, res: Response) => {
    try {
        const newProduct = new Product(req.body);
        const savedProduct = await newProduct.save();
        res.status(201).json(savedProduct);
    } catch (error: any) {
        res.status(400).json({ message: 'Ошибка при создании товара', error: error.message });
    }
});

app.patch('/api/goods/:id', async (req: Request, res: Response) => {
    try {
        const updatedProduct = await Product.findOneAndUpdate(
            { id: req.params.id }, 
            req.body, 
            { new: true }
        );
        if (!updatedProduct) return res.status(404).json({ message: 'Товар не найден' });
        res.json(updatedProduct);
    } catch (error) {
        res.status(400).json({ message: 'Ошибка при обновлении', error });
    }
});

app.delete('/api/goods/:id', async (req: Request, res: Response) => {
    try {
        const deletedProduct = await Product.findOneAndDelete({ id: req.params.id });
        if (!deletedProduct) return res.status(404).json({ message: 'Товар не найден' });
        res.json({ message: 'Товар успешно удален', id: req.params.id });
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при удалении', error });
    }
});

app.get('/api/health', (req: Request, res: Response) => {
    res.json({ status: 'ok', message: 'Server is running' });
});

app.listen(PORT, () => {
    console.log(`🚀 Server started on http://localhost:${PORT}`);
});

// Получить все слайды
app.get('/api/carousel', async (req, res) => {
    try {
        let data = await Carousel.findOne();
        if (!data) {
            // Если в базе еще ничего нет, создаем пустую запись
            data = await Carousel.create({ slides: [] });
        }
        res.json(data.slides);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка сервера' });
    }
});

// Перезаписать весь массив (для сохранения порядка и состава)
app.patch('/api/carousel', async (req, res) => {
    try {
        const { slides } = req.body; // Ожидаем массив [{id, url}, ...]
        const updated = await Carousel.findOneAndUpdate(
            {}, 
            { $set: { slides } }, 
            { new: true, upsert: true }
        );
        res.json(updated.slides);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при сохранении карусели' });
    }
});