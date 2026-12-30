'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Lock } from 'lucide-react';

import { resetAdminPassword } from '@/features/cms/adminClientAuth';
import { RESET_PASSWORD_MIN_LENGTH } from '@/features/cms/adminTypes';

import { AuthCard, labelClass, Notice, submitClass } from '../AuthCard';

const fields = [
  { id: 'password', label: 'New password' },
  { id: 'confirm', label: 'Type it again' }
] as const;

export default function ResetForm() {
  // null until the address has been read.
  const [token, setToken] = useState<string | null>(null);
  const [values, setValues] = useState({ password: '', confirm: '' });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => {
    const readToken = () => {
      const found = new URLSearchParams(window.location.hash.slice(1)).get('token') || '';
      setToken((current) => found || current || '');
      // Take the token out of the address bar and the browser history.
      if (found) window.history.replaceState(window.history.state, '', window.location.pathname);
    };
    readToken();
    window.addEventListener('hashchange', readToken);
    return () => window.removeEventListener('hashchange', readToken);
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (values.password.trim().length < RESET_PASSWORD_MIN_LENGTH) {
      setError(`Use at least ${RESET_PASSWORD_MIN_LENGTH} characters.`);
      return;
    }
    if (values.password.trim() !== values.confirm.trim()) {
      setError('The two passwords are not the same.');
      return;
    }

    setPending(true);
    const result = await resetAdminPassword(token || '', values.password);
    setPending(false);
    if (result.ok) setDone(result.message);
    else setError(result.message);
  };

  const askAgain = (
    <p className="text-center text-sm mt-5">
      <Link href="/admin/login/forgot" className="font-medium text-blue-600 hover:text-blue-800">
        Ask for a new link
      </Link>
    </p>
  );

  return (
    <AuthCard title="New password" subtitle={`At least ${RESET_PASSWORD_MIN_LENGTH} characters`} back="login">
      {done ? <Notice tone="success">{done}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {token === '' && !done ? (
        <>
          <Notice tone="error">This link is not complete. Open the link in your email again.</Notice>
          {askAgain}
        </>
      ) : null}

      {token && !done ? (
        <>
          <form onSubmit={handleSubmit} className="space-y-5">
            {fields.map(({ id, label }) => (
              <div key={id}>
                <label htmlFor={id} className={labelClass}>
                  {label}
                </label>
                <div className="relative">
                  <Lock
                    size={18}
                    className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id={id}
                    type="password"
                    value={values[id]}
                    onChange={(event) => setValues((current) => ({ ...current, [id]: event.target.value }))}
                    autoComplete="new-password"
                    required
                    autoFocus={id === 'password'}
                    style={{ paddingLeft: '40px' }}
                  />
                </div>
              </div>
            ))}

            <button type="submit" disabled={pending} className={submitClass} style={{ minHeight: '42px' }}>
              {pending ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save new password</span>
              )}
            </button>
          </form>
          {error ? askAgain : null}
        </>
      ) : null}

      {done ? (
        <Link href="/admin/login" className={submitClass} style={{ minHeight: '42px' }}>
          Go to sign in
        </Link>
      ) : null}
    </AuthCard>
  );
}
