import { PendingOrder, IPendingOrderPayload } from '../models/PendingOrder.js';
import { sendOrderToTelegram, validateOrderPayload } from './telegramService.js';

export type OrderSubmitResult =
    | { status: 'sent' }
    | { status: 'queued'; id: string };

let retryTimer: NodeJS.Timeout | null = null;
let retryRunning = false;

export async function submitOrder(rawBody: unknown): Promise<OrderSubmitResult> {
    const orderData = validateOrderPayload(rawBody);

    try {
        await sendOrderToTelegram(orderData);
        return { status: 'sent' };
    } catch (error: any) {
        if (error.code === 'INVALID_ORDER' || error.code === 'TELEGRAM_NOT_CONFIGURED') {
            throw error;
        }

        const pending = await PendingOrder.create({
            ...orderData,
            attempts: 1,
            lastError: error.message || error.code || 'Telegram send failed',
        });

        console.error(
            `⚠️  Order queued in MongoDB (${pending._id}):`,
            error.message || error.code
        );

        return { status: 'queued', id: String(pending._id) };
    }
}

export async function flushPendingOrders(): Promise<{ sent: number; failed: number }> {
    if (retryRunning) {
        return { sent: 0, failed: 0 };
    }

    retryRunning = true;
    let sent = 0;
    let failed = 0;

    try {
        const pending = await PendingOrder.find().sort({ createdAt: 1 }).limit(50);

        for (const order of pending) {
            const payload: IPendingOrderPayload = {
                items: order.items,
                totalPrice: order.totalPrice,
                customerName: order.customerName,
                phone: order.phone,
                email: order.email,
                telegram: order.telegram,
                deliveryMethod: order.deliveryMethod,
            };

            try {
                await sendOrderToTelegram(payload);
                await PendingOrder.deleteOne({ _id: order._id });
                sent += 1;
                console.log(`✅ Pending order ${order._id} sent to Telegram and removed`);
            } catch (error: any) {
                failed += 1;
                order.attempts = (order.attempts || 0) + 1;
                order.lastError = error.message || error.code || 'Telegram send failed';
                await order.save();
            }
        }
    } finally {
        retryRunning = false;
    }

    return { sent, failed };
}

export function startPendingOrderRetryWorker(): void {
    const intervalMs = Number(process.env.TELEGRAM_RETRY_INTERVAL_MS) || 60_000;

    if (retryTimer) {
        clearInterval(retryTimer);
    }

    console.log(`⏳ Pending order retry every ${intervalMs}ms`);

    // First attempt shortly after boot
    setTimeout(() => {
        flushPendingOrders().catch((err) =>
            console.error('Pending order flush error:', err.message)
        );
    }, 5_000);

    retryTimer = setInterval(() => {
        flushPendingOrders().catch((err) =>
            console.error('Pending order flush error:', err.message)
        );
    }, intervalMs);

    retryTimer.unref?.();
}
