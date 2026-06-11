import axios from 'axios';

export interface IOrderItem {
    id: string;
    name: string;
    price: number;
    selectedSize?: { name: string };
    selectedColor?: { colorName: string };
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

const clean = (text: unknown): string => {
    return String(text || '—').replace(/[_*`\[]/g, '\\$&');
};

export const sendOrderToTelegram = async (orderData: IOrder): Promise<void> => {
    const { items, totalPrice, customerName, phone, email, telegram, deliveryMethod } = orderData;
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    const itemsList = items.map((item, index) => {
        const color = item.selectedColor?.colorName || '—';
        const size = item.selectedSize?.name || '—';
        const name = item.name || 'Товар без названия';
        const id = item.id || '—';
        const price = item.price || 0;

        return (
            `${index + 1}. *${clean(name)}*\n` +
            `Артикул: \`${clean(id)}\`\n` +
            `Размер: ${clean(size)}\n` +
            `Цвет: ${clean(color)}\n` +
            `Цена: ${price} ₽`
        );
    }).join('\n\n');

    const message =
        `*НОВЫЙ ЗАКАЗ ART NEXUS*\n\n` +
        `*Клиент:* ${clean(customerName)}\n` +
        `*Телефон:* ${clean(phone)}\n` +
        `*Email:* ${clean(email)}\n` +
        `*TG:* ${clean(telegram)}\n` +
        `*Доставка:* ${clean(deliveryMethod)}\n\n` +
        `*Товары:*\n${itemsList}\n\n` +
        `*ИТОГО:* ${totalPrice} ₽`;

    try {
        await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
            chat_id: chatId,
            text: message,
            parse_mode: 'Markdown',
        });
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            console.error('Telegram API Error Data:', error.response?.data);
        }
        throw error;
    }
};
