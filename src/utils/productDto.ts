type ProductColor = {
    colorCode?: string;
    colorName?: string;
    inStore?: string;
    imageIndex?: string | number;
};

type ProductSize = {
    name?: string;
    inStore?: string;
    stock?: number;
};

export type ProductLike = {
    id: string;
    name: string;
    coast: number;
    isNew?: boolean;
    order?: number;
    image?: string[][] | string[];
    imageVariants?: Array<Array<{ thumb?: string; card?: string; full?: string } | null>>;
    colors?: ProductColor[];
    size?: ProductSize[];
    description?: string | string[];
    compound?: string[];
    care?: string[];
    _id?: unknown;
    __v?: number;
};

function resolveImageIndex(color: ProductColor, fallbackIndex: number): number {
    const raw = color.imageIndex;
    if (raw === undefined || raw === null || raw === '') {
        return fallbackIndex;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : fallbackIndex;
}

function normalizeNestedImages(image: ProductLike['image']): string[][] {
    if (!Array.isArray(image) || image.length === 0) {
        return [];
    }
    if (typeof image[0] === 'string') {
        return [image as string[]];
    }
    return image as string[][];
}

function normalizeSizes(size: ProductSize[] | undefined): ProductSize[] {
    if (!Array.isArray(size)) return [];
    return size.map((item) => {
        if (typeof item.stock === 'number') {
            return {
                name: item.name ?? '',
                inStore: item.stock > 0 ? 'true' : 'false',
            };
        }
        return {
            name: item.name ?? '',
            inStore: item.inStore === 'true' ? 'true' : 'false',
        };
    });
}

function synthesizeColors(doc: Record<string, unknown>, nestedImages: string[][]): ProductColor[] {
    const colorName = doc.colorName;
    const colorCode = doc.colorCode;
    if (!colorName || !colorCode) return [];

    const sizes = normalizeSizes(doc.size as ProductSize[] | undefined);
    const inStock = sizes.some((s) => s.inStore === 'true');

    return [{
        colorCode: String(colorCode),
        colorName: String(colorName),
        inStore: inStock ? 'true' : 'true',
        imageIndex: '0',
    }];
}

export function normalizeProductForFrontend(doc: Record<string, unknown>): ProductLike {
    const raw = stripMongoFields(doc);
    const coast =
        typeof raw.coast === 'number'
            ? raw.coast
            : typeof raw.price === 'number'
              ? raw.price
              : 0;

    const nestedImages = normalizeNestedImages(raw.image as ProductLike['image']);
    let colors = Array.isArray(raw.colors) ? (raw.colors as ProductColor[]) : [];
    if (colors.length === 0) {
        colors = synthesizeColors(raw, nestedImages);
    }

    let description: string | undefined;
    if (typeof raw.description === 'string') {
        description = raw.description;
    } else if (Array.isArray(raw.description)) {
        description = raw.description.map(String).join('\n\n');
    }

    return {
        ...(raw as ProductLike),
        coast,
        image: nestedImages,
        colors,
        size: normalizeSizes(raw.size as ProductSize[] | undefined),
        description,
    };
}

export function getPreviewUrl(
    product: ProductLike,
    color: ProductColor,
    colorOrderIndex: number,
): string | undefined {
    const imageIndex = resolveImageIndex(color, colorOrderIndex);
    const variant = product.imageVariants?.[imageIndex]?.[0];
    if (variant?.card) return variant.card;
    if (variant?.thumb) return variant.thumb;
    if (variant?.full) return variant.full;
    return product.image?.[imageIndex]?.[0];
}

export function buildPreviewImages(product: ProductLike): string[][] {
    const nestedImages = normalizeNestedImages(product.image);
    const colors = product.colors ?? [];

    if (colors.length === 0) {
        const first = nestedImages[0]?.[0];
        return first ? [[first]] : [];
    }

    let maxIndex = 0;
    colors.forEach((color, idx) => {
        maxIndex = Math.max(maxIndex, resolveImageIndex(color, idx));
    });

    const previews: string[][] = [];
    for (let i = 0; i <= maxIndex; i += 1) {
        previews[i] = [];
    }

    colors.forEach((color, idx) => {
        const imageIndex = resolveImageIndex(color, idx);
        const preview = getPreviewUrl({ ...product, image: nestedImages }, color, idx);
        if (preview) {
            previews[imageIndex] = [preview];
        }
    });

    return previews;
}

export function toListDto(product: ProductLike) {
    const normalized = normalizeProductForFrontend(product as unknown as Record<string, unknown>);
    return {
        id: normalized.id,
        name: normalized.name,
        coast: normalized.coast,
        isNew: normalized.isNew ?? false,
        order: normalized.order ?? 0,
        colors: normalized.colors ?? [],
        image: buildPreviewImages(normalized),
    };
}

export function stripMongoFields<T extends Record<string, unknown>>(doc: T): T {
    const { _id, __v, ...rest } = doc;
    return rest as T;
}

export function toDetailDto(doc: Record<string, unknown>) {
    return normalizeProductForFrontend(doc);
}
