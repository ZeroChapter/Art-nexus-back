import { Request, Response } from 'express';
import { sendOrderToTelegram } from '../services/orderService.js';

export const create = async (req: Request, res: Response): Promise<void> => {
    try {
        await sendOrderToTelegram(req.body);
        res.status(201).json({ message: 'Заказ успешно отправлен в Telegram' });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        console.error('Order Error:', message);
        res.status(500).json({ message: 'Ошибка при отправке заказа' });
    }
};
