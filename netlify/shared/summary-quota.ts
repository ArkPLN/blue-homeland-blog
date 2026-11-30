import { getStore } from '@netlify/blobs';

export const SUMMARY_DAILY_LIMIT_DEFAULT = 50;
export const SUMMARY_QUOTA_STORE_NAME = 'ai-summary-quota';

export function getDailyLimit(): number {
  const raw = process.env.SUMMARY_DAILY_LIMIT_IP?.trim();
  if (!raw) return SUMMARY_DAILY_LIMIT_DEFAULT;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return SUMMARY_DAILY_LIMIT_DEFAULT;
  return Math.min(10_000, Math.max(1, parsed));
}

export function isQuotaEnabled(): boolean {
  const raw = process.env.SUMMARY_DAILY_LIMIT_ENABLED?.trim().toLowerCase();
  if (!raw) return true;
  return raw !== '0' && raw !== 'false' && raw !== 'off' && raw !== 'no';
}

export function sanitizeIpForKey(ip: string): string {
  const cleaned = ip.trim().slice(0, 64);
  const replaced = cleaned.replace(/[^A-Za-z0-9_-]/g, '_');
  return replaced || 'unknown';
}

export function getTodayDateKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function quotaKeyFor(ip: string, dateKey: string): string {
  return `daily:${dateKey}:${sanitizeIpForKey(ip)}`;
}

interface ClientIpContext {
  ip?: unknown;
}

function headerValue(request: Request, name: string): string {
  try {
    return request.headers.get(name)?.trim() ?? '';
  } catch {
    return '';
  }
}

// 优先级：函数上下文 IP > 网关透传头 > X-Forwarded-For 首段
export function getClientIp(request: Request, context?: ClientIpContext): string {
  const contextIp = typeof context?.ip === 'string' ? context.ip.trim() : '';
  if (contextIp) return contextIp.slice(0, 64);

  const direct =
    headerValue(request, 'x-nf-client-connection-ip') ||
    headerValue(request, 'x-real-ip');
  if (direct) return direct.slice(0, 64);

  const forwarded = headerValue(request, 'x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }

  return 'unknown';
}

export function secondsUntilMidnightUtc(now = new Date()): number {
  const midnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
  );
  return Math.max(1, Math.ceil((midnight - now.getTime()) / 1000));
}

export function isQuotaExceeded(count: number, limit: number): boolean {
  return count >= limit;
}

export interface QuotaCheckResult {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSec: number;
}

// 配额存储不可用时直接放行，避免误伤正常阅读
export async function checkAndIncrementDailyQuota(
  ip: string,
  limitOverride?: number,
): Promise<QuotaCheckResult> {
  const limit = limitOverride ?? getDailyLimit();
  const retryAfterSec = secondsUntilMidnightUtc();

  if (!isQuotaEnabled()) {
    return { allowed: true, count: 0, limit, retryAfterSec };
  }

  const key = quotaKeyFor(ip, getTodayDateKey());

  try {
    const store = getStore(SUMMARY_QUOTA_STORE_NAME);
    const raw = await store.get(key);
    let count = 0;
    if (typeof raw === 'string' && raw) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (
          typeof parsed === 'object' &&
          parsed !== null &&
          typeof (parsed as { count?: unknown }).count === 'number'
        ) {
          count = (parsed as { count: number }).count;
        } else if (typeof parsed === 'number') {
          count = parsed;
        }
      } catch {
        count = 0;
      }
    }

    if (isQuotaExceeded(count, limit)) {
      return { allowed: false, count, limit, retryAfterSec };
    }

    const next = count + 1;
    await store.set(
      key,
      JSON.stringify({ count: next, updatedAt: new Date().toISOString() }),
    );
    return { allowed: true, count: next, limit, retryAfterSec };
  } catch (error) {
    console.error('[ai-summary] Quota store unavailable, fail open', {
      type: error instanceof Error ? error.name : 'UnknownError',
    });
    return { allowed: true, count: 0, limit, retryAfterSec };
  }
}
