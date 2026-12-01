import axios, { AxiosRequestConfig } from 'axios';
import type { IPendingOrderPayload } from '../models/PendingOrder.js';

function getAxiosConfig(): AxiosRequestConfig {
    const timeout = Number(process.env.TELEGRAM_TIMEOUT_MS) || 20000;
    return { timeout, proxy: false };
}

function getTelegramTransport(): {
    url: string;
    chatId?: string;
    headers?: Record<string, string>;
} {
    const gatewayUrl = process.env.TELEGRAM_GATEWAY_URL?.trim();
    if (gatewayUrl) {
        const gatewaySecret = process.env.TELEGRAM_GATEWAY_SECRET?.trim();
        if (!gatewaySecret) {
            const error: any = new Error('TELEGRAM_GATEWAY_SECRET is not configured');
            error.code = 'TELEGRAM_NOT_CONFIGURED';
            throw error;
        }

        return {
            url: gatewayUrl,
            headers: { Authorization: `Bearer ${gatewaySecret}` },
        };
    }

    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
    if (!token || !chatId) {
        const error: any = new Error('TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not configured');
        error.code = 'TELEGRAM_NOT_CONFIGURED';
        throw error;
    }

    return {
        url: `https://api.telegram.org/bot${token}/sendMessage`,
        chatId,
    };
}
export function buildOrderMessage(orderData: IPendingOrderPayload): string {
    const { items, totalPrice, customerName, phone, email, telegram, deliveryMethod } = orderData;

    const clean = (text: unknown) =>
        String(text ?? '—').replace(/[_*`\[]/g, '\\$&');

    const itemsList = items
        .map((raw: any, index: number) => {
            const color = raw?.selectedColor?.colorName || raw?.selectedColor || '—';
            const size = raw?.selectedSize?.name || raw?.selectedSize || '—';
            const name = raw?.name || 'Товар без названия';
            const id = raw?.id || '—';
            const price = raw?.price
                ?? (typeof raw?.saleCoast === 'number' && raw.saleCoast > 0 ? raw.saleCoast : null)
                ?? raw?.coast
                ?? 0;

            return (
                `${index + 1}. 📦 *${clean(name)}*\n` +
                `Артикул: \`${clean(id)}\`\n` +
                `Размер: ${clean(size)}\n` +
                `Цвет: ${clean(color)}\n` +
                `Цена: ${price} ₽`
            );
        })
        .join('\n\n');

    return (
        `🚀 *НОВЫЙ ЗАКАЗ ART NEXUS*\n\n` +
        `👤 *Клиент:* ${clean(customerName)}\n` +
        `📞 *Телефон:* ${clean(phone)}\n` +
        `📧 *Email:* ${clean(email)}\n` +
        `✈️ *TG:* ${clean(telegram)}\n` +
        `🚚 *Доставка:* ${clean(deliveryMethod)}\n\n` +
        `🛒 *Товары:*\n${itemsList}\n\n` +
        `💰 *ИТОГО:* ${totalPrice} ₽`
    );
}

export function validateOrderPayload(orderData: any): IPendingOrderPayload {
    if (!orderData || !Array.isArray(orderData.items) || orderData.items.length === 0) {
        const err: any = new Error('Order items are required');
        err.code = 'INVALID_ORDER';
        throw err;
    }

    return {
        items: orderData.items,
        totalPrice: Number(orderData.totalPrice) || 0,
        customerName: String(orderData.customerName || ''),
        phone: String(orderData.phone || ''),
        email: String(orderData.email || ''),
        telegram: String(orderData.telegram || ''),
        deliveryMethod: String(orderData.deliveryMethod || ''),
    };
}

export async function sendOrderToTelegram(orderData: IPendingOrderPayload): Promise<void> {
    const message = buildOrderMessage(orderData);
    const transport = getTelegramTransport();
    const payload = {
        ...(transport.chatId ? { chat_id: transport.chatId } : {}),
        text: message,
    };
    const config = { ...getAxiosConfig(), headers: transport.headers };

    try {
        await axios.post(transport.url, { ...payload, parse_mode: 'Markdown' }, config);
    } catch (markdownError: any) {
        if (markdownError.response) {
            console.error('Telegram Markdown Error:', markdownError.response.data);
        } else if (markdownError.code) {
            console.error('Telegram Markdown network error:', markdownError.code, markdownError.message);
        }

        try {
            await axios.post(transport.url, payload, config);
        } catch (error: any) {
            if (error.response) {
                console.error('Telegram API Error Data:', error.response.data);
            } else {
                console.error('Telegram network error:', error.code, error.message);
            }

            const err: any = new Error(
                error.response?.data?.description || error.code || error.message || 'Telegram send failed'
            );
            err.code = 'TELEGRAM_SEND_FAILED';
            err.status = error.response?.status;
            throw err;
        }
    }
}

export function isTelegramConfigured(): boolean {
    const hasGateway = Boolean(
        process.env.TELEGRAM_GATEWAY_URL?.trim()
        && process.env.TELEGRAM_GATEWAY_SECRET?.trim()
    );
    const hasDirectCredentials = Boolean(
        process.env.TELEGRAM_BOT_TOKEN?.trim()
        && process.env.TELEGRAM_CHAT_ID?.trim()
    );
    return hasGateway || hasDirectCredentials;
}
