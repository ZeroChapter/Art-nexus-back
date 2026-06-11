import { Schema, model, Document } from 'mongoose';

export interface IProductSize {
    name: string;
    stock: number;
}

export interface IProduct extends Document {
    id: string;
    groupId: string;
    sku: string;
    name: string;
    price: number;
    colorName: string;
    colorCode: string;
    image: string[];
    size: IProductSize[];
    isNew: boolean;
    compound: string[];
    care: string[];
    description: string[];
    order: number;
}

const productSchema = new Schema({
    id: { type: String, required: true, unique: true },
    groupId: { type: String, required: true, index: true },
    sku: { type: String },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    colorName: { type: String },
    colorCode: { type: String },
    image: [String],
    size: [{
        name: String,
        stock: { type: Number, default: 0 },
    }],
    isNew: { type: Boolean, default: false },
    compound: [String],
    care: [String],
    description: [String],
    order: { type: Number, default: 0 },
});

export const Product = model<IProduct>('Product', productSchema);
