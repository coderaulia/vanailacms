import type { Metadata } from 'next';
import { DM_Sans } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale } from 'next-intl/server';
import { headers } from 'next/headers';

import { ChunkRecoveryScript } from '@/components/ChunkRecoveryScript';
import { siteProfile } from '@/config/site-profile';
import { getSiteSettings } from '@/features/cms/publicApi';

const fallbackMetadataBase = 'http://localhost:3000';

function resolveMetadataBase() {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL || fallbackMetadataBase);
  } catch {
    return new URL(fallbackMetadataBase);
  }
}

const fontBody = DM_Sans({
  subsets: ['latin'],
  variable: '--font-body',
  style: ['normal', 'italic'],
  display: 'swap'
});

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const icon = settings.branding.siteIcon || '/icon.svg';
  const siteName = settings.general.siteName || siteProfile.brand.wordmark;

  return {
    metadataBase: resolveMetadataBase(),
    title: { default: siteName, template: '%s' },
    description: settings.seo.defaultMetaDescription || settings.general.siteTagline || undefined,
    verification: {
      google: settings.tracking.googleSiteVerification || undefined,
      other: settings.tracking.bingSiteVerification ? { 'msvalidate.01': settings.tracking.bingSiteVerification } : undefined
    },
    icons: { icon, shortcut: icon, apple: icon },
    alternates: {
      types: {
        'application/rss+xml': [{ url: '/feed.xml', title: `${siteName} — Blog` }]
      }
    }
  };
}

// Next requires the root layout to render <html>/<body>. The active locale (from next-intl) drives <html lang>;
// the admin resolves to the default locale. Styles are loaded one level down: site.css for public pages in
// app/[locale]/layout.tsx, globals.css and admin.css for the admin in app/admin/layout.tsx.
export default async function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get('x-nonce') || undefined;
  const locale = await getLocale();

  return (
    <html lang={locale} className={fontBody.variable}>
      <body>
        <ChunkRecoveryScript nonce={nonce} />
        <NextIntlClientProvider locale={locale}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
