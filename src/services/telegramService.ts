import axios, { AxiosRequestConfig } from 'axios';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { SocksProxyAgent } from 'socks-proxy-agent';
import type { IPendingOrderPayload } from '../models/PendingOrder.js';

type ProxyAgent = HttpsProxyAgent<string> | SocksProxyAgent;

let cachedProxyUrl: string | undefined;
let cachedAgent: ProxyAgent | undefined;

function getTelegramProxyAgent(): ProxyAgent | undefined {
    const proxyUrl = process.env.TELEGRAM_PROXY_URL?.trim();
    if (!proxyUrl) {
        cachedProxyUrl = undefined;
        cachedAgent = undefined;
        return undefined;
    }

    if (proxyUrl === cachedProxyUrl && cachedAgent) {
        return cachedAgent;
    }

    const agent = proxyUrl.startsWith('socks')
        ? new SocksProxyAgent(proxyUrl)
        : new HttpsProxyAgent(proxyUrl);

    cachedProxyUrl = proxyUrl;
    cachedAgent = agent;
    return agent;
}

function getAxiosConfig(): AxiosRequestConfig {
    const agent = getTelegramProxyAgent();
    const timeout = Number(process.env.TELEGRAM_TIMEOUT_MS) || 20000;

    if (!agent) {
        return { timeout };
    }

    return {
        timeout,
        httpAgent: agent,
        httpsAgent: agent,
        proxy: false,
    };
}

function buildOrderMessage(orderData: IPendingOrderPayload): string {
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
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!token || !chatId) {
        const err: any = new Error('TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not configured');
        err.code = 'TELEGRAM_NOT_CONFIGURED';
        throw err;
    }

    const message = buildOrderMessage(orderData);
    const url = `https://api.telegram.org/bot${token}/sendMessage`;
    const payload = { chat_id: chatId, text: message };
    const config = getAxiosConfig();

    try {
        await axios.post(url, { ...payload, parse_mode: 'Markdown' }, config);
    } catch (markdownError: any) {
        if (markdownError.response) {
            console.error('Telegram Markdown Error:', markdownError.response.data);
        } else if (markdownError.code) {
            console.error('Telegram Markdown network error:', markdownError.code, markdownError.message);
        }

        try {
            await axios.post(url, payload, config);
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

export function isTelegramProxyConfigured(): boolean {
    return Boolean(process.env.TELEGRAM_PROXY_URL?.trim());
}
