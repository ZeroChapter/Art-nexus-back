import mongoose, { Document, Schema } from 'mongoose';

export interface IPendingOrderPayload {
    items: unknown[];
    totalPrice: number;
    customerName?: string;
    phone?: string;
    email?: string;
    telegram?: string;
    deliveryMethod?: string;
}

export interface IPendingOrder extends IPendingOrderPayload, Document {
    attempts: number;
    telegramSent: boolean;
    emailSent: boolean;
    lastError?: string;
    createdAt: Date;
    updatedAt: Date;
}

const pendingOrderSchema = new Schema<IPendingOrder>(
    {
        items: { type: [Schema.Types.Mixed], required: true },
        totalPrice: { type: Number, required: true },
        customerName: { type: String, default: '' },
        phone: { type: String, default: '' },
        email: { type: String, default: '' },
        telegram: { type: String, default: '' },
        deliveryMethod: { type: String, default: '' },
        attempts: { type: Number, default: 0 },
        telegramSent: { type: Boolean, default: false },
        emailSent: { type: Boolean, default: false },
        lastError: { type: String, default: '' },
    },
    { timestamps: true }
);

pendingOrderSchema.index({ createdAt: 1 });

export const PendingOrder = mongoose.model<IPendingOrder>('PendingOrder', pendingOrderSchema);
