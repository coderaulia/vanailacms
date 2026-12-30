// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  row: null as Record<string, unknown> | null,
  error: null as Error | null,
  updated: true,
  writes: [] as Record<string, unknown>[]
}));

vi.mock('@/db/client', () => ({
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            if (db.error) throw db.error;
            return db.row ? [db.row] : [];
          }
        })
      })
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => ({
        where: () => ({
          returning: async () => {
            db.writes.push(values);
            return db.updated ? [{ userId: 'u1' }] : [];
          }
        })
      })
    }),
    insert: () => ({
      values: () => ({
        onConflictDoUpdate: (config: { setWhere?: unknown }) => ({
          returning: async () => {
            // Postgres skips the update when setWhere does not match, and returns no row.
            expect(config.setWhere).toBeDefined();
            return db.row?.enabledAt ? [] : [{ userId: 'u1' }];
          }
        })
      })
    })
  })
}));

import {
  base32Decode,
  base32Encode,
  confirmTwoFactorSetup,
  decryptSecret,
  encryptSecret,
  isTwoFactorEnabled,
  matchTotpStep,
  startTwoFactorSetup,
  totpCode,
  verifyTwoFactorCode
} from '@/features/cms/twoFactor';

const rfcKey = Buffer.from('12345678901234567890');

beforeEach(() => {
  db.row = null;
  db.error = null;
  db.updated = true;
  db.writes = [];
  vi.stubEnv('DATABASE_URL', 'postgresql://example.invalid/postgres');
  vi.stubEnv('PASSWORD_PEPPER', 'a-test-pepper');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('codes', () => {
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130']
  ])('matches the RFC 6238 vector at %i', (seconds, expected) => {
    expect(totpCode(rfcKey, Math.floor(seconds / 30), 8)).toBe(expected);
  });

  it('accepts one step before and after, and nothing further', () => {
    const now = 1_700_000_000_000;
    const step = Math.floor(now / 30_000);
    for (const offset of [-1, 0, 1]) {
      expect(matchTotpStep(rfcKey, totpCode(rfcKey, step + offset), now)).toBe(step + offset);
    }
    expect(matchTotpStep(rfcKey, totpCode(rfcKey, step - 2), now)).toBeNull();
    expect(matchTotpStep(rfcKey, totpCode(rfcKey, step + 2), now)).toBeNull();
    expect(matchTotpStep(rfcKey, '12345', now)).toBeNull();
  });

  it('writes base32 as in RFC 4648', () => {
    expect(base32Encode(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    expect(base32Decode('MZXW6YTBOI').toString()).toBe('foobar');
  });
});

describe('stored secret', () => {
  it('survives encryption and cannot be read with another pepper', () => {
    const stored = encryptSecret('JBSWY3DPEHPK3PXP');
    expect(stored).toMatch(/^v1:/);
    expect(stored).not.toContain('JBSWY3DPEHPK3PXP');
    expect(decryptSecret(stored)).toBe('JBSWY3DPEHPK3PXP');
    vi.stubEnv('PASSWORD_PEPPER', 'another');
    expect(() => decryptSecret(stored)).toThrow();
  });
});

describe('account state', () => {
  it('is off without a confirmed row', async () => {
    expect(await isTwoFactorEnabled('u1')).toBe(false);
    db.row = { enabledAt: null };
    expect(await isTwoFactorEnabled('u1')).toBe(false);
    db.row = { enabledAt: '2026-01-01T00:00:00Z' };
    expect(await isTwoFactorEnabled('u1')).toBe(true);
  });

  it('is off when the table is missing, but other errors are thrown', async () => {
    db.error = new Error('query failed', { cause: Object.assign(new Error('no table'), { code: '42P01' }) });
    expect(await isTwoFactorEnabled('u1')).toBe(false);
    db.error = Object.assign(new Error('connection refused'), { code: 'ECONNREFUSED' });
    await expect(isTwoFactorEnabled('u1')).rejects.toThrow('connection refused');
  });

  it('does not replace the secret of an account that has it on', async () => {
    db.row = { enabledAt: '2026-01-01T00:00:00Z' };
    expect(await startTwoFactorSetup('u1')).toBeNull();
    db.row = null;
    expect(await startTwoFactorSetup('u1')).toMatch(/^[A-Z2-7]{32}$/);
  });

  it('gives ten readable recovery codes on confirm and stores only hashes', async () => {
    vi.useFakeTimers({ now: 1_700_000_000_000 });
    db.row = { enabledAt: null, secret: encryptSecret(base32Encode(rfcKey)) };
    expect(await confirmTwoFactorSetup('u1', '000000')).toBeNull();
    const codes = await confirmTwoFactorSetup('u1', totpCode(rfcKey, Math.floor(Date.now() / 30_000)));
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes!) expect(code).toMatch(/^[a-hjkmnp-z2-9]{4}(-[a-hjkmnp-z2-9]{4}){2}$/);
    expect(JSON.stringify(db.writes)).not.toContain(codes![0]);
  });

  it('refuses a code when the database says it was used already', async () => {
    vi.useFakeTimers({ now: 1_700_000_000_000 });
    db.row = { enabledAt: 'x', secret: encryptSecret(base32Encode(rfcKey)) };
    const code = totpCode(rfcKey, Math.floor(Date.now() / 30_000));
    expect(await verifyTwoFactorCode('u1', `${code.slice(0, 3)} ${code.slice(3)}`)).toBe(true);
    db.updated = false;
    expect(await verifyTwoFactorCode('u1', code)).toBe(false);
  });

  it('takes a recovery code only while the database still has it, however it is typed', async () => {
    db.row = { enabledAt: 'x', secret: 'unreadable' };
    expect(await verifyTwoFactorCode('u1', ' ABCD EFGH-jkmn ')).toBe(true);
    db.updated = false;
    expect(await verifyTwoFactorCode('u1', 'abcd-efgh-jkmn')).toBe(false);
  });

  it('writes nothing for a wrong code', async () => {
    db.row = { enabledAt: 'x', secret: encryptSecret(base32Encode(rfcKey)) };
    expect(await verifyTwoFactorCode('u1', 'nope')).toBe(false);
    expect(db.writes).toHaveLength(0);
  });
});
