import { Product } from '../models/Product.js';
import { toListDto, stripMongoFields } from '../utils/productDto.js';
import { getCached, setCached, CACHE_TTL_MS, invalidateCache } from '../utils/memoryCache.js';

const LIST_CACHE_KEY = 'goods:list';
const FULL_CACHE_KEY = 'goods:full';

export async function getAllProductsFull() {
    const cached = getCached<unknown[]>(FULL_CACHE_KEY);
    if (cached) return cached;

    const goods = await Product.find().sort({ order: 1 }).lean();
    const result = goods.map((doc) => stripMongoFields(doc as unknown as Record<string, unknown>));
    setCached(FULL_CACHE_KEY, result, CACHE_TTL_MS);
    return result;
}

export async function getProductsList() {
    const cached = getCached<unknown[]>(LIST_CACHE_KEY);
    if (cached) return cached;

    const goods = await Product.find()
        .sort({ order: 1 })
        .select('id name coast isNew order colors image imageVariants')
        .lean();

    const result = goods.map((doc) =>
        toListDto(stripMongoFields(doc as unknown as Record<string, unknown>) as Parameters<typeof toListDto>[0]),
    );
    setCached(LIST_CACHE_KEY, result, CACHE_TTL_MS);
    return result;
}

export async function getProductById(id: string) {
    const product = await Product.findOne({ id }).lean();
    if (!product) return null;

    const allProducts = await Product.find()
        .sort({ order: 1 })
        .select('id name coast isNew order colors image imageVariants size description compound care')
        .lean();

    const relatedProducts = allProducts
        .filter((item) => item.id !== id)
        .filter((item) => (item.colors ?? []).some((c) => c.inStore === 'true'))
        .slice(0, 4)
        .map((item) => toListDto(stripMongoFields(item as unknown as Record<string, unknown>) as Parameters<typeof toListDto>[0]));

    return {
        product: stripMongoFields(product as unknown as Record<string, unknown>),
        relatedProducts,
    };
}

export function invalidateProductCache() {
    invalidateCache('goods:');
}
