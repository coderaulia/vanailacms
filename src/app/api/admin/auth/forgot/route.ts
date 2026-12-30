import { after, NextResponse } from 'next/server';

import { ADMIN_NEEDS_DATABASE_MESSAGE } from '@/features/cms/adminTypes';
import { isPasswordResetReady, RESET_NOT_READY_MESSAGE, sendPasswordResetLink } from '@/features/cms/passwordReset';
import { isEmailConfigured } from '@/services/email';
import { env } from '@/services/env';
import {
  assertCsrfToken,
  assertRateLimit,
  assertTrustedMutationRequest,
  readJsonWithLimit
} from '@/services/requestSecurity';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const originFailure = assertTrustedMutationRequest(request);
  if (originFailure) return originFailure;

  const csrfFailure = assertCsrfToken(request);
  if (csrfFailure) return csrfFailure;

  if (!env.databaseUrl) return fail(ADMIN_NEEDS_DATABASE_MESSAGE, 503);

  const rateLimitFailure = await assertRateLimit(request, 'admin-password-forgot', 5, 60_000);
  if (rateLimitFailure) return rateLimitFailure;

  const parsed = await readJsonWithLimit(request, 4_096);
  if (!parsed.ok) return parsed.response;
  const value = (parsed.value as { email?: unknown } | null)?.email;
  const email = typeof value === 'string' ? value.trim() : '';
  if (!email.includes('@')) return fail('Enter your email address.', 400);

  if (!isEmailConfigured()) {
    return fail(
      'This site cannot send email yet. Ask the person who runs it to run: npm run admin:reset-password -- your@email',
      503
    );
  }
  if (!(await isPasswordResetReady())) return fail(RESET_NOT_READY_MESSAGE, 503);

  // Looking up the account and sending happen after the answer, so its timing tells nothing.
  after(async () => {
    try {
      await sendPasswordResetLink(request, email);
    } catch (error) {
      console.error('[auth] password reset email failed:', error instanceof Error ? error.message : 'unknown error');
    }
  });

  return NextResponse.json({
    ok: true,
    message: 'If that address has an account, we sent it a link. The link works for 30 minutes.'
  });
}
