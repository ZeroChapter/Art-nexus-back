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

const UPLOAD_ID_RE =
    /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export class UploadError extends Error {
    status: number;

    constructor(message: string, status: number) {
        super(message);
        this.name = 'UploadError';
        this.status = status;
    }
}

export interface UploadResult {
    id: string;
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

    const pipeline = sharp(buffer, { failOn: 'none' }).rotate();

    const result: UploadResult = {
        id,
        thumb: '',
        card: '',
        full: '',
    };

    for (const variant of VARIANTS) {
        const filename = `${variant.name}.webp`;
        const filePath = path.join(folder, filename);
        await pipeline
            .clone()
            .resize({ width: variant.width, withoutEnlargement: true })
            .webp({ quality: 82 })
            .toFile(filePath);
        result[variant.name] = buildPublicUrl(`${id}/${filename}`);
    }

    return result;
}

export function parseUploadId(urlOrId: string): string {
    const value = urlOrId.trim();
    if (UPLOAD_ID_RE.test(value)) return value;

    let pathname = value;
    try {
        pathname = new URL(value, 'http://localhost').pathname;
    } catch {
        pathname = value;
    }

    const match = pathname.match(
        /\/uploads\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i,
    );
    if (!match) {
        throw new UploadError('Можно удалять только изображения, загруженные на сервер', 400);
    }
    return match[1];
}

export async function deleteStoredImage(urlOrId: string): Promise<string> {
    const id = parseUploadId(urlOrId);
    const root = path.resolve(UPLOAD_DIR);
    const folder = path.resolve(root, id);

    if (folder !== root && !folder.startsWith(root + path.sep)) {
        throw new UploadError('Недопустимый путь', 400);
    }

    try {
        const stat = await fs.stat(folder);
        if (!stat.isDirectory()) {
            throw new UploadError('Изображение не найдено', 404);
        }
        await fs.rm(folder, { recursive: true });
    } catch (error) {
        if (error instanceof UploadError) throw error;
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            throw new UploadError('Изображение не найдено', 404);
        }
        throw error;
    }

    return id;
}

export function getUploadDir(): string {
    return UPLOAD_DIR;
}
