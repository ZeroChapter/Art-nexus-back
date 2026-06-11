import { Product, IProduct } from '../models/Product.js';

export const getAllProducts = async (): Promise<IProduct[]> => {
    return Product.find().sort({ order: 1 });
};

export const getProductWithRelated = async (id: string) => {
    const product = await Product.findOne({ id });
    if (!product) return null;

    const relatedProducts = await Product.find({
        groupId: product.groupId,
        id: { $ne: product.id },
    });

    return { product, relatedProducts };
};

export const createProduct = async (data: Partial<IProduct>): Promise<IProduct> => {
    const product = new Product(data);
    return product.save();
};

export const updateProduct = async (id: string, data: Partial<IProduct>): Promise<IProduct | null> => {
    return Product.findOneAndUpdate({ id }, data, { new: true });
};

export const deleteProduct = async (id: string): Promise<IProduct | null> => {
    return Product.findOneAndDelete({ id });
};

export const reorderProducts = async (orderedIds: string[]): Promise<void> => {
    const ops = orderedIds.map((productId, index) => ({
        updateOne: {
            filter: { id: productId },
            update: { $set: { order: index } },
        },
    }));

    await Product.bulkWrite(ops);
};
