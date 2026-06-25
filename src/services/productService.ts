import { Product } from '../models/Product.js';
import { toListDto, stripMongoFields, toDetailDto } from '../utils/productDto.js';
import { getCached, setCached, CACHE_TTL_MS, invalidateCache } from '../utils/memoryCache.js';

const LIST_CACHE_KEY = 'goods:list';
const FULL_CACHE_KEY = 'goods:full';

function detailCacheKey(id: string): string {
    return `goods:detail:${id}`;
}

type ListItem = ReturnType<typeof toListDto>;

export async function getAllProductsFull() {
    const cached = getCached<unknown[]>(FULL_CACHE_KEY);
    if (cached) return cached;

    const goods = await Product.find().sort({ order: 1 }).lean();
    const result = goods.map((doc) => stripMongoFields(doc as unknown as Record<string, unknown>));
    setCached(FULL_CACHE_KEY, result, CACHE_TTL_MS);
    return result;
}

export async function getProductsList() {
    const cached = getCached<ListItem[]>(LIST_CACHE_KEY);
    if (cached) return cached;

    const goods = await Product.find()
        .sort({ order: 1 })
        .select('id name coast price isNew order colors colorName colorCode image imageVariants size')
        .lean();

    const result = goods.map((doc) =>
        toListDto(stripMongoFields(doc as unknown as Record<string, unknown>) as Parameters<typeof toListDto>[0]),
    );
    setCached(LIST_CACHE_KEY, result, CACHE_TTL_MS);
    return result;
}

export async function getProductById(id: string) {
    const cached = getCached<{ product: Record<string, unknown>; relatedProducts: ListItem[] }>(
        detailCacheKey(id),
    );
    if (cached) return cached;

    const product = await Product.findOne({ id }).lean();
    if (!product) return null;

    const catalogList = await getProductsList();
    const relatedProducts = catalogList
        .filter((item) => item.id !== id)
        .filter((item) => (item.colors ?? []).length > 0)
        .slice(0, 4);

    const result = {
        product: toDetailDto(product as unknown as Record<string, unknown>),
        relatedProducts,
    };
    setCached(detailCacheKey(id), result, CACHE_TTL_MS);
    return result;
}

export function invalidateProductCache() {
    invalidateCache('goods:');
}
