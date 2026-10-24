import { Product } from '../models/Product.js';

export class ProductWriteError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ProductWriteError';
    }
}

type VariantSlot = { thumb: string; card: string; full: string };

type ColorInput = {
    colorCode?: string;
    colorName?: string;
    inStore?: string;
    imageIndex?: string | number;
    isVisible?: boolean;
};

export type ColorSlice = {
    image: string[];
    imageVariants: VariantSlot[];
    color: {
        colorCode: string;
        colorName: string;
        inStore: string;
        imageIndex: string;
    };
    isVisible: boolean;
};

const ALPHABET = ' абвгдеёжзийклмнопрстуфхцчшщъыьэюя';

function isRecord(value: unknown): value is Record<string, unknown> {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function asVariant(value: unknown): VariantSlot | null {
    if (!isRecord(value)) return null;
    const full = typeof value.full === 'string' ? value.full : '';
    const card = typeof value.card === 'string' ? value.card : '';
    const thumb = typeof value.thumb === 'string' ? value.thumb : '';
    if (!full && !card && !thumb) return null;
    const url = full || card || thumb;
    return { thumb: thumb || url, card: card || url, full: full || url };
}

export function galleryRows(image: unknown): string[][] {
    if (!Array.isArray(image) || image.length === 0) return [];
    if (typeof image[0] === 'string') {
        return [image.filter((item): item is string => typeof item === 'string' && item.length > 0)];
    }
    return image.map((row) => {
        if (!Array.isArray(row)) return [];
        return row.filter((item): item is string => typeof item === 'string' && item.length > 0);
    });
}

export function variantMatrix(raw: unknown): Array<Array<VariantSlot | null>> {
    if (!Array.isArray(raw) || raw.length === 0) return [];
    if (!Array.isArray(raw[0])) {
        return [raw.map(asVariant)];
    }
    return raw.map((row) => (Array.isArray(row) ? row.map(asVariant) : []));
}

function resolveIndex(raw: string | number | undefined, fallback: number): number {
    if (raw === undefined || raw === null || raw === '') return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : fallback;
}

function alignVariants(gallery: string[], row: Array<VariantSlot | null> | undefined): VariantSlot[] {
    return gallery.map((url, index) => {
        const indexed = row?.[index];
        if (indexed && (indexed.full === url || indexed.card === url || indexed.thumb === url)) {
            return indexed;
        }
        const fromRow = row?.find((slot) => slot && (slot.full === url || slot.card === url || slot.thumb === url));
        if (fromRow) return fromRow;
        return { thumb: url, card: url, full: url };
    });
}

export function normalizeDescription(value: unknown): string {
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) return value.map(String).join('\n\n');
    return '';
}

export function buildColorSlices(input: {
    image?: unknown;
    imageVariants?: unknown;
    colors?: ColorInput[] | null;
    isVisible?: boolean;
}): ColorSlice[] {
    const colors = Array.isArray(input.colors) ? input.colors : [];
    const rows = galleryRows(input.image);
    const variants = variantMatrix(input.imageVariants);

    return colors.map((color, index) => {
        const imageIndex = resolveIndex(color.imageIndex, index);
        const gallery = rows[imageIndex] ?? rows[index] ?? [];
        const isVisible = typeof color.isVisible === 'boolean'
            ? color.isVisible
            : input.isVisible !== false;

        return {
            image: gallery,
            imageVariants: alignVariants(gallery, variants[imageIndex] ?? variants[index]),
            color: {
                colorCode: String(color.colorCode ?? ''),
                colorName: String(color.colorName ?? ''),
                inStore: color.inStore === 'true' ? 'true' : 'false',
                imageIndex: '0',
            },
            isVisible,
        };
    });
}

function candidateId(name: string): string {
    const firstChar = name.trim().toLowerCase().charAt(0);
    const charCode = ALPHABET.indexOf(firstChar);
    const prefix = charCode > 0 ? charCode.toString() : '0';
    const date = new Date();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const randomPart = Math.floor(100 + Math.random() * 900);
    return `${prefix}${month}${day}${randomPart}`;
}

export async function allocateProductId(name: string, reserved: Set<string>): Promise<string> {
    for (let attempt = 0; attempt < 40; attempt += 1) {
        const id = candidateId(name);
        if (reserved.has(id)) continue;
        const exists = await Product.exists({ id });
        if (!exists) {
            reserved.add(id);
            return id;
        }
    }

    const fallback = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    reserved.add(fallback);
    return fallback;
}

