import nodemailer from 'nodemailer';
import type { IPendingOrderPayload } from '../models/PendingOrder.js';
import { buildOrderMessage } from './telegramService.js';

export function isEmailConfigured(): boolean {
    return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

export async function sendOrderToEmail(orderData: IPendingOrderPayload): Promise<void> {
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.trim();
    if (!user || !pass) {
        const error: any = new Error('SMTP_USER or SMTP_PASS is not configured');
        error.code = 'EMAIL_NOT_CONFIGURED';
        throw error;
    }

    const port = Number(process.env.SMTP_PORT) || 465;
    const timeout = Number(process.env.SMTP_TIMEOUT_MS) || 20000;
    const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST?.trim() || 'smtp.gmail.com',
        port,
        secure: port === 465,
        auth: { user, pass },
        connectionTimeout: timeout,
        socketTimeout: timeout,
    });

    await transporter.sendMail({
        from: process.env.SMTP_FROM?.trim() || user,
        to: process.env.ORDER_EMAIL_TO?.trim() || 'art.nexus.russia@gmail.com',
        subject: `Новый заказ Art Nexus — ${orderData.customerName || orderData.phone || 'клиент'}`,
        text: buildOrderMessage(orderData)
            .replace(/\\([_*`\[])/g, '$1')
            .replace(/[*`]/g, ''),
    });
}
