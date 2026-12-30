'use client';

import type { FormEvent } from 'react';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, KeyRound, Loader2, Lock, Mail } from 'lucide-react';

import { getAdminSession, loginAdmin } from '@/features/cms/adminClientAuth';

import { AuthCard, labelClass, Notice, submitClass } from './AuthCard';

const sanitizeNext = (value: string | null) => {
  const fallback = '/admin';
  if (!value) return fallback;
  if (!value.startsWith('/')) return fallback;
  if (value.startsWith('//')) return fallback;
  if (!value.startsWith('/admin')) return fallback;
  return value;
};

function AdminLoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState<'password' | 'code'>('password');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const nextHref = useMemo(() => sanitizeNext(params.get('next')), [params]);

  useEffect(() => {
    getAdminSession().then((user) => {
      if (user) {
        router.replace(nextHref);
        router.refresh();
      }
    });
  }, [nextHref, router]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError('');

    const result = await loginAdmin(step === 'code' ? { email, password, code } : { email, password });
    setPending(false);

    if (!result.user) {
      if (result.twoFactorRequired) {
        setStep('code');
        setCode('');
      } else if (result.status === 401) {
        setStep('password');
      }
      setError(result.error || '');
      return;
    }

    router.replace(nextHref);
    router.refresh();
  };

  const backToPassword = () => {
    setStep('password');
    setCode('');
    setError('');
  };

  return (
    <AuthCard
      title={step === 'code' ? 'Enter your code' : 'Admin Sign In'}
      subtitle={
        step === 'code'
          ? 'Use the code from your authenticator app, or a recovery code'
          : 'Enter your credentials to access the management portal'
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}

      <form onSubmit={handleSubmit} className="space-y-5">
        {step === 'code' ? (
          <div key="code">
            <label htmlFor="code" className={labelClass}>
              Code
            </label>
            <div className="relative">
              <KeyRound
                size={18}
                className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="code"
                type="text"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                autoComplete="one-time-code"
                autoCapitalize="none"
                spellCheck={false}
                required
                autoFocus
                style={{ paddingLeft: '40px' }}
              />
            </div>
          </div>
        ) : (
          <div key="password" className="space-y-5">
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

            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="password" className={labelClass}>
                  Password
                </label>
                <Link href="/admin/login/forgot" className="text-xs font-medium text-blue-600 hover:text-blue-800 mb-2">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock
                  size={18}
                  className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  required
                  style={{ paddingLeft: '40px', paddingRight: '42px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{ background: 'transparent', minHeight: 'auto', border: 0 }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>
        )}

        <button type="submit" disabled={pending} className={submitClass} style={{ minHeight: '42px' }}>
          {pending ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              <span>Signing in...</span>
            </>
          ) : (
            <span>{step === 'code' ? 'Verify and sign in' : 'Sign in to Dashboard'}</span>
          )}
        </button>

        {step === 'code' ? (
          <button
            type="button"
            onClick={backToPassword}
            className="w-full text-center text-sm font-medium text-slate-500 hover:text-slate-800"
            style={{ background: 'transparent', border: 0 }}
          >
            Use a different account
          </button>
        ) : null}
      </form>
    </AuthCard>
  );
}

export default function LoginForm() {
  return (
    <Suspense fallback={<AuthCard title="Admin Sign In" subtitle="Preparing secure sign-in form..." />}>
      <AdminLoginContent />
    </Suspense>
  );
}
