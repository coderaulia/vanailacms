import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ getAdminSession: vi.fn(async () => null), loginAdmin: vi.fn() }));

vi.mock('@/features/cms/adminClientAuth', () => auth);
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams()
}));

import AdminLoginPage from '@/app/admin/login/page';

afterEach(() => vi.unstubAllEnvs());

describe('admin login page', () => {
  it('shows what is missing in place of the form when there is no database', async () => {
    vi.stubEnv('DATABASE_URL', '');
    render(await AdminLoginPage());
    expect(screen.getByText(/The admin needs a database/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
  });

  it('asks for a code, keeps the password, and can go back', async () => {
    vi.stubEnv('DATABASE_URL', 'postgres://fake');
    auth.loginAdmin.mockResolvedValue({ user: null, error: null, twoFactorRequired: true, status: 401 });
    const user = userEvent.setup();
    render(await AdminLoginPage());

    await user.type(screen.getByLabelText('Email Address'), 'user@test.local');
    await user.type(screen.getByLabelText('Password'), 'a-password');
    await user.click(screen.getByRole('button', { name: 'Sign in to Dashboard' }));

    const code = await screen.findByLabelText('Code');
    expect(code).toHaveAttribute('autocomplete', 'one-time-code');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.type(code, 'abcd-1234');
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }));
    expect(auth.loginAdmin).toHaveBeenLastCalledWith({
      email: 'user@test.local',
      password: 'a-password',
      code: 'abcd-1234'
    });

    await user.click(screen.getByRole('button', { name: 'Use a different account' }));
    expect(screen.getByLabelText('Email Address')).toHaveValue('user@test.local');
  });
});
