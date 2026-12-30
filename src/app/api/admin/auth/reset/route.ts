import { NextResponse } from 'next/server';

import { ADMIN_NEEDS_DATABASE_MESSAGE, RESET_PASSWORD_MIN_LENGTH } from '@/features/cms/adminTypes';
import { isPasswordResetReady, RESET_NOT_READY_MESSAGE, resetPasswordWithToken } from '@/features/cms/passwordReset';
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

  const rateLimitFailure = await assertRateLimit(request, 'admin-password-reset', 8, 60_000);
  if (rateLimitFailure) return rateLimitFailure;

  const parsed = await readJsonWithLimit(request, 4_096);
  if (!parsed.ok) return parsed.response;
  const body = parsed.value as { token?: unknown; password?: unknown } | null;
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  // Sign in ignores spaces at either end, so they do not count here.
  const password = typeof body?.password === 'string' ? body.password.trim() : '';

  if (password.length < RESET_PASSWORD_MIN_LENGTH) {
    return fail(`Use at least ${RESET_PASSWORD_MIN_LENGTH} characters.`, 400);
  }
  if (!(await isPasswordResetReady())) return fail(RESET_NOT_READY_MESSAGE, 503);

  if (!token || !(await resetPasswordWithToken(request, token, password))) {
    return fail('This link is no longer valid. Ask for a new one.', 400);
  }

  return NextResponse.json({ ok: true, message: 'Your password is changed. You can sign in now.' });
}
