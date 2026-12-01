const MAX_BODY_BYTES = 16 * 1024;
const MAX_MESSAGE_LENGTH = 4096;

function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
        },
    });
}

export default {
    async fetch(request, env) {
        if (request.method === 'GET') {
            return jsonResponse({ status: 'ok' });
        }

        if (request.method !== 'POST') {
            return jsonResponse({ error: 'Method not allowed' }, 405);
        }

        if (!env.GATEWAY_SECRET || request.headers.get('authorization') !== `Bearer ${env.GATEWAY_SECRET}`) {
            return jsonResponse({ error: 'Unauthorized' }, 401);
        }

        const contentLength = Number(request.headers.get('content-length')) || 0;
        if (contentLength > MAX_BODY_BYTES) {
            return jsonResponse({ error: 'Request body is too large' }, 413);
        }

        let payload;
        try {
            payload = await request.json();
        } catch {
            return jsonResponse({ error: 'Invalid JSON' }, 400);
        }

        const text = typeof payload?.text === 'string' ? payload.text : '';
        if (!text || text.length > MAX_MESSAGE_LENGTH) {
            return jsonResponse({ error: 'Invalid message text' }, 400);
        }

        if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
            return jsonResponse({ error: 'Worker secrets are not configured' }, 503);
        }

        const telegramPayload = {
            chat_id: env.TELEGRAM_CHAT_ID,
            text,
            ...(payload.parse_mode === 'Markdown' ? { parse_mode: 'Markdown' } : {}),
        };

        const telegramResponse = await fetch(
            `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
            {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(telegramPayload),
            },
        );

        const responseBody = await telegramResponse.text();
        return new Response(responseBody, {
            status: telegramResponse.status,
            headers: {
                'content-type': 'application/json; charset=utf-8',
                'cache-control': 'no-store',
            },
        });
    },
};
