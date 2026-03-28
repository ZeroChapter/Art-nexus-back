import express, { Request, Response } from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import { Product } from './models/Product.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/art-nexus';

app.use(cors());
app.use(express.json());

// Подключение к MongoDB
mongoose.connect(MONGO_URI)
    .then(() => console.log('✅ MongoDB connected successfully'))
    .catch((err) => console.error('❌ MongoDB connection error:', err));

// --- МАРШРУТЫ ---

// 1. Проверка работоспособности
app.get('/api/health', (req: Request, res: Response) => {
    res.json({ status: 'ok', message: 'Server is running' });
});

// 2. Получение всех товаров
app.get('/api/goods', async (req: Request, res: Response) => {
    try {
        const goods = await Product.find();
        res.json(goods);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при получении товаров' });
    }
});

// 3. Добавление нового товара (POST)
app.post('/api/goods', async (req: Request, res: Response) => {
    try {
        const newProduct = new Product(req.body);
        const savedProduct = await newProduct.save();
        res.status(201).json(savedProduct);
    } catch (error: any) {
        res.status(400).json({ message: 'Ошибка при создании товара', error: error.message });
    }
});

app.patch('/api/goods/:id', async (req, res) => {
    try {
        const updatedProduct = await Product.findOneAndUpdate(
            { id: req.params.id }, 
            req.body, 
            { new: true } // Чтобы вернул уже обновленный объект
        );
        if (!updatedProduct) return res.status(404).json({ message: 'Товар не найден' });
        res.json(updatedProduct);
    } catch (error) {
        res.status(400).json({ message: 'Ошибка при обновлении', error });
    }
});

app.delete('/api/goods/:id', async (req, res) => {
    try {
        const deletedProduct = await Product.findOneAndDelete({ id: req.params.id });
        if (!deletedProduct) return res.status(404).json({ message: 'Товар не найден' });
        res.json({ message: 'Товар успешно удален', id: req.params.id });
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при удалении', error });
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Server started on http://localhost:${PORT}`);
});