import { PendingOrder, IPendingOrderPayload } from '../models/PendingOrder.js';
import { sendOrderToTelegram, validateOrderPayload } from './telegramService.js';
import { sendOrderToEmail } from './emailService.js';

export type OrderSubmitResult =
    | { status: 'sent'; telegramSent: true; emailSent: true }
    | { status: 'queued'; id: string; telegramSent: boolean; emailSent: boolean };

type DeliveryState = { telegramSent: boolean; emailSent: boolean };
let retryTimer: NodeJS.Timeout | null = null;
let retryRunning = false;

async function deliverOrder(orderData: IPendingOrderPayload, state: DeliveryState) {
    const [telegram, email] = await Promise.allSettled([
        state.telegramSent ? Promise.resolve() : sendOrderToTelegram(orderData),
        state.emailSent ? Promise.resolve() : sendOrderToEmail(orderData),
    ]);
    const telegramSent = state.telegramSent || telegram.status === 'fulfilled';
    const emailSent = state.emailSent || email.status === 'fulfilled';
    const errors = [telegram, email]
        .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
        .map((result) => result.reason?.message || result.reason?.code || 'Notification failed');
    return { telegramSent, emailSent, errors };
}

export async function submitOrder(rawBody: unknown): Promise<OrderSubmitResult> {
    const orderData = validateOrderPayload(rawBody);
    const delivery = await deliverOrder(orderData, { telegramSent: false, emailSent: false });
    if (delivery.telegramSent && delivery.emailSent) {
        return { status: 'sent', telegramSent: true, emailSent: true };
    }

    const pending = await PendingOrder.create({
        ...orderData,
        telegramSent: delivery.telegramSent,
        emailSent: delivery.emailSent,
        attempts: 1,
        lastError: delivery.errors.join('; '),
    });
    console.error(`Order queued in MongoDB (${pending._id}):`, pending.lastError);
    return { status: 'queued', id: String(pending._id), telegramSent: delivery.telegramSent, emailSent: delivery.emailSent };
}

export async function flushPendingOrders(): Promise<{ sent: number; failed: number }> {
    if (retryRunning) return { sent: 0, failed: 0 };
    retryRunning = true;
    let sent = 0;
    let failed = 0;
    try {
        const pending = await PendingOrder.find().sort({ createdAt: 1 }).limit(50);
        for (const order of pending) {
            const payload: IPendingOrderPayload = {
                items: order.items, totalPrice: order.totalPrice, customerName: order.customerName,
                phone: order.phone, email: order.email, telegram: order.telegram,
                deliveryMethod: order.deliveryMethod,
            };
            const delivery = await deliverOrder(payload, {
                telegramSent: Boolean(order.telegramSent), emailSent: Boolean(order.emailSent),
            });
            if (delivery.telegramSent && delivery.emailSent) {
                await PendingOrder.deleteOne({ _id: order._id });
                sent += 1;
                console.log(`Pending order ${order._id} delivered and removed`);
            } else {
                failed += 1;
                order.telegramSent = delivery.telegramSent;
                order.emailSent = delivery.emailSent;
                order.attempts = (order.attempts || 0) + 1;
                order.lastError = delivery.errors.join('; ');
                await order.save();
            }
        }
    } finally {
        retryRunning = false;
    }
    return { sent, failed };
}

export function startPendingOrderRetryWorker(): void {
    const intervalMs = Number(process.env.ORDER_RETRY_INTERVAL_MS || process.env.TELEGRAM_RETRY_INTERVAL_MS) || 60_000;
    if (retryTimer) clearInterval(retryTimer);
    console.log(`Pending order retry every ${intervalMs}ms`);
    setTimeout(() => flushPendingOrders().catch((err) => console.error('Pending order flush error:', err.message)), 5_000);
    retryTimer = setInterval(() => flushPendingOrders().catch((err) => console.error('Pending order flush error:', err.message)), intervalMs);
    retryTimer.unref?.();
}
