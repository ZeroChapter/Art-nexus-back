import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

function adminApiKey(): string {
    return process.env.ADMIN_API_KEY?.trim() ?? '';
}

export function isAdminRequest(req: Request): boolean {
    const expectedKey = adminApiKey();
    if (!expectedKey) return false;

    const auth = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) return false;

    const token = auth.slice(7);
    const expected = Buffer.from(expectedKey);
    const received = Buffer.from(token);

    if (expected.length !== received.length) return false;
    return crypto.timingSafeEqual(expected, received);
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
    if (!adminApiKey()) {
        return res.status(503).json({ message: 'Admin API is not configured' });
    }

    if (!isAdminRequest(req)) {
        return res.status(401).json({ message: 'Unauthorized' });
    }

    next();
}
