import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import sharp from 'sharp';

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
const PUBLIC_BASE_URL =
    process.env.API_PUBLIC_URL ||
    process.env.PUBLIC_UPLOAD_URL ||
    '/uploads';

const VARIANTS = [
    { name: 'thumb', width: 400 },
    { name: 'card', width: 800 },
    { name: 'full', width: 1600 },
] as const;

export type UploadVariantName = (typeof VARIANTS)[number]['name'];

export interface UploadResult {
    thumb: string;
    card: string;
    full: string;
}

function buildPublicUrl(relativePath: string): string {
    const base = PUBLIC_BASE_URL.replace(/\/$/, '');
    const normalized = relativePath.replace(/\\/g, '/').replace(/^\//, '');
    return `${base}/${normalized}`;
}

export async function ensureUploadDir(): Promise<void> {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

export async function processAndStoreImage(buffer: Buffer): Promise<UploadResult> {
    await ensureUploadDir();

    const id = randomUUID();
    const folder = path.join(UPLOAD_DIR, id);
    await fs.mkdir(folder, { recursive: true });

    const result: Partial<UploadResult> = {};

    for (const variant of VARIANTS) {
        const filename = `${variant.name}.webp`;
        const filePath = path.join(folder, filename);
        await sharp(buffer)
            .rotate()
            .resize({ width: variant.width, withoutEnlargement: true })
            .webp({ quality: 82 })
            .toFile(filePath);

        result[variant.name] = buildPublicUrl(`${id}/${filename}`);
    }

    return result as UploadResult;
}

export function getUploadDir(): string {
    return UPLOAD_DIR;
}
