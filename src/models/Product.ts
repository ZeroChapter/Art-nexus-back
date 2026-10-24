import { Schema, model, Document } from 'mongoose';

export interface IOrderItem {
    id: string;
    name: string;
    coast: number;
    selectedSize?: string;
    selectedColor?: string;
}

export interface IOrder {
    items: IOrderItem[];
    totalPrice: number;
    customerName: string;
    phone: string;
    email: string;
    telegram: string;
    deliveryMethod: string;
}

export interface ImageVariants {
    thumb: string;
    card: string;
    full: string;
}

export interface IProduct extends Document {
    id: string;
    name: string;
    coast: number;
    saleCoast?: number | null;
    image: string[];
    imageVariants?: ImageVariants[];
    size: { name: string; inStore: string }[];
    isNew: boolean;
    compound: string[];
    care: string[];
    colors: {
        colorCode: string;
        colorName: string;
        inStore: string;
        imageIndex: string;
    }[];
    description: string;
    isVisible: boolean;
    order: number;
}

const productSchema = new Schema({
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    coast: { type: Number, required: true },
    saleCoast: { type: Number, default: null },
    image: [String],
    imageVariants: [{
        thumb: String,
        card: String,
        full: String
    }],
    size: [{
        name: String,
        inStore: String
    }],
    isNew: { type: Boolean, default: false },
    compound: [String],
    care: [String],
    colors: [{
        colorCode: String,
        colorName: String,
        inStore: String,
        imageIndex: String
    }],
    description: { type: String },
    isVisible: { type: Boolean, default: true },
    order: { type: Number, default: 0 }
});

productSchema.index({ order: 1 });

export const Product = model<IProduct>('Product', productSchema);