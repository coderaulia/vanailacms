import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual
} from 'node:crypto';

import { and, eq, isNotNull, isNull, lt, sql } from 'drizzle-orm';

import { getDb } from '@/db/client';
import { adminTwoFactorTable } from '@/db/schema';
import { env } from '@/services/env';

import { nowIso } from './storeShared';

const STEP_SECONDS = 30;
const CODE_DIGITS = 6;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // no i, l, o, 0, 1
const RECOVERY_COUNT = 10;
const RECOVERY_LENGTH = 12; // about 59 bits

export function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { code, cause } = error as { code?: unknown; cause?: unknown };
  return code === '42P01' || isMissingTableError(cause);
}

export function base32Encode(bytes: Buffer) {
  let bits = 0;
  let value = 0;
  let result = '';
  for (const byte of bytes) {
    value = ((value << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      result += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) result += BASE32[(value << (5 - bits)) & 31];
  return result;
}

export function base32Decode(text: string) {
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of text) {
    const index = BASE32.indexOf(char);
    if (index === -1) throw new Error('Invalid base32 text.');
    value = ((value << 5) | index) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** RFC 4226 code for one counter value. */
export function totpCode(key: Buffer, step: number, digits = CODE_DIGITS) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', key).update(counter).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits).padStart(digits, '0');
}

/** The time step whose code this is (now, one before or one after), or null. */
export function matchTotpStep(key: Buffer, code: string, now = Date.now()): number | null {
  const given = Buffer.from(code);
  if (given.length !== CODE_DIGITS) return null;
  const current = Math.floor(now / 1000 / STEP_SECONDS);
  let match: number | null = null;
  for (const step of [current - 1, current, current + 1]) {
    if (timingSafeEqual(Buffer.from(totpCode(key, step)), given)) match = step;
  }
  return match;
}

// Without PASSWORD_PEPPER the key is public, so this only hides the secret from a casual look at the database.
function encryptionKey() {
  return createHash('sha256').update('cms-two-step-login:v1\0').update(env.passwordPepper).digest();
}

export function encryptSecret(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url')).join(':');
}

export function decryptSecret(stored: string) {
  const [version, iv, tag, data] = stored.split(':');
  if (version !== 'v1' || !iv || !tag || !data) throw new Error('Unknown secret format.');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'), {
    authTagLength: 16
  });
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}

function normalizeCode(code: string) {
  return code.toLowerCase().replace(/[\s-]/g, '');
}

function hashRecoveryCode(code: string) {
  return createHash('sha256').update(normalizeCode(code)).digest('hex');
}

function newRecoveryCodes() {
  const codes = Array.from({ length: RECOVERY_COUNT }, () => {
    const chars = Array.from({ length: RECOVERY_LENGTH }, () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]);
    return chars.join('').match(/.{4}/g)!.join('-');
  });
  return { codes, hashes: codes.map(hashRecoveryCode) };
}

async function findRow(userId: string) {
  const rows = await getDb().select().from(adminTwoFactorTable).where(eq(adminTwoFactorTable.userId, userId)).limit(1);
  return rows[0] ?? null;
}

function secretKey(stored: string) {
  return base32Decode(decryptSecret(stored));
}

export async function getTwoFactorStatus(userId: string) {
  const row = await findRow(userId);
  const enabled = Boolean(row?.enabledAt);
  return { enabled, recoveryCodesLeft: enabled ? (row?.recoveryCodes.length ?? 0) : 0 };
}

/** True once the user has confirmed two-step login with a first code. */
export async function isTwoFactorEnabled(userId: string): Promise<boolean> {
  if (!env.databaseUrl) return false;
  try {
    return Boolean((await findRow(userId))?.enabledAt);
  } catch (error) {
    if (isMissingTableError(error)) return false;
    throw error;
  }
}

/** Saves a new, not yet active secret. Returns null when two-step login is already on. */
export async function startTwoFactorSetup(userId: string) {
  const secret = base32Encode(randomBytes(20));
  const values = {
    userId,
    secret: encryptSecret(secret),
    enabledAt: null,
    recoveryCodes: [],
    lastUsedStep: 0,
    createdAt: nowIso()
  };
  const rows = await getDb()
    .insert(adminTwoFactorTable)
    .values(values)
    .onConflictDoUpdate({
      target: adminTwoFactorTable.userId,
      set: values,
      setWhere: isNull(adminTwoFactorTable.enabledAt)
    })
    .returning({ userId: adminTwoFactorTable.userId });
  return rows.length > 0 ? secret : null;
}

/** Turns two-step login on with a first code. Returns the recovery codes, or null for a wrong code. */
export async function confirmTwoFactorSetup(userId: string, code: string) {
  const row = await findRow(userId);
  if (!row || row.enabledAt) return null;
  const step = matchTotpStep(secretKey(row.secret), normalizeCode(code));
  if (step === null) return null;

  const { codes, hashes } = newRecoveryCodes();
  const rows = await getDb()
    .update(adminTwoFactorTable)
    .set({ enabledAt: nowIso(), recoveryCodes: hashes, lastUsedStep: step })
    .where(
      and(
        eq(adminTwoFactorTable.userId, userId),
        isNull(adminTwoFactorTable.enabledAt),
        eq(adminTwoFactorTable.secret, row.secret)
      )
    )
    .returning({ userId: adminTwoFactorTable.userId });
  return rows.length > 0 ? codes : null;
}

/** Checks a code from the authenticator app, or a recovery code, and uses it up. */
export async function verifyTwoFactorCode(userId: string, code: string): Promise<boolean> {
  const value = normalizeCode(code);
  const row = await findRow(userId);
  if (!row?.enabledAt) return false;
  const table = adminTwoFactorTable;

  if (value.length === CODE_DIGITS) {
    let step: number | null;
    try {
      step = matchTotpStep(secretKey(row.secret), value);
    } catch {
      console.error('[two-factor] A stored secret cannot be read. Was PASSWORD_PEPPER changed?');
      return false;
    }
    if (step === null) return false;
    // One statement, so that two requests cannot both use the same code.
    const used = await getDb()
      .update(table)
      .set({ lastUsedStep: step })
      .where(and(eq(table.userId, userId), isNotNull(table.enabledAt), lt(table.lastUsedStep, step)))
      .returning({ userId: table.userId });
    return used.length > 0;
  }

  if (value.length !== RECOVERY_LENGTH) return false;
  const hash = hashRecoveryCode(value);
  const used = await getDb()
    .update(table)
    .set({ recoveryCodes: sql`${table.recoveryCodes} - ${hash}::text` })
    .where(and(eq(table.userId, userId), isNotNull(table.enabledAt), sql`${table.recoveryCodes} ? ${hash}::text`))
    .returning({ userId: table.userId });
  return used.length > 0;
}

/** Replaces all recovery codes. Returns null when two-step login is off. */
export async function replaceRecoveryCodes(userId: string) {
  const { codes, hashes } = newRecoveryCodes();
  const rows = await getDb()
    .update(adminTwoFactorTable)
    .set({ recoveryCodes: hashes })
    .where(and(eq(adminTwoFactorTable.userId, userId), isNotNull(adminTwoFactorTable.enabledAt)))
    .returning({ userId: adminTwoFactorTable.userId });
  return rows.length > 0 ? codes : null;
}

export async function removeTwoFactor(userId: string) {
  await getDb().delete(adminTwoFactorTable).where(eq(adminTwoFactorTable.userId, userId));
}
