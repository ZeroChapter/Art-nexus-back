import { Product } from "../models/Product.js";
import {
  toListDto,
  stripMongoFields,
  toDetailDto,
} from "../utils/productDto.js";
import {
  getCached,
  setCached,
  CACHE_TTL_MS,
  invalidateCache,
} from "../utils/memoryCache.js";

const LIST_CACHE_KEY = "goods:list";
const FULL_CACHE_KEY = "goods:full";

function detailCacheKey(id: string, includeHidden: boolean): string {
  return includeHidden ? `goods:detail:admin:${id}` : `goods:detail:${id}`;
}

type ListItem = ReturnType<typeof toListDto>;

export type ProductColorVariant = {
  productId: string;
  colorCode: string;
  colorName: string;
  inStore: string;
};

function normalizeColorCode(code: string): string {
  return code.trim().toLowerCase();
}

/** Варианты цвета: один документ = один цвет; «сiblings» по одинаковому name. */
function buildColorVariants(
  currentId: string,
  productName: string,
  catalogList: ListItem[],
): ProductColorVariant[] {
  const seen = new Set<string>();
  const variants: ProductColorVariant[] = [];

  for (const item of catalogList) {
    if (item.name !== productName) continue;

    const color = item.colors?.[0];
    if (!color?.colorCode) continue;

    const key = normalizeColorCode(color.colorCode);
    if (seen.has(key)) continue;
    seen.add(key);

    variants.push({
      productId: String(item.id),
      colorCode: String(color.colorCode),
      colorName: String(color.colorName ?? ""),
      inStore: color.inStore === "true" ? "true" : "false",
    });
  }

  variants.sort((a, b) => {
    if (a.productId === currentId) return -1;
    if (b.productId === currentId) return 1;
    return 0;
  });

  return variants;
}

export async function getAllProductsFull(includeHidden = false) {
  const cacheKey = includeHidden ? `${FULL_CACHE_KEY}:admin` : FULL_CACHE_KEY;
  const cached = getCached<unknown[]>(cacheKey);
  if (cached) return cached;

  const query = includeHidden ? {} : { isVisible: { $ne: false } };
  const goods = await Product.find(query).sort({ order: 1 }).lean();
  const result = goods.map((doc) =>
    toDetailDto(doc as unknown as Record<string, unknown>),
  );
  setCached(cacheKey, result, CACHE_TTL_MS);
  return result;
}

export async function getProductsList(includeHidden = false) {
  const cacheKey = includeHidden ? `${LIST_CACHE_KEY}:admin` : LIST_CACHE_KEY;
  const cached = getCached<ListItem[]>(cacheKey);
  if (cached) return cached;

  const query = includeHidden ? {} : { isVisible: { $ne: false } };
  const goods = await Product.find(query)
    .sort({ order: 1 })
    .select(
      "id name coast saleCoast price isNew order isVisible colors colorName colorCode image imageVariants size",
    )
    .lean();

  const result = goods.map((doc) =>
    toListDto(
      stripMongoFields(doc as unknown as Record<string, unknown>) as Parameters<
        typeof toListDto
      >[0],
    ),
  );
  setCached(cacheKey, result, CACHE_TTL_MS);
  return result;
}

export async function getProductById(id: string, includeHidden = false) {
  const cacheKey = detailCacheKey(id, includeHidden);
  const cached = getCached<{
    product: Record<string, unknown>;
    relatedProducts: ListItem[];
    colorVariants: ProductColorVariant[];
  }>(cacheKey);
  if (cached) return cached;

  const product = await Product.findOne({ id }).lean();
  if (!product) return null;
  if (!includeHidden && product.isVisible === false) return null;

  const catalogList = await getProductsList(false);
  const relatedProducts = catalogList
    .filter((item) => item.id !== id)
    .filter((item) => (item.colors ?? []).length > 0)
    .slice(0, 5);

  const detail = toDetailDto(product as unknown as Record<string, unknown>);
  const colorVariants = buildColorVariants(
    id,
    String(detail.name ?? ""),
    catalogList,
  );

  const result = {
    product: detail,
    relatedProducts,
    colorVariants,
  };
  setCached(cacheKey, result, CACHE_TTL_MS);
  return result;
}

export function invalidateProductCache() {
  invalidateCache("goods:");
}
