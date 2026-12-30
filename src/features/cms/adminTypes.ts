import type { AdminPermission, AdminRole } from './types';

export type AdminSessionUser = {
  id: string;
  email: string;
  displayName: string;
  role: AdminRole;
  permissions: AdminPermission[];
};

export type AdminTeamMember = AdminSessionUser & {
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
};

export type AdminAuthResponse = {
  ok: true;
  user: AdminSessionUser;
};

export type AdminErrorResponse = {
  error: string;
};

export type AdminLoginPayload = {
  email: string;
  password: string;
  /** Two-step login: a code from the authenticator app, or a recovery code. */
  code?: string;
};

export const ADMIN_NEEDS_DATABASE_MESSAGE =
  'The admin needs a database. Set DATABASE_URL and run npm run db:migrate.';

export const RESET_PASSWORD_MIN_LENGTH = 12;
