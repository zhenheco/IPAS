/**
 * Sentry（組織 zhenheai、專案 ipas）：只收錯誤，不收個資。未設定 SENTRY_DSN 時不送任何資料。
 * 送出的事件由 scrubEvent 以白名單重建；Email、Cookie、標頭、IP、query、請求內容都不在其中。
 */
import { captureException, type CloudflareOptions, type ErrorEvent } from '@sentry/cloudflare';
import { isAPIError } from 'better-auth/api';
import type { Env } from './env';

/** 錯誤訊息可能夾帶使用者輸入：遮蔽 Email、網址 query、引號內的值與長識別碼 */
const scrubText = (s: string) => s
  .replace(/[^\s@<>"']+(?:@|%40)[^\s@<>"']+/gi, '[email]')
  .replace(/\?\S*/g, '?[query]')
  .replace(/'[^'\n]*'|"[^"\n]*"/g, '[literal]')
  .replace(/[A-Za-z0-9_-]{24,}/g, '[token]')
  .slice(0, 300);

function scrubEvent(e: ErrorEvent): ErrorEvent {
  return {
    type: undefined,
    event_id: e.event_id, timestamp: e.timestamp, level: e.level, platform: e.platform,
    release: e.release, environment: e.environment,
    // 要求 Sentry 不要以連線來源推測 IP
    sdk: { settings: { infer_ip: 'never' } },
    tags: { route: e.tags?.route },
    exception: {
      values: e.exception?.values?.map((x) => ({
        type: x.type, value: x.value && scrubText(x.value), mechanism: x.mechanism && { type: x.mechanism.type, handled: x.mechanism.handled },
        stacktrace: { frames: x.stacktrace?.frames?.map(({ filename, function: fn, lineno, colno, in_app }) => ({ filename, function: fn, lineno, colno, in_app })) },
      })),
    },
  };
}

export const sentryOptions = (env: Env): CloudflareOptions => ({
  dsn: env.SENTRY_DSN || undefined,
  environment: env.SENTRY_ENVIRONMENT ?? 'development',
  release: env.SENTRY_RELEASE,
  // 不跨請求共用 client，避免與登入模組相同的問題
  cacheClient: false,
  // 預設整合會讀請求內容、標頭與 console 輸出；錯誤一律由 reportError 送出，不需要它們
  defaultIntegrations: false,
  dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, databaseQueryData: false },
  beforeSend: scrubEvent,
});

/** 回報被框架接住、已轉成 500 的錯誤（不會再往外拋，SDK 自己看不到） */
export function reportError(error: unknown, route: string) {
  // Better Auth 的 APIError 沒有堆疊，真正的錯誤在 cause
  const root = isAPIError(error) && error.cause instanceof Error ? error.cause : error;
  captureException(root, { captureContext: { tags: { route: scrubText(route) } }, mechanism: { type: 'generic', handled: false } });
}
