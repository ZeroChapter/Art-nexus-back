import { Request, Response } from 'express';
import * as carouselService from '../services/carouselService.js';

export const getSlides = async (_req: Request, res: Response): Promise<void> => {
    try {
        const slides = await carouselService.getCarouselSlides();
        res.json(slides);
    } catch {
        res.status(500).json({ message: 'Ошибка сервера' });
    }
};

export const updateSlides = async (req: Request, res: Response): Promise<void> => {
    try {
        const { slides } = req.body;
        const updated = await carouselService.updateCarouselSlides(slides);
        res.json(updated);
    } catch {
        res.status(500).json({ message: 'Ошибка при сохранении карусели' });
    }
};
