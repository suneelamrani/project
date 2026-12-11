import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTelegramHandler } from './telegram';

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function createRequest(body, method = 'POST') {
  return { method, body };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Telegram API route', () => {
  it('sends one notification for a valid submission', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ ok: true }),
    });
    const handler = createTelegramHandler({
      env: {
        TELEGRAM_BOT_TOKEN: 'test-token',
        TELEGRAM_CHAT_ID: '-1001234567890',
      },
      fetchImpl,
    });
    const res = createResponse();

    await handler(createRequest({
      name: 'Jean <Dupont>',
      email: 'jean@example.com',
      phone: '+33 6 12 34 56 78',
    }), res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Telegram notification sent.',
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe(
      'https://api.telegram.org/bottest-token/sendMessage'
    );
    expect(fetchImpl.mock.calls[0][1].body).toContain('Jean &lt;Dupont&gt;');
  });

  it('rejects missing fields and invalid email addresses', async () => {
    const handler = createTelegramHandler({
      env: {
        TELEGRAM_BOT_TOKEN: 'test-token',
        TELEGRAM_CHAT_ID: '-1001234567890',
      },
      fetchImpl: vi.fn(),
    });

    const missingFieldCases = [
      { name: '', email: 'jean@example.com', phone: '06 12 34 56 78' },
      { name: 'Jean Dupont', email: '', phone: '06 12 34 56 78' },
      { name: 'Jean Dupont', email: 'jean@example.com', phone: '' },
    ];

    for (const body of missingFieldCases) {
      const missingRes = createResponse();
      await handler(createRequest(body), missingRes);
      expect(missingRes.statusCode).toBe(400);
    }

    const invalidEmailRes = createResponse();
    await handler(createRequest({
      name: 'Jean Dupont',
      email: 'not-an-email',
      phone: '06 12 34 56 78',
    }), invalidEmailRes);
    expect(invalidEmailRes.statusCode).toBe(400);
  });

  it('handles Telegram API failures and network failures', async () => {
    const apiFailureHandler = createTelegramHandler({
      env: {
        TELEGRAM_BOT_TOKEN: 'test-token',
        TELEGRAM_CHAT_ID: '-1001234567890',
      },
      fetchImpl: vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: vi.fn().mockResolvedValue({ ok: false }),
      }),
    });
    const apiFailureRes = createResponse();
    await apiFailureHandler(createRequest({
      name: 'Jean Dupont',
      email: 'jean@example.com',
      phone: '06 12 34 56 78',
    }), apiFailureRes);
    expect(apiFailureRes.statusCode).toBe(502);

    const networkFailureHandler = createTelegramHandler({
      env: {
        TELEGRAM_BOT_TOKEN: 'test-token',
        TELEGRAM_CHAT_ID: '-1001234567890',
      },
      fetchImpl: vi.fn().mockRejectedValue(new Error('Network unavailable')),
    });
    const networkFailureRes = createResponse();
    await networkFailureHandler(createRequest({
      name: 'Jean Dupont',
      email: 'jean@example.com',
      phone: '06 12 34 56 78',
    }), networkFailureRes);
    expect(networkFailureRes.statusCode).toBe(502);
  });

  it('returns controlled errors for missing configuration and unsupported methods', async () => {
    const missingConfigHandler = createTelegramHandler({
      env: {},
      fetchImpl: vi.fn(),
    });
    const missingConfigRes = createResponse();
    await missingConfigHandler(createRequest({
      name: 'Jean Dupont',
      email: 'jean@example.com',
      phone: '06 12 34 56 78',
    }), missingConfigRes);
    expect(missingConfigRes.statusCode).toBe(500);

    const methodHandler = createTelegramHandler({
      env: {
        TELEGRAM_BOT_TOKEN: 'test-token',
        TELEGRAM_CHAT_ID: '-1001234567890',
      },
      fetchImpl: vi.fn(),
    });
    const methodRes = createResponse();
    await methodHandler(createRequest({}, 'GET'), methodRes);
    expect(methodRes.statusCode).toBe(405);
    expect(methodRes.headers.Allow).toBe('POST');
  });
});
