import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { Suspense } from 'react';
import { setRequestLocale } from 'next-intl/server';
import { hasLocale } from 'next-intl';

import { AnalyticsTracker } from '@/components/AnalyticsTracker';
import { GoogleTag } from '@/components/GoogleTag';
import { SeoJsonLd } from '@/components/SeoJsonLd';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { siteProfile } from '@/config/site-profile';
import { getPublishedPages, getSiteSettings } from '@/features/cms/publicApi';
import { organizationSchema, websiteSchema } from '@/features/cms/structuredData';
import { usesGoogleTag } from '@/features/cms/tracking';
import { localize } from '@/i18n/localizeContent';
import { routing } from '@/i18n/routing';

import '../site.css';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);

  const nonce = (await headers()).get('x-nonce') || undefined;
  const [original, pages] = await Promise.all([getSiteSettings(), getPublishedPages()]);
  const settings = localize(original, locale);

  const headerLinks = settings.navigation.headerLinks.filter((link) => link.enabled);
  const fallbackLinks = siteProfile.primaryPageOrder
    .map((id) => pages.find((page) => page.id === id))
    .filter((page) => page !== undefined)
    .map((page) => ({ id: page.id, href: `/${page.seo.slug}`, label: localize(page.navLabel, locale), enabled: true }));

  return (
    <div className="v-site">
      <Suspense fallback={null}>
        <AnalyticsTracker />
      </Suspense>
      <SeoJsonLd data={[organizationSchema(original), websiteSchema(original)]} nonce={nonce} />
      <SiteHeader
        siteName={settings.general.siteName}
        logo={settings.branding.headerLogo || settings.organizationLogo}
        links={headerLinks.length > 0 ? headerLinks : fallbackLinks}
        cta={{ label: settings.navigation.headerCtaLabel, href: settings.navigation.headerCtaHref }}
      />
      {children}
      <SiteFooter settings={settings} />
      {usesGoogleTag(original) ? <GoogleTag tracking={original.tracking} nonce={nonce} /> : null}
    </div>
  );
}
