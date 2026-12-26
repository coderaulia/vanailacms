import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';

import { Action } from '@/components/site/Action';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFoundPage() {
  const t = useTranslations('notFound');
  return (
    <main>
      <section className="v-hero v-hero--page">
        <p className="v-pill">404</p>
        <h1 className="v-h1">{t('title')}</h1>
        <p className="v-lead">{t('text')}</p>
        <div className="v-btns">
          <Action href="/" className="v-btn">{t('home')}</Action>
          <Action href="/contact" className="v-btn v-btn--secondary">{t('contact')}</Action>
        </div>
      </section>
    </main>
  );
}
