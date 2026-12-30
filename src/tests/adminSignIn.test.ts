// @vitest-environment node
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDb, missing, resetFakeDb, rowsOf, tables } from './helpers/fakeAuthDb';

const later = vi.hoisted(() => [] as Array<() => Promise<void>>);
const twoFactor = vi.hoisted(() => ({ isTwoFactorEnabled: vi.fn(), verifyTwoFactorCode: vi.fn() }));

vi.mock('drizzle-orm', async () => (await import('./helpers/fakeAuthDb')).fakeOperators);
vi.mock('@/db/schema', async () => (await import('./helpers/fakeAuthDb')).fakeSchema);
vi.mock('@/db/client', async () => {
  const { fakeDb } = await import('./helpers/fakeAuthDb');
  return { getDb: () => fakeDb };
});
vi.mock('@/features/cms/twoFactor', () => twoFactor);
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: (task: () => Promise<void>) => later.push(task)
}));
vi.mock('@/services/requestSecurity', async (original) => ({
  ...(await original<typeof import('@/services/requestSecurity')>()),
  assertRateLimit: async () => null
}));

const sendMail = vi.fn();
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const EMAIL = 'user@test.local';
const PASSWORD = 'first-password-123';
const NEW_PASSWORD = 'a-new-password-456';

const post = (path: string, body: unknown) =>
  new Request(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: {
      origin: 'http://localhost:3000',
      cookie: 'cms_csrf_token=t',
      'x-csrf-token': 't',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

async function call(route: 'login' | 'forgot' | 'reset', body: unknown) {
  const { POST } =
    route === 'login'
      ? await import('@/app/api/admin/auth/route')
      : route === 'forgot'
        ? await import('@/app/api/admin/auth/forgot/route')
        : await import('@/app/api/admin/auth/reset/route');
  const response = await POST(post(`/api/admin/auth/${route}`, body));
  return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie') };
}

const login = (password = PASSWORD, code?: string) => call('login', { email: EMAIL, password, code });
const runLater = async () => {
  for (const task of later.splice(0)) await task();
};
const failedCount = () => rowsOf('lockouts')[0]?.failedCount ?? 0;

async function requestLink() {
  await call('forgot', { email: EMAIL });
  await runLater();
  const { text } = JSON.parse(sendMail.mock.calls.at(-1)![1].body);
  return /#token=([a-f0-9]{64})/.exec(text)![1];
}

beforeEach(async () => {
  resetFakeDb();
  later.length = 0;
  vi.clearAllMocks();
  vi.stubEnv('DATABASE_URL', 'postgres://fake');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost:3000');
  vi.stubEnv('RESEND_API_KEY', 'test-key');
  vi.stubEnv('EMAIL_FROM', 'cms@test.local');
  sendMail.mockResolvedValue(new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', sendMail);
  twoFactor.isTwoFactorEnabled.mockResolvedValue(false);
  twoFactor.verifyTwoFactorCode.mockImplementation(async (_id: string, code: string) => code === '123456');

  const { hashAdminPassword } = await import('@/features/cms/adminAuth');
  await fakeDb.insert({ name: 'users' }).values({
    id: 'u1',
    email: EMAIL,
    displayName: 'User',
    role: 'admin',
    passwordHash: await hashAdminPassword(PASSWORD),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lastLoginAt: null
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('forgot password', () => {
  it('answers the same for an unknown account, before looking it up', async () => {
    const known = await call('forgot', { email: EMAIL });
    const unknown = await call('forgot', { email: 'nobody@test.local' });
    expect(unknown).toEqual(known);
    expect(known.status).toBe(200);
    expect(sendMail).not.toHaveBeenCalled();
    expect(rowsOf('resets')).toHaveLength(0);

    await runLater();
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(JSON.parse(sendMail.mock.calls[0][1].body).to).toEqual([EMAIL]);
  });

  it('stores only a hash, and puts the token after the # of the configured site address', async () => {
    const token = await requestLink();
    expect(rowsOf('resets')[0].tokenHash).toBe(hash(token));
    expect(JSON.stringify(rowsOf('resets'))).not.toContain(token);
    expect(JSON.parse(sendMail.mock.calls[0][1].body).text).toContain(
      `http://localhost:3000/admin/login/reset#token=${token}`
    );
  });

  it('replaces an older link with a newer one', async () => {
    const first = await requestLink();
    const second = await requestLink();
    expect(rowsOf('resets')).toHaveLength(1);
    expect((await call('reset', { token: first, password: NEW_PASSWORD })).status).toBe(400);
    expect((await call('reset', { token: second, password: NEW_PASSWORD })).status).toBe(200);
  });

  it('refuses a link after 30 minutes', async () => {
    const token = await requestLink();
    const expires = new Date(String(rowsOf('resets')[0].expiresAt)).getTime() - Date.now();
    expect(expires).toBeGreaterThan(29 * 60_000);
    expect(expires).toBeLessThanOrEqual(30 * 60_000);

    rowsOf('resets')[0].expiresAt = new Date(Date.now() - 1000).toISOString();
    expect((await call('reset', { token, password: NEW_PASSWORD })).status).toBe(400);
  });

  it('works once, ends every session and the lockout, and does not sign in', async () => {
    await login();
    for (let i = 0; i < 5; i += 1) await login('wrong-password');
    expect(rowsOf('sessions')).toHaveLength(1);
    expect((await login()).status).toBe(429);

    const token = await requestLink();
    const done = await call('reset', { token, password: `  ${NEW_PASSWORD}  ` });
    expect(done.status).toBe(200);
    expect(done.cookie).toBeNull();
    expect(rowsOf('sessions')).toHaveLength(0);
    expect(rowsOf('lockouts')).toHaveLength(0);
    expect(rowsOf('resets')).toHaveLength(0);
    expect(rowsOf('audit').map((row) => row.action)).toContain('admin.password.reset');
    expect((await call('reset', { token, password: NEW_PASSWORD })).status).toBe(400);
    expect((await login(NEW_PASSWORD)).status).toBe(200);
  });

  it('wants at least 12 characters and keeps the link for another try', async () => {
    const token = await requestLink();
    expect((await call('reset', { token, password: '  short-pass  ' })).status).toBe(400);
    expect((await call('reset', { token, password: NEW_PASSWORD })).status).toBe(200);
  });

  it('says so when email is not set up', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    const result = await call('forgot', { email: EMAIL });
    expect(result.status).toBe(503);
    expect(result.body.error).toContain('npm run admin:reset-password');
    expect(later).toHaveLength(0);
  });

  it('says so when the table is missing', async () => {
    missing.add('resets');
    for (const result of [
      await call('forgot', { email: EMAIL }),
      await call('reset', { token: 'x', password: NEW_PASSWORD })
    ]) {
      expect(result.status).toBe(503);
      expect(result.body.error).toContain('npm run db:migrate');
    }
  });

  it('needs the CSRF token', async () => {
    const { POST } = await import('@/app/api/admin/auth/forgot/route');
    const request = new Request('http://localhost:3000/api', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000' }
    });
    expect((await POST(request)).status).toBe(403);
  });
});

describe('login lockout', () => {
  it('locks after five wrong passwords', async () => {
    for (let i = 0; i < 4; i += 1) expect((await login('wrong-password')).status).toBe(401);
    expect((await login('wrong-password')).status).toBe(429);
    expect((await login()).status).toBe(429);
    expect(tables.sessions ?? []).toHaveLength(0);
  });

  it('starts again after the lockout has run out, and after a sign-in', async () => {
    for (let i = 0; i < 5; i += 1) await login('wrong-password');
    rowsOf('lockouts')[0].lockoutUntil = new Date(Date.now() - 1000).toISOString();
    expect((await login('wrong-password')).status).toBe(401);
    expect(failedCount()).toBe(1);
    expect((await login()).status).toBe(200);
    expect(failedCount()).toBe(0);
  });

  it('also adds up when the lockouts are kept in memory', async () => {
    missing.add('lockouts');
    const { clearLoginLockout } = await import('@/features/cms/adminAuth');
    for (let i = 0; i < 4; i += 1) expect((await login('wrong-password')).status).toBe(401);
    expect((await login('wrong-password')).status).toBe(429);
    await clearLoginLockout(EMAIL);
  });
});

describe('two-step login', () => {
  beforeEach(() => {
    twoFactor.isTwoFactorEnabled.mockResolvedValue(true);
  });

  it('asks for a code without signing in or touching the failure count', async () => {
    await login('wrong-password');
    const result = await login();
    expect(result).toEqual({ status: 401, body: { twoFactorRequired: true }, cookie: null });
    expect(rowsOf('sessions')).toHaveLength(0);
    expect(failedCount()).toBe(1);
  });

  it('counts wrong codes, so they cannot be guessed', async () => {
    for (let i = 0; i < 4; i += 1) {
      const result = await login(PASSWORD, '000000');
      expect(result.status).toBe(401);
      expect(result.body).toMatchObject({ twoFactorRequired: true });
      // A correct password alone in between resets nothing.
      await login();
    }
    expect(failedCount()).toBe(4);
    expect((await login(PASSWORD, '000000')).status).toBe(429);
    expect((await login(PASSWORD, '123456')).status).toBe(429);
    expect(rowsOf('sessions')).toHaveLength(0);
  });

  it('signs in with the right code', async () => {
    await login(PASSWORD, '000000');
    const result = await login(PASSWORD, '123456');
    expect(result.status).toBe(200);
    expect(result.cookie).toContain('cms_admin_session=');
    expect(rowsOf('sessions')).toHaveLength(1);
    expect(failedCount()).toBe(0);
  });

  it('never checks a code when the password is wrong', async () => {
    expect((await login('wrong-password', '123456')).body).toEqual({ error: 'Invalid email or password' });
    expect(twoFactor.verifyTwoFactorCode).not.toHaveBeenCalled();
  });

  it('does not let a failing code check through to the fallback account', async () => {
    vi.stubEnv('CMS_ADMIN_EMAIL', EMAIL);
    vi.stubEnv('CMS_ADMIN_PASSWORD', PASSWORD);
    twoFactor.verifyTwoFactorCode.mockRejectedValue(Object.assign(new Error('no column'), { code: '42703' }));
    await expect(login(PASSWORD, '123456')).rejects.toThrow('no column');
  });

  it('stays on after a password reset', async () => {
    const token = await requestLink();
    await call('reset', { token, password: NEW_PASSWORD });
    expect((await login(NEW_PASSWORD)).body).toEqual({ twoFactorRequired: true });
  });
});

describe('admin without a database', () => {
  it('says what is missing instead of rejecting the password', async () => {
    vi.stubEnv('DATABASE_URL', '');
    const message = 'The admin needs a database. Set DATABASE_URL and run npm run db:migrate.';
    for (const result of [
      await login(),
      await call('forgot', { email: EMAIL }),
      await call('reset', { token: 'x', password: NEW_PASSWORD })
    ]) {
      expect(result).toMatchObject({ status: 503, body: { error: message } });
    }
  });
});
