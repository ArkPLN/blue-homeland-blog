import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  checkAndIncrementDailyQuota,
  getClientIp,
  getDailyLimit,
  getTodayDateKey,
  isQuotaEnabled,
  isQuotaExceeded,
  quotaKeyFor,
  sanitizeIpForKey,
  secondsUntilMidnightUtc,
} from '../netlify/shared/summary-quota';

afterEach(() => {
  delete process.env.SUMMARY_DAILY_LIMIT_IP;
  delete process.env.SUMMARY_DAILY_LIMIT_ENABLED;
  vi.unstubAllGlobals();
});

describe('getDailyLimit', () => {
  it('defaults to 50', () => {
    expect(getDailyLimit()).toBe(50);
  });

  it('reads a custom value and clamps bounds', () => {
    process.env.SUMMARY_DAILY_LIMIT_IP = '120';
    expect(getDailyLimit()).toBe(120);
    process.env.SUMMARY_DAILY_LIMIT_IP = '0';
    expect(getDailyLimit()).toBe(1);
    process.env.SUMMARY_DAILY_LIMIT_IP = 'not-a-number';
    expect(getDailyLimit()).toBe(50);
  });
});

describe('isQuotaEnabled', () => {
  it('is enabled by default', () => {
    expect(isQuotaEnabled()).toBe(true);
  });

  it('respects explicit disable values', () => {
    process.env.SUMMARY_DAILY_LIMIT_ENABLED = 'false';
    expect(isQuotaEnabled()).toBe(false);
    process.env.SUMMARY_DAILY_LIMIT_ENABLED = '0';
    expect(isQuotaEnabled()).toBe(false);
  });
});

describe('getClientIp', () => {
  it('prefers function context ip', () => {
    const request = new Request('https://example.com/api/summary?slug=a', {
      headers: { 'x-forwarded-for': '9.9.9.9' },
    });
    expect(getClientIp(request, { ip: '1.2.3.4' })).toBe('1.2.3.4');
  });

  it('falls back to gateway headers then forwarded-for', () => {
    const gateway = new Request('https://example.com/', {
      headers: { 'x-nf-client-connection-ip': '5.6.7.8' },
    });
    expect(getClientIp(gateway)).toBe('5.6.7.8');

    const forwarded = new Request('https://example.com/', {
      headers: { 'x-forwarded-for': '9.9.9.9, 8.8.8.8' },
    });
    expect(getClientIp(forwarded)).toBe('9.9.9.9');
  });

  it('returns unknown when nothing is available', () => {
    expect(getClientIp(new Request('https://example.com/'))).toBe('unknown');
  });
});

describe('quota key helpers', () => {
  it('sanitizes ipv6 separators', () => {
    expect(sanitizeIpForKey('2001:db8::1')).toBe('2001_db8__1');
    expect(sanitizeIpForKey('')).toBe('unknown');
  });

  it('builds date partitioned keys', () => {
    expect(quotaKeyFor('1.2.3.4', '2026-11-30')).toBe('daily:2026-11-30:1_2_3_4');
    expect(getTodayDateKey(new Date('2026-11-30T12:00:00Z'))).toBe('2026-11-30');
  });

  it('computes retry delay within one day', () => {
    const secs = secondsUntilMidnightUtc(new Date('2026-11-30T12:00:00Z'));
    expect(secs).toBeGreaterThan(0);
    expect(secs).toBeLessThanOrEqual(86400);
  });

  it('detects exceeded counts', () => {
    expect(isQuotaExceeded(50, 50)).toBe(true);
    expect(isQuotaExceeded(49, 50)).toBe(false);
  });
});

describe('checkAndIncrementDailyQuota', () => {
  it('fails open when the blob store is unavailable', async () => {
    const result = await checkAndIncrementDailyQuota('9.9.9.9', 50);
    expect(result.allowed).toBe(true);
    expect(result.limit).toBe(50);
  });

  it('short-circuits when disabled', async () => {
    process.env.SUMMARY_DAILY_LIMIT_ENABLED = 'false';
    const result = await checkAndIncrementDailyQuota('9.9.9.9', 50);
    expect(result).toMatchObject({ allowed: true, count: 0, limit: 50 });
  });
});
