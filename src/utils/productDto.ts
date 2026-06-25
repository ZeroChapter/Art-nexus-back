type ProductColor = {
    colorCode?: string;
    colorName?: string;
    inStore?: string;
    imageIndex?: string | number;
};

type ProductLike = {
    id: string;
    name: string;
    coast: number;
    isNew?: boolean;
    order?: number;
    image?: string[][];
    imageVariants?: Array<Array<{ thumb?: string; card?: string; full?: string } | null>>;
    colors?: ProductColor[];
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
    const colors = product.colors ?? [];
    if (colors.length === 0) {
        const first = product.image?.[0]?.[0];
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
        const preview = getPreviewUrl(product, color, idx);
        if (preview) {
            previews[imageIndex] = [preview];
        }
    });

    return previews;
}

export function toListDto(product: ProductLike) {
    return {
        id: product.id,
        name: product.name,
        coast: product.coast,
        isNew: product.isNew ?? false,
        order: product.order ?? 0,
        colors: product.colors ?? [],
        image: buildPreviewImages(product),
    };
}

export function stripMongoFields<T extends Record<string, unknown>>(doc: T): T {
    const { _id, __v, ...rest } = doc;
    return rest as T;
}
