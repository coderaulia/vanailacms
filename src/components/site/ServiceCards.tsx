import { useTranslations } from 'next-intl';

import type { LandingPage } from '@/features/cms/types';

import { Action } from './Action';

/** The service pages of the CMS, on /services. */
export function ServiceCards({ pages }: { pages: LandingPage[] }) {
  const t = useTranslations('common');
  if (pages.length === 0) return null;
  return (
    <section className="v-sec">
      <ul className="v-grid">
        {pages.map((page) => (
          <li key={page.id} className="v-card v-card--text">
            <h2 className="v-h3">{page.title}</h2>
            <p>{page.sections[0]?.body || page.seo.metaDescription}</p>
            <Action href={`/${page.seo.slug}`} track={`Service card: ${page.title}`} className="v-link">
              {t('readMore')}
            </Action>
          </li>
        ))}
      </ul>
    </section>
  );
}