export async function nextProductOrder(): Promise<number> {
    const last = await Product.findOne().sort({ order: -1 }).select('order').lean();
    const order = last && typeof last.order === 'number' ? last.order : 0;
    return order + 1;
}

function sliceFields(slice: ColorSlice) {
    return {
        image: slice.image,
        imageVariants: slice.imageVariants,
        colors: [slice.color],
        isVisible: slice.isVisible,
    };
}

function asSizes(value: unknown): { name: string; inStore: string }[] {
    if (!Array.isArray(value)) return [];
    return value.filter(isRecord).map((item) => ({
        name: typeof item.name === 'string' ? item.name : '',
        inStore: typeof item.inStore === 'string' ? item.inStore : 'false',
    }));
}

function asStrings(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is string => typeof item === 'string');
}

function normalizeSaleCoast(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return parsed;
}

function sharedFields(body: Record<string, unknown>, existing?: Record<string, unknown>) {
    const coastSource = body.coast ?? existing?.coast ?? 0;
    const coast = typeof coastSource === 'number' ? coastSource : Number(coastSource) || 0;
    const saleCoast = Object.prototype.hasOwnProperty.call(body, 'saleCoast')
        ? normalizeSaleCoast(body.saleCoast)
        : normalizeSaleCoast(existing?.saleCoast);
    return {
        name: String(body.name ?? existing?.name ?? ''),
        coast,
        saleCoast,
        size: asSizes(body.size ?? existing?.size),
        isNew: typeof body.isNew === 'boolean' ? body.isNew : Boolean(existing?.isNew),
        compound: asStrings(body.compound ?? existing?.compound),
        care: asStrings(body.care ?? existing?.care),
        description: normalizeDescription(body.description ?? existing?.description),
    };
}

function assertColors(body: Record<string, unknown>): ColorInput[] {
    if (!Array.isArray(body.colors) || body.colors.length === 0) {
        throw new ProductWriteError('Нужен хотя бы один цвет');
    }
    if (typeof body.name !== 'string' || !body.name.trim()) {
        throw new ProductWriteError('Название товара обязательно');
    }
    return body.colors as ColorInput[];
}

export async function createProductFromColors(body: Record<string, unknown>) {
    const colors = assertColors(body);
    const slices = buildColorSlices({
        image: body.image,
        imageVariants: body.imageVariants,
        colors,
        isVisible: typeof body.isVisible === 'boolean' ? body.isVisible : undefined,
    });
    const shared = sharedFields(body);
    const reserved = new Set<string>();
    const requestedId = typeof body.id === 'string' ? body.id.trim() : '';

    if (requestedId) {
        const taken = await Product.exists({ id: requestedId });
        if (taken) {
            throw new ProductWriteError('Товар с таким артикулом уже существует');
        }
        reserved.add(requestedId);
    }

    const firstId = requestedId || await allocateProductId(shared.name, reserved);
    const firstOrder = typeof body.order === 'number' ? body.order : await nextProductOrder();
    const first = await Product.create({
        ...shared,
        id: firstId,
        order: firstOrder,
        ...sliceFields(slices[0]),
    });

    for (const slice of slices.slice(1)) {
        await Product.create({
            ...shared,
            id: await allocateProductId(shared.name, reserved),
            order: await nextProductOrder(),
            ...sliceFields(slice),
        });
    }

    return first.toObject();
}

export async function updateProductFromColors(id: string, body: Record<string, unknown>) {
    const existing = await Product.findOne({ id }).lean();
    if (!existing) return null;

    const colors = assertColors(body);
    const existingRecord = existing as unknown as Record<string, unknown>;
    const slices = buildColorSlices({
        image: body.image ?? existingRecord.image,
        imageVariants: body.imageVariants ?? existingRecord.imageVariants,
        colors,
        isVisible: typeof body.isVisible === 'boolean'
            ? body.isVisible
            : (existingRecord.isVisible as boolean | undefined),
    });
    const shared = sharedFields(body, existingRecord);
    const reserved = new Set<string>([id]);

    const updated = await Product.findOneAndUpdate(
        { id },
        { $set: { ...shared, ...sliceFields(slices[0]) } },
        { new: true },
    );

    for (const slice of slices.slice(1)) {
        await Product.create({
            ...shared,
            id: await allocateProductId(shared.name, reserved),
            order: await nextProductOrder(),
            ...sliceFields(slice),
        });
    }

    return updated ? updated.toObject() : null;
}
