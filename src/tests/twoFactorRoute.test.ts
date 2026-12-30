// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const lib = vi.hoisted(() => ({
  verifyTwoFactorCode: vi.fn(),
  removeTwoFactor: vi.fn(),
  replaceRecoveryCodes: vi.fn(),
  startTwoFactorSetup: vi.fn(),
  confirmTwoFactorSetup: vi.fn(),
  getTwoFactorStatus: vi.fn(),
  isMissingTableError: (error: unknown) => (error as { code?: string })?.code === '42P01'
}));
const auth = vi.hoisted(() => ({ userId: 'u1', logAdminAuditEvent: vi.fn(), isOwnPassword: vi.fn() }));

vi.mock('@/features/cms/twoFactor', () => lib);
vi.mock('@/features/cms/adminAuth', () => ({
  logAdminAuditEvent: auth.logAdminAuditEvent,
  isOwnPassword: auth.isOwnPassword,
  assertAdminRequest: async () => ({ user: { id: auth.userId, email: 'editor@example.com', role: 'editor' } })
}));
vi.mock('@/services/requestSecurity', () => ({
  assertRateLimit: async () => null,
  readCookieValue: () => '',
  readJsonWithLimit: async (request: Request) => ({ ok: true, value: await request.json() })
}));

const request = (body: unknown = {}) =>
  new Request('http://localhost/api', { method: 'POST', body: JSON.stringify(body) });

beforeEach(() => {
  vi.clearAllMocks();
  auth.userId = 'u1';
  vi.stubEnv('DATABASE_URL', 'postgresql://example.invalid/postgres');
});

afterEach(() => vi.unstubAllEnvs());

describe('two-step login API', () => {
  it('does not turn it off, or make new codes, with a wrong code', async () => {
    lib.verifyTwoFactorCode.mockResolvedValue(false);
    const disable = await import('@/app/api/admin/two-factor/disable/route');
    const recovery = await import('@/app/api/admin/two-factor/recovery-codes/route');

    for (const route of [disable, recovery]) {
      const response = await route.POST(request({ code: '000000' }));
      expect(response.status).toBe(400);
      expect(response.headers.get('cache-control')).toBe('no-store');
    }
    expect(lib.removeTwoFactor).not.toHaveBeenCalled();
    expect(lib.replaceRecoveryCodes).not.toHaveBeenCalled();
    expect(auth.logAdminAuditEvent).not.toHaveBeenCalled();
  });

  it('turns it off with a good code, without putting the code in the audit log', async () => {
    lib.verifyTwoFactorCode.mockResolvedValue(true);
    const disable = await import('@/app/api/admin/two-factor/disable/route');
    expect((await disable.POST(request({ code: '123456' }))).status).toBe(200);
    expect(lib.removeTwoFactor).toHaveBeenCalledWith('u1');
    expect(JSON.stringify(auth.logAdminAuditEvent.mock.calls[0][1])).not.toContain('123456');
  });

  it('refuses to start setup while it is on', async () => {
    auth.isOwnPassword.mockResolvedValue(true);
    lib.startTwoFactorSetup.mockResolvedValue(null);
    const setup = await import('@/app/api/admin/two-factor/setup/route');
    expect((await setup.POST(request({ password: 'right' }))).status).toBe(409);
  });

  it('needs the right password to start setup', async () => {
    auth.isOwnPassword.mockResolvedValue(false);
    const setup = await import('@/app/api/admin/two-factor/setup/route');
    expect((await setup.POST(request())).status).toBe(400);
    expect((await setup.POST(request({ password: 'wrong' }))).status).toBe(400);
    expect(lib.startTwoFactorSetup).not.toHaveBeenCalled();
  });

  it('explains accounts without a record, and a missing table', async () => {
    const status = await import('@/app/api/admin/two-factor/route');
    lib.getTwoFactorStatus.mockRejectedValue(Object.assign(new Error('x'), { code: '42P01' }));
    const missing = await status.GET(request());
    expect(missing.status).toBe(503);
    expect((await missing.json()).error).toContain('db:migrate');

    auth.userId = 'env-admin-fallback';
    expect((await status.GET(request())).status).toBe(409);
  });
});
