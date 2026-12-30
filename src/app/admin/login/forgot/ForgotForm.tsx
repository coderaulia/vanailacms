'use client';

import type { FormEvent } from 'react';
import { useState } from 'react';
import { Loader2, Mail } from 'lucide-react';

import { requestPasswordReset } from '@/features/cms/adminClientAuth';

import { AuthCard, labelClass, Notice, submitClass } from '../AuthCard';

export default function ForgotForm() {
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    setResult(null);
    setResult(await requestPasswordReset(email));
    setPending(false);
  };

  return (
    <AuthCard title="Forgot password" subtitle="We will email you a link to set a new one" back="login">
      {result ? <Notice tone={result.ok ? 'success' : 'error'}>{result.message}</Notice> : null}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="email" className={labelClass}>
            Email Address
          </label>
          <div className="relative">
            <Mail
              size={18}
              className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              placeholder="admin@example.com"
              required
              autoFocus
              style={{ paddingLeft: '40px' }}
            />
          </div>
        </div>

        <button type="submit" disabled={pending} className={submitClass} style={{ minHeight: '42px' }}>
          {pending ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              <span>Sending...</span>
            </>
          ) : (
            <span>Send reset link</span>
          )}
        </button>
      </form>
    </AuthCard>
  );
}
