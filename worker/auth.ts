/**
 * Better Auth（執行於 Worker 內）：Google 登入 + magic link。
 * 資料表見 migrations/0001_init.sql；資料存取經 Kysely（ADR 0002）。
 * Session cookie 為 host-only（ipas.zhenhe-co.com），HTTPS 下自動加 Secure，SameSite=Lax。
 */
import { betterAuth } from 'better-auth';
import { createAuthMiddleware, isAPIError } from 'better-auth/api';
import { magicLink } from 'better-auth/plugins/magic-link';
import type { DB } from './db';
import type { EmailSender } from './email';
import { magicLinkEmail } from './email';
import type { Env } from './env';
import { reportError } from './sentry';

export function createAuth(env: Env, db: DB, mailer: EmailSender) {
  const origin = new URL(env.BETTER_AUTH_URL).origin;
  const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } }
    : {};
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [origin],
    database: { db, type: 'sqlite' },
    socialProviders: google,
    // Google 回呼網址：{BETTER_AUTH_URL}/api/auth/callback/google
    account: { accountLinking: { enabled: true, trustedProviders: ['google'] } },
    plugins: [
      magicLink({
        expiresIn: 300,
        sendMagicLink: async ({ email, url }) => { await mailer.send(magicLinkEmail(email, url)); },
      }),
    ],
    telemetry: { enabled: false },
    // 每個請求都會建立一份 auth；結構由 migrations 管理，不需每次多查兩次 D1
    advanced: { database: { validateSchema: false } },
    // 端點內拋出的 5xx APIError 會直接轉成回應，不經過下面的 onError。
    // 只處理 HTTP 請求：由 auth.api.* 直接呼叫時錯誤會往外拋，由 Hono 的 onError 回報
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        const e = ctx.context.returned;
        if (ctx.request && isAPIError(e) && e.statusCode >= 500) reportError(e, '/api/auth/*');
      }),
    },
    // Better Auth 會自行接住錯誤並回 500，不會到 Hono 的 onError；4xx 屬預期回應，不回報
    onAPIError: {
      onError: (e) => {
        if (isAPIError(e) && e.statusCode < 500) return;
        console.error('[auth]', e);
        reportError(e, '/api/auth/*');
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
