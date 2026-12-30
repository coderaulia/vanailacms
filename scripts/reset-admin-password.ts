/**
 * Gives an admin account a new password, for when email is not set up.
 *
 * Usage:
 *   npm run admin:reset-password -- someone@site.com
 *   npm run admin:reset-password -- someone@site.com --disable-2fa
 *
 * Uses DATABASE_URL and PASSWORD_PEPPER from the environment, .env.local or .env.
 */
import '../src/services/loadLocalEnv';

import { randomBytes } from 'node:crypto';

import { eq } from 'drizzle-orm';

import { getDb } from '../src/db/client';
import { adminTwoFactorTable, adminUsersTable } from '../src/db/schema';
import { logAdminAuditEvent } from '../src/features/cms/adminAuth';
import { setAdminPassword } from '../src/features/cms/passwordReset';
import { env } from '../src/services/env';

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
const disableTwoFactor = args.includes('--disable-2fa');
const email = args.find((arg) => !arg.startsWith('--'))?.trim().toLowerCase();
const unknown = args.filter((arg) => arg.startsWith('--') && arg !== '--disable-2fa');

if (!email || unknown.length > 0) {
  stop('Usage: npm run admin:reset-password -- someone@site.com [--disable-2fa]');
}
if (!env.databaseUrl) {
  stop('DATABASE_URL is not set. Set it in the environment, .env.local or .env.');
}

const [user] = await getDb()
  .select({ id: adminUsersTable.id, email: adminUsersTable.email })
  .from(adminUsersTable)
  .where(eq(adminUsersTable.email, email));

if (!user) {
  stop(`No admin account uses the email ${email}.`);
}

const password = randomBytes(18).toString('base64url');
await setAdminPassword(user, password);

console.log(`New password for ${user.email} (shown only once):\n\n  ${password}\n`);
console.log('All sessions for this account are ended.');

if (disableTwoFactor) {
  await getDb().delete(adminTwoFactorTable).where(eq(adminTwoFactorTable.userId, user.id));
  console.log('Two-step login is turned off for this account.');
}

await logAdminAuditEvent(
  new Request('http://localhost', { headers: { 'user-agent': 'reset-admin-password script' } }),
  { action: 'admin.password.reset_by_script', entityType: 'auth', userId: user.id, metadata: { disableTwoFactor } }
);

if (!env.passwordPepper) {
  console.log('Note: PASSWORD_PEPPER is not set here. If the site uses one, set it and run this again.');
}
process.exit(0);
