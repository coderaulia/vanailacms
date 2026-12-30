import { createHash, randomBytes } from 'node:crypto';

import { and, eq, gt } from 'drizzle-orm';

import { getDb } from '@/db/client';
import { adminPasswordResetsTable, adminUsersTable } from '@/db/schema';
import { siteProfile } from '@/config/site-profile';
import { sendEmail } from '@/services/email';
import { env } from '@/services/env';

import {
  clearLoginLockout,
  hashAdminPassword,
  isMissingAdminSchemaError,
  logAdminAuditEvent,
  logoutAllSessions
} from './adminAuth';
import { nowIso } from './storeShared';

const RESET_TTL_MS = 30 * 60 * 1000;

export const RESET_NOT_READY_MESSAGE = 'Password reset is not ready yet. Run npm run db:migrate, then try again.';

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

async function audit(request: Request, action: string, userId: string) {
  try {
    await logAdminAuditEvent(request, { action, entityType: 'auth', userId, entityId: userId });
  } catch {
    // swallow audit log failures
  }
}

export async function isPasswordResetReady() {
  try {
    await getDb().select({ id: adminPasswordResetsTable.id }).from(adminPasswordResetsTable).limit(1);
    return true;
  } catch (error) {
    if (!isMissingAdminSchemaError(error)) throw error;
    return false;
  }
}

/** Emails a reset link if the address has an account. Says nothing either way. */
export async function sendPasswordResetLink(request: Request, email: string) {
  const rows = await getDb()
    .select()
    .from(adminUsersTable)
    .where(eq(adminUsersTable.email, email.trim().toLowerCase()))
    .limit(1);
  const user = rows[0];
  if (!user) return;

  const token = randomBytes(32).toString('hex');
  const reset = {
    userId: user.id,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + RESET_TTL_MS).toISOString(),
    createdAt: nowIso()
  };
  // One row for each user (the id is the user id), so a new link replaces the old one.
  await getDb()
    .insert(adminPasswordResetsTable)
    .values({ id: user.id, ...reset })
    .onConflictDoUpdate({ target: adminPasswordResetsTable.id, set: reset });

  // The address of the site comes from the settings, never from the request. The token sits after
  // the #, which browsers do not send to servers.
  const link = `${env.siteUrl.replace(/\/+$/, '')}/admin/login/reset#token=${token}`;
  await sendEmail({
    to: user.email,
    subject: `Reset your ${siteProfile.brand.wordmark} password`,
    text: [
      'Someone asked to reset the password for this admin account.',
      '',
      'Open this link to choose a new password. It works once, for 30 minutes.',
      link,
      '',
      'If you did not ask for this, you can ignore this email. Your password stays the same.'
    ].join('\n')
  });

  await audit(request, 'admin.password.reset_requested', user.id);
}

/** Saves a new password, signs the user out everywhere and ends any lockout and reset link. */
export async function setAdminPassword(user: { id: string; email: string }, password: string) {
  await getDb()
    .update(adminUsersTable)
    // Sign in ignores spaces at either end, so they are not saved.
    .set({ passwordHash: await hashAdminPassword(password.trim()), updatedAt: nowIso() })
    .where(eq(adminUsersTable.id, user.id));
  await logoutAllSessions(user.id);
  await clearLoginLockout(user.email);
  try {
    await getDb().delete(adminPasswordResetsTable).where(eq(adminPasswordResetsTable.userId, user.id));
  } catch (error) {
    if (!isMissingAdminSchemaError(error)) throw error;
  }
}

/** False when the link is unknown, used or too old. */
export async function resetPasswordWithToken(request: Request, token: string, password: string) {
  // Deleting and reading in one statement lets a link work only once.
  const used = await getDb()
    .delete(adminPasswordResetsTable)
    .where(
      and(
        eq(adminPasswordResetsTable.tokenHash, hashToken(token)),
        gt(adminPasswordResetsTable.expiresAt, nowIso())
      )
    )
    .returning({ userId: adminPasswordResetsTable.userId });
  if (!used[0]) return false;

  const rows = await getDb().select().from(adminUsersTable).where(eq(adminUsersTable.id, used[0].userId)).limit(1);
  const user = rows[0];
  if (!user) return false;

  await setAdminPassword(user, password);
  await audit(request, 'admin.password.reset', user.id);
  return true;
}
