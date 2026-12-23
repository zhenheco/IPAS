/** 經正式入口（worker/index.ts）驗證：被 Hono / Better Auth 接住的錯誤會送到 Sentry，且不含個資。 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import worker from './index';
import type { Env } from './env';
import { harness, ORIGIN } from './test/harness';

const DSN = 'https://public@o1.ingest.sentry.io/1';
const EMAIL = 'visitor@example.com';
let sent: string[];

beforeEach(() => {
  sent = [];
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) => {
    sent.push(typeof init?.body === 'string' ? init.body : new TextDecoder().decode(init?.body as Uint8Array));
    return new Response('{}');
  });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function call(path: string, init: RequestInit = {}, env: Partial<Env> = {}) {
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => { pending.push(p); }, passThroughOnException() {}, props: {} };
  const r = await (worker.fetch as unknown as (q: Request, e: Env, c: unknown) => Promise<Response>)(
    new Request(`${ORIGIN}${path}`, init), { ...harness().env, SENTRY_DSN: DSN, SENTRY_ENVIRONMENT: 'production', ...env } as Env, ctx);
  await r.text(); // SDK 在回應內容讀完後才送出
  while (pending.length) await pending.shift();
  return r;
}
const brokenDb = { prepare() { throw new Error(`D1_ERROR: boom for ${EMAIL}`, { cause: new Error(`boom for ${EMAIL}`) }); } } as unknown as Env['DB'];
const magicLink = {
  method: 'POST', body: JSON.stringify({ email: EMAIL, callbackURL: '/account/' }),
  headers: { 'content-type': 'application/json', origin: ORIGIN, cookie: 'secret-cookie=abc', 'cf-connecting-ip': '203.0.113.9' },
};

function expectCleanEvent() {
  const events = sent.filter((e) => e.includes('"exception"'));
  expect(events).toHaveLength(1);
  expect(events[0]).toContain('D1_ERROR: boom');
  expect(events[0]).toContain('"environment":"production"');
  expect(events[0]).toContain('"infer_ip":"never"'); // 否則 Sentry 會以連線來源補上 IP
  for (const pii of [EMAIL, 'secret-cookie', '203.0.113.9', 'callbackURL', 'token=private']) expect(sent.join('\n')).not.toContain(pii);
}

it('reports an error caught by Hono, without personal data', async () => {
  const r = await call('/api/pricing?token=private', { headers: magicLink.headers }, { DB: brokenDb });
  expect(r.status).toBe(500);
  expectCleanEvent();
});

it('reports an error caught by Better Auth, without personal data', async () => {
  const r = await call('/api/auth/sign-in/magic-link?token=private', magicLink, { DB: brokenDb });
  expect(r.status).toBe(500);
  expectCleanEvent();
});

// 查登入狀態時 D1 故障：Better Auth 把原錯誤包成 APIError（原錯誤在 cause），並在端點內就轉成回應
it.each(['/api/me', '/api/auth/get-session'])('reports the root cause once when the session lookup fails: %s', async (path) => {
  const cookie = await harness().signIn(EMAIL);
  const r = await call(path, { headers: { cookie } }, { DB: brokenDb });
  expect(r.status).toBe(500);
  expectCleanEvent();
});

it('sends nothing for expected 4xx responses', async () => {
  expect((await call('/api/me')).status).toBe(401);
  expect((await call('/api/auth/sign-in/magic-link', { ...magicLink, body: '{"email":"bad"}' })).status).toBe(400);
  expect(sent).toEqual([]);
});

it('keeps working and sends nothing without a DSN', async () => {
  expect((await call('/api/pricing', {}, { DB: brokenDb, SENTRY_DSN: undefined })).status).toBe(500);
  expect(sent).toEqual([]);
});
