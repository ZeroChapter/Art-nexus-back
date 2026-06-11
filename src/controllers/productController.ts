import { Request, Response } from 'express';
import * as productService from '../services/productService.js';

export const getAll = async (_req: Request, res: Response): Promise<void> => {
    try {
        const goods = await productService.getAllProducts();
        res.json(goods);
    } catch {
        res.status(500).json({ message: 'Ошибка при получении товаров' });
    }
};

export const getById = async (req: Request, res: Response): Promise<void> => {
    try {
        const result = await productService.getProductWithRelated(String(req.params.id));
        if (!result) {
            res.status(404).json({ message: 'Товар не найден' });
            return;
        }
        res.json(result);
    } catch {
        res.status(500).json({ message: 'Ошибка при получении товара' });
    }
};

export const create = async (req: Request, res: Response): Promise<void> => {
    try {
        const savedProduct = await productService.createProduct(req.body);
        res.status(201).json(savedProduct);
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        res.status(400).json({ message: 'Ошибка при создании товара', error: message });
    }
};

export const update = async (req: Request, res: Response): Promise<void> => {
    try {
        const updatedProduct = await productService.updateProduct(String(req.params.id), req.body);
        if (!updatedProduct) {
            res.status(404).json({ message: 'Товар не найден' });
            return;
        }
        res.json(updatedProduct);
    } catch (error) {
        res.status(400).json({ message: 'Ошибка при обновлении', error });
    }
};

export const remove = async (req: Request, res: Response): Promise<void> => {
    try {
        const deletedProduct = await productService.deleteProduct(String(req.params.id));
        if (!deletedProduct) {
            res.status(404).json({ message: 'Товар не найден' });
            return;
        }
        res.json({ message: 'Товар успешно удален', id: req.params.id });
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при удалении', error });
    }
};

export const reorder = async (req: Request, res: Response): Promise<void> => {
    try {
        const { orderedIds } = req.body;
        await productService.reorderProducts(orderedIds);
        res.json({ message: 'Порядок успешно обновлен' });
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при сохранении порядка', error });
    }
};
