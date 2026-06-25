import { Request, Response, NextFunction } from 'express';

export function setPublicCache(maxAgeSeconds: number, staleWhileRevalidateSeconds = 300) {
    return (_req: Request, res: Response, next: NextFunction) => {
        res.set(
            'Cache-Control',
            `public, max-age=${maxAgeSeconds}, stale-while-revalidate=${staleWhileRevalidateSeconds}`,
        );
        next();
    };
}

export function setImmutableCache() {
    return (_req: Request, res: Response, next: NextFunction) => {
        res.set('Cache-Control', 'public, max-age=31536000, immutable');
        next();
    };
}
