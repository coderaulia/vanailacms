import { createHash } from 'node:crypto';

import { and, eq, ne } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import { getDb } from '@/db/client';
import { adminSessionsTable } from '@/db/schema';
import { assertAdminRequest, logAdminAuditEvent } from '@/features/cms/adminAuth';
import type { AdminSessionUser } from '@/features/cms/adminTypes';
import { isMissingTableError } from '@/features/cms/twoFactor';
import { assertRateLimit, readCookieValue, readJsonWithLimit } from '@/services/requestSecurity';
import { env } from '@/services/env';

export const WRONG_CODE = 'That code did not work. If you just used it, wait for the next one.';

export function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** Runs a handler for the signed-in user's own account. */
export async function forOwnAccount(
  request: Request,
  handler: (user: AdminSessionUser) => Promise<NextResponse>
): Promise<NextResponse> {
  try {
    const auth = await assertAdminRequest(request);
    if (auth instanceof NextResponse) {
      auth.headers.set('Cache-Control', 'no-store');
      return auth;
    }

    if (!env.databaseUrl || auth.user.id === 'legacy-token-admin' || auth.user.id === 'env-admin-fallback') {
      return reply(
        { error: 'Two-step login needs a real account. Set up the database and sign in with a team account.' },
        409
      );
    }

    return await handler(auth.user);
  } catch (error) {
    if (isMissingTableError(error)) {
      return reply({ error: 'The database is not up to date. Run "npm run db:migrate" first.' }, 503);
    }
    console.error('[two-factor] Request failed:', error instanceof Error ? error.name : 'unknown error');
    return reply({ error: 'Something went wrong with two-step login.' }, 500);
  }
}

/** Reads the code or password from the body, after counting the attempt. */
export async function readProof(
  request: Request,
  userId: string,
  field: 'code' | 'password' = 'code'
): Promise<string | NextResponse> {
  const limited = await assertRateLimit(request, `two-factor-code:${userId}`, 10, 10 * 60 * 1000);
  if (limited) return limited;

  const body = await readJsonWithLimit(request, 1024);
  if (!body.ok) return body.response;
  const value = (body.value as Record<string, unknown> | null)?.[field];
  return typeof value === 'string' && value.trim() ? value : reply({ error: `Enter your ${field}.` }, 400);
}

export async function audit(request: Request, action: string, userId: string) {
  try {
    await logAdminAuditEvent(request, { action, entityType: 'admin_user', entityId: userId, userId });
  } catch {
    // swallow audit log failures
  }
}

export async function endOtherSessions(request: Request, userId: string) {
  const token = readCookieValue(request, 'cms_admin_session');
  const current = createHash('sha256').update(token).digest('hex');
  await getDb()
    .delete(adminSessionsTable)
    .where(and(eq(adminSessionsTable.userId, userId), ne(adminSessionsTable.sessionToken, current)));
}
