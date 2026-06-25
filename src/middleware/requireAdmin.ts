import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

const ADMIN_API_KEY = process.env.ADMIN_API_KEY;

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
    if (!ADMIN_API_KEY) {
        return res.status(503).json({ message: 'Admin API is not configured' });
    }

    const auth = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Unauthorized' });
    }

    const token = auth.slice(7);
    const expected = Buffer.from(ADMIN_API_KEY);
    const received = Buffer.from(token);

    if (
        expected.length !== received.length ||
        !crypto.timingSafeEqual(expected, received)
    ) {
        return res.status(401).json({ message: 'Unauthorized' });
    }

    next();
}
