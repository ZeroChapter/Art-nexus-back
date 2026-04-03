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

export interface IProduct extends Document {
    id: string;
    name: string;
    coast: number;
    image: string[][];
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
    description: string[];
}

const productSchema = new Schema({
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    coast: { type: Number, required: true },
    image: [[String]],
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
    description: {type: String},
    order: { type: Number, default: 0 }
});

export const Product = model<IProduct>('Product', productSchema);