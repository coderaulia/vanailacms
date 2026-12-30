import type { ReactNode } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, CheckCircle2, Database } from 'lucide-react';

import { siteProfile } from '@/config/site-profile';
import { ADMIN_NEEDS_DATABASE_MESSAGE } from '@/features/cms/adminTypes';

export const labelClass = 'block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2';

export const submitClass =
  'w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm transition-all shadow-sm hover:shadow disabled:opacity-60 disabled:cursor-not-allowed';

const footerLinkClass =
  'inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors';

export function Notice({ tone, children }: { tone: 'error' | 'success' | 'info'; children: ReactNode }) {
  const styles = {
    error: 'bg-red-50 border-red-200/90 text-red-700',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    info: 'bg-amber-50 border-amber-200 text-amber-900'
  }[tone];
  const Icon = { error: AlertCircle, success: CheckCircle2, info: Database }[tone];

  return (
    <div
      className={`flex items-start gap-3 p-3.5 rounded-xl border text-sm mb-6 animate-in fade-in ${styles}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <Icon size={18} className="shrink-0 mt-0.5" />
      <span className="flex-1 min-w-0 break-words">{children}</span>
    </div>
  );
}

export function DatabaseNotice() {
  return <Notice tone="info">{ADMIN_NEEDS_DATABASE_MESSAGE}</Notice>;
}

export function AuthCard({
  title,
  subtitle,
  back = 'site',
  children
}: {
  title: string;
  subtitle: string;
  back?: 'site' | 'login';
  children?: ReactNode;
}) {
  return (
    <main className="min-h-screen flex flex-col justify-center items-center px-4 py-12 bg-slate-50 relative overflow-hidden">
      {/* Subtle background glow */}
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[340px] bg-gradient-to-b from-blue-100/70 to-transparent blur-3xl pointer-events-none"
        aria-hidden="true"
      />

      <div className="w-full max-w-md relative z-10">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-8 sm:p-10 shadow-xl shadow-slate-900/5">
          {/* Brand header */}
          <div className="flex flex-col items-center text-center mb-8">
            <div className="inline-flex items-center gap-2.5 mb-4">
              <span className="w-10 h-10 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-lg shadow-md shadow-blue-500/25">
                {siteProfile.brand.mark}
              </span>
              <span className="text-xl font-bold tracking-tight text-slate-900">{siteProfile.brand.wordmark}</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
            <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
          </div>

          {children}

          <div className="text-center mt-8 pt-6 border-t border-slate-100">
            {back === 'login' ? (
              <Link href="/admin/login" className={footerLinkClass}>
                <ArrowLeft size={14} />
                <span>Back to sign in</span>
              </Link>
            ) : (
              // A plain link, so the admin's styles don't follow to the public site.
              // eslint-disable-next-line @next/next/no-html-link-for-pages
              <a href="/" className={footerLinkClass}>
                <ArrowLeft size={14} />
                <span>Back to website</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
