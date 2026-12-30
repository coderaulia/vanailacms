import { csrfFetch } from '@/lib/clientCsrf';

import type {
  AdminAuthResponse,
  AdminErrorResponse,
  AdminLoginPayload,
  AdminSessionUser
} from './adminTypes';

const SESSION_KEY = 'cms_admin_session';

let cachedSessionUser: AdminSessionUser | null | undefined;
let sessionRequest: Promise<AdminSessionUser | null> | null = null;

function readStorage(): AdminSessionUser | null | undefined {
  if (typeof sessionStorage === 'undefined') return undefined;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as AdminSessionUser) : undefined;
  } catch {
    return undefined;
  }
}

function writeStorage(user: AdminSessionUser | null): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (user) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {}
}

export function getCachedAdminSession() {
  if (cachedSessionUser === undefined) {
    const stored = readStorage();
    if (stored !== undefined) {
      cachedSessionUser = stored;
    }
  }
  return cachedSessionUser;
}

export function primeAdminSession(user: AdminSessionUser | null) {
  cachedSessionUser = user;
  writeStorage(user);
}

export async function getAdminSession(force = false): Promise<AdminSessionUser | null> {
  if (!force && cachedSessionUser !== undefined) {
    return cachedSessionUser;
  }

  if (!force && sessionRequest) {
    return sessionRequest;
  }

  sessionRequest = csrfFetch('/api/admin/auth', {
    method: 'GET',
    cache: 'no-store'
  })
    .then(async (response) => {
      if (!response.ok) {
        cachedSessionUser = null;
        writeStorage(null);
        return null;
      }

      const payload = (await response.json()) as AdminAuthResponse;
      cachedSessionUser = payload.user;
      writeStorage(payload.user);
      return payload.user;
    })
    .catch(() => {
      cachedSessionUser = null;
      writeStorage(null);
      return null;
    })
    .finally(() => {
      sessionRequest = null;
    });

  return sessionRequest;
}

export async function loginAdmin(input: AdminLoginPayload): Promise<{
  user: AdminSessionUser | null;
  error: string | null;
  twoFactorRequired: boolean;
  status: number;
}> {
  const response = await csrfFetch('/api/admin/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | (Partial<AdminErrorResponse> & { twoFactorRequired?: boolean })
      | null;
    cachedSessionUser = null;
    writeStorage(null);
    const twoFactorRequired = payload?.twoFactorRequired === true;
    return {
      user: null,
      error: payload?.error || (twoFactorRequired ? null : 'Unable to sign in.'),
      twoFactorRequired,
      status: response.status
    };
  }

  const payload = (await response.json()) as AdminAuthResponse;
  cachedSessionUser = payload.user;
  writeStorage(payload.user);
  return { user: payload.user, error: null, twoFactorRequired: false, status: response.status };
}

async function postPasswordForm(url: string, body: Record<string, string>) {
  try {
    const response = await csrfFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const payload = (await response.json().catch(() => null)) as { error?: string; message?: string } | null;
    return response.ok
      ? { ok: true, message: payload?.message || '' }
      : { ok: false, message: payload?.error || 'Something went wrong. Please try again.' };
  } catch {
    return { ok: false, message: 'Could not reach the server. Please try again.' };
  }
}

export function requestPasswordReset(email: string) {
  return postPasswordForm('/api/admin/auth/forgot', { email });
}

export async function resetAdminPassword(token: string, password: string) {
  const result = await postPasswordForm('/api/admin/auth/reset', { token, password });
  // The reset ended every session, so forget the one remembered in this tab.
  if (result.ok) primeAdminSession(null);
  return result;
}

export async function logoutAdmin() {
  await csrfFetch('/api/admin/auth', {
    method: 'DELETE'
  });
  cachedSessionUser = null;
  writeStorage(null);
}

export async function logoutAllAdminSessions() {
  await csrfFetch('/api/admin/auth/logout-all', {
    method: 'POST'
  });
  cachedSessionUser = null;
  writeStorage(null);
}
