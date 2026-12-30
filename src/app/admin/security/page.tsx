'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { Copy, Download, ShieldCheck } from 'lucide-react';

import { AdminShell } from '@/components/AdminShell';
import { AdminLoading } from '@/components/admin/AdminLoading';
import type { AdminSessionUser } from '@/features/cms/adminTypes';
import { csrfFetch } from '@/lib/clientCsrf';

type Status = { enabled: boolean; recoveryCodesLeft: number };
type Setup = { secret: string; qrSvg: string };
type Action = 'disable' | 'recovery-codes';

async function post<T>(path: string, body?: unknown): Promise<T> {
  const response = await csrfFetch(`/api/admin/two-factor/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {})
  });
  const payload = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !payload) throw new Error(payload?.error || 'Something went wrong. Try again.');
  return payload;
}

function CodeForm({
  label,
  password,
  submit,
  busy,
  danger,
  onSubmit
}: {
  label: string;
  password?: boolean;
  submit: string;
  busy: boolean;
  danger?: boolean;
  onSubmit: (code: string) => Promise<boolean>;
}) {
  const [code, setCode] = useState('');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (await onSubmit(code)) setCode('');
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
      <label className="text-xs font-semibold text-slate-700 w-64 max-w-full">
        {label}
        <input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          type={password ? 'password' : 'text'}
          autoComplete={password ? 'current-password' : 'one-time-code'}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={password ? undefined : 24}
          required
          className={`mt-1 ${password ? '' : 'font-mono'}`}
        />
      </label>
      <button type="submit" disabled={busy} className={`cms-btn ${danger ? 'cms-btn-secondary' : 'cms-btn-primary'}`}>
        {busy ? 'Checking...' : submit}
      </button>
    </form>
  );
}

function RecoveryCodes({ codes, email, onDone }: { codes: string[]; email: string; onDone: () => void }) {
  const [copied, setCopied] = useState('');
  const text = codes.join('\n');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('Copied.');
    } catch {
      setCopied('Copy did not work. Select the codes and copy them, or download them.');
    }
  };

  const download = () => {
    const url = URL.createObjectURL(
      new Blob([`Recovery codes for ${email}\nEach code works once.\n\n${text}\n`], { type: 'text/plain' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'recovery-codes.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="admin-card">
      <h2>Your recovery codes</h2>
      <p className="p-3 mb-3 rounded-lg border border-amber-200 bg-amber-50 text-sm text-amber-900" role="alert">
        Save these now. They are shown only this once. If you lose your phone, each code signs you in one time.
      </p>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-md m-0 p-0 list-none font-mono text-sm">
        {codes.map((code) => (
          <li key={code} className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-900">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 mt-4">
        <button type="button" className="cms-btn cms-btn-secondary inline-flex items-center gap-1.5" onClick={copy}>
          <Copy className="w-3.5 h-3.5" />
          Copy
        </button>
        <button type="button" className="cms-btn cms-btn-secondary inline-flex items-center gap-1.5" onClick={download}>
          <Download className="w-3.5 h-3.5" />
          Download
        </button>
        <button type="button" className="cms-btn cms-btn-primary" onClick={onDone}>
          I saved them
        </button>
      </div>
      {copied ? <p className="admin-subtle text-xs mt-2">{copied}</p> : null}
    </section>
  );
}

function SecurityManager({ user }: { user: AdminSessionUser }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    const response = await csrfFetch('/api/admin/two-factor');
    const payload = (await response.json().catch(() => null)) as (Status & { error?: string }) | null;
    if (response.ok && payload) setStatus(payload);
    else setError(payload?.error || 'Failed to load two-step login.');
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const run = async (name: string, task: () => Promise<void>) => {
    setBusy(name);
    setError('');
    setNotice('');
    try {
      await task();
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Something went wrong. Try again.');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const start = (password: string) =>
    run('setup', async () => {
      setSetup(await post<Setup>('setup', { password }));
    });

  const confirmSetup = (code: string) =>
    run('confirm', async () => {
      const result = await post<{ recoveryCodes: string[]; otherSessionsEnded: boolean }>('confirm', { code });
      setSetup(null);
      setRecoveryCodes(result.recoveryCodes);
      setNotice(
        result.otherSessionsEnded
          ? 'Two-step login is on. Your other devices were signed out.'
          : 'Two-step login is on. Your other devices could not be signed out.'
      );
      await load();
    });

  const change = (action: Action) => (code: string) =>
    run(action, async () => {
      if (action === 'disable') {
        await post('disable', { code });
        setRecoveryCodes(null);
        setNotice('Two-step login is off.');
      } else {
        const result = await post<{ recoveryCodes: string[] }>('recovery-codes', { code });
        setRecoveryCodes(result.recoveryCodes);
        setNotice('New recovery codes made. The old ones no longer work.');
      }
      await load();
    });

  if (loading) return <AdminLoading label="Loading login security..." />;

  return (
    <div className="admin-form-wrap">
      <section className="admin-card">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-blue-600" />
          <h2 className="m-0">Two-step login</h2>
          {status ? (
            <span className={`admin-chip ${status.enabled ? 'admin-chip-success' : 'admin-chip-muted'}`}>
              {status.enabled ? 'On' : 'Off'}
            </span>
          ) : null}
        </div>
        <p className="admin-subtle text-sm mt-2">
          Signing in asks for your password and a 6-digit code from an app on your phone.
        </p>
        {status?.enabled ? (
          <p className="admin-subtle text-sm">Recovery codes left: {status.recoveryCodesLeft}</p>
        ) : null}
        {status && !status.enabled && !setup ? (
          <CodeForm
            label="Your password"
            password
            submit="Set up two-step login"
            busy={busy === 'setup'}
            onSubmit={start}
          />
        ) : null}
        {notice ? (
          <p className="text-sm text-emerald-800 mt-3 p-2 bg-emerald-50 rounded-lg border border-emerald-200" role="status">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p className="text-sm text-rose-700 mt-3 p-2 bg-rose-50 rounded-lg border border-rose-200" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      {recoveryCodes ? (
        <RecoveryCodes codes={recoveryCodes} email={user.email} onDone={() => setRecoveryCodes(null)} />
      ) : null}

      {setup && !status?.enabled ? (
        <section className="admin-card">
          <h2>Set up</h2>
          <ol className="list-decimal pl-5 space-y-4 text-sm text-slate-700">
            <li>Install an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator.</li>
            <li>
              In the app, add an account and scan this picture.
              <img
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(setup.qrSvg)}`}
                alt="QR code for your authenticator app"
                width={220}
                height={220}
                style={{ width: 220, height: 220 }}
                className="block my-2 rounded-lg border border-slate-200"
              />
              Cannot scan? Type this key into the app:
              <code className="block mt-1 font-mono text-sm break-words text-slate-900" data-testid="setup-key">
                {setup.secret.match(/.{1,4}/g)?.join(' ')}
              </code>
            </li>
            <li>
              Enter the 6-digit code the app shows.
              <div className="mt-2">
                <CodeForm label="Code from the app" submit="Turn on" busy={busy === 'confirm'} onSubmit={confirmSetup} />
              </div>
            </li>
          </ol>
        </section>
      ) : null}

      {status?.enabled ? (
        <>
          <section className="admin-card">
            <h2>New recovery codes</h2>
            <p className="admin-subtle text-sm mb-3">This replaces all your old recovery codes.</p>
            <CodeForm
              label="Code from the app, or a recovery code"
              submit="Make new codes"
              busy={busy === 'recovery-codes'}
              onSubmit={change('recovery-codes')}
            />
          </section>
          <section className="admin-card">
            <h2>Turn off</h2>
            <p className="admin-subtle text-sm mb-3">Signing in will then ask only for your password.</p>
            <CodeForm
              label="Code from the app, or a recovery code"
              submit="Turn off two-step login"
              danger
              busy={busy === 'disable'}
              onSubmit={change('disable')}
            />
          </section>
        </>
      ) : null}
    </div>
  );
}

export default function AdminSecurityPage() {
  return (
    <AdminShell title="Login Security" description="Protect your account with two-step login.">
      {(user) => <SecurityManager user={user} />}
    </AdminShell>
  );
}
