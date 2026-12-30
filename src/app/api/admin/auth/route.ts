import { NextResponse } from 'next/server';

import { applyAdminSessionCookie, assertAdminRequest, clearAdminSessionCookie, clearLoginLockout, getLoginLockoutState, logAdminAuditEvent, loginAdminUser, logoutAdminUser, registerFailedLoginAttempt, TwoFactorRequiredError } from '@/features/cms/adminAuth';
import { ADMIN_NEEDS_DATABASE_MESSAGE, type AdminLoginPayload } from '@/features/cms/adminTypes';
import { env } from '@/services/env';
import { assertCsrfToken, assertRateLimit, assertTrustedMutationRequest } from '@/services/requestSecurity';

function tooManyAttempts(retryAfter: number) {
  return NextResponse.json(
    { error: `Too many failed login attempts. Try again in ${retryAfter} seconds.` },
    { status: 429, headers: { 'Retry-After': String(retryAfter), 'Cache-Control': 'no-store' } }
  );
}

export async function GET(request: Request) {
  const auth = await assertAdminRequest(request);
  if (auth instanceof NextResponse) return auth;
  const session = auth;

  return NextResponse.json({ ok: true, user: session.user });
}

export async function POST(request: Request) {
  const originFailure = assertTrustedMutationRequest(request);
  if (originFailure) return originFailure;

  const csrfFailure = assertCsrfToken(request);
  if (csrfFailure) return csrfFailure;

  if (!env.databaseUrl) {
    return NextResponse.json({ error: ADMIN_NEEDS_DATABASE_MESSAGE }, { status: 503 });
  }

  const rateLimitFailure = await assertRateLimit(request, 'admin-login', 8, 60_000);
  if (rateLimitFailure) return rateLimitFailure;

  const body = (await request.json().catch(() => null)) as Partial<AdminLoginPayload> | null;
  const email = typeof body?.email === 'string' ? body.email : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  const code = typeof body?.code === 'string' ? body.code.trim() : '';

  const lockState = await getLoginLockoutState(email);
  if (lockState.locked) {
    return tooManyAttempts(lockState.retryAfter);
  }

  let session: Awaited<ReturnType<typeof loginAdminUser>> = null;
  let codeRejected = false;
  try {
    session = await loginAdminUser(email, password, code);
  } catch (error) {
    if (!(error instanceof TwoFactorRequiredError)) throw error;
    // Asking for the code is not a failed attempt. The count stays as it is.
    if (!error.codeRejected) {
      return NextResponse.json({ twoFactorRequired: true }, { status: 401 });
    }
    codeRejected = true;
  }

  if (!session) {
    const failedState = await registerFailedLoginAttempt(email);

    try {
      await logAdminAuditEvent(request, {
        action: 'admin.login.failed',
        entityType: 'auth',
        metadata: {
          email: email.trim().toLowerCase() || 'unknown',
          ...(codeRejected ? { reason: 'two_factor_code' } : {})
        }
      });
    } catch {
      // swallow audit log failures
    }

    if (failedState.locked) {
      return tooManyAttempts(failedState.retryAfter);
    }

    if (codeRejected) {
      return NextResponse.json(
        { twoFactorRequired: true, error: 'That code did not work. Try again.' },
        { status: 401 }
      );
    }

    return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
  }

  await clearLoginLockout(email);

  try {
    await logAdminAuditEvent(request, {
      action: 'admin.login.success',
      entityType: 'auth',
      userId: session.user.id,
      metadata: { email: session.user.email }
    });
  } catch {
    // swallow audit log failures
  }

  const response = NextResponse.json({ ok: true, user: session.user });
  return applyAdminSessionCookie(response, session.sessionToken, session.expiresAt);
}

export async function DELETE(request: Request) {
  const originFailure = assertTrustedMutationRequest(request);
  if (originFailure) return originFailure;

  const csrfFailure = assertCsrfToken(request);
  if (csrfFailure) return csrfFailure;

  const auth = await assertAdminRequest(request);
  if (auth instanceof NextResponse) return auth;
  const session = auth;

  await logoutAdminUser(request);

  try {
    await logAdminAuditEvent(request, {
      action: 'admin.logout',
      entityType: 'auth',
      userId: session.user.id
    });
  } catch {
    // swallow audit log failures
  }

  const response = NextResponse.json({ ok: true });
  return clearAdminSessionCookie(response);
}
