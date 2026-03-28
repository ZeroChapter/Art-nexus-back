import { Schema, model, Document } from 'mongoose';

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
    description: {type: String}
});

export const Product = model<IProduct>('Product', productSchema);