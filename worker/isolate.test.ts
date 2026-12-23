/** 同一個 Worker 執行個體連續處理多個請求：前一個請求留下的非同步工作不可拖垮後面的請求。 */
import { expect, it, vi } from 'vitest';
import { harness } from './test/harness';
import type * as AuthModule from './auth';

const h = vi.hoisted(() => ({ created: 0 }));

// workerd 中，請求結束後它建立的 promise 永遠不會 settle；Node 沒有此限制，故以第一個請求的 auth 永不完成來模擬
vi.mock('./auth', async (original) => {
  const real = await original<typeof AuthModule>();
  return {
    ...real,
    createAuth: (...args: Parameters<typeof real.createAuth>) => {
      const auth = real.createAuth(...args);
      if (h.created++ > 0) return auth;
      const never = () => new Promise<never>(() => {});
      return { ...auth, handler: never, api: { ...auth.api, getSession: never } };
    },
  };
});

it('a request that ended during auth init does not break later requests on the same isolate', async () => {
  const { fetchApp } = harness();
  void fetchApp('/api/me');
  const status = async (path: string) => Promise.race([
    Promise.resolve(fetchApp(path)).then((r) => r.status),
    new Promise((r) => setTimeout(r, 1000, 'hung')),
  ]);
  expect(await Promise.all(['/api/me', '/api/pricing', '/api/auth/get-session', '/api/auth/ok'].map(status))).toEqual([401, 200, 200, 200]);
});

it('building auth per request adds no schema introspection queries', async () => {
  const { env, fetchApp } = harness();
  const prepare = vi.spyOn(env.DB, 'prepare');
  h.created = 1; // 不套用上面的「永不完成」模擬
  expect((await fetchApp('/api/pricing')).status).toBe(200);
  expect(prepare.mock.calls.filter(([sql]) => sql.includes('sqlite_master'))).toEqual([]);
});
