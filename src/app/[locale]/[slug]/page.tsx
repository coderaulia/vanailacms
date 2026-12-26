import { draftMode } from 'next/headers';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { CookieChoiceButton } from '@/components/GoogleTag';
import { PreviewModeBanner } from '@/components/PreviewModeBanner';
import { SeoJsonLd } from '@/components/SeoJsonLd';
import { ContactPanel } from '@/components/site/ContactPanel';
import { ProjectGrid } from '@/components/site/listing';
import { PageHero, PageSections } from '@/components/site/PageSections';
import { ServiceCards } from '@/components/site/ServiceCards';
import { customPageRegistry } from '@/config/custom-pages';
import { isReservedPublicSlug } from '@/config/site-profile';
import { getRedirectByFromPath } from '@/features/cms/contentStore';
import {
  getPreviewPageBySlug,
  getPreviewPages,
  getPreviewPortfolioProjects,
  getPublishedPageBySlug,
  getPublishedPages,
  getPublishedPortfolioProjects,
  getSiteSettings
} from '@/features/cms/publicApi';
import { buildMetadata, withLanguages } from '@/features/cms/seo';
import { isServiceDetailPageId, serviceDetailPageIds } from '@/features/cms/servicePages';
import { breadcrumbSchema, serviceSchema } from '@/features/cms/structuredData';
import { usesGoogleTag } from '@/features/cms/tracking';
import type { ServiceDetailPageId } from '@/features/cms/types';
import { hasIndonesianPage, localize } from '@/i18n/localizeContent';

type DynamicPageProps = {
  params: Promise<{ locale: string; slug: string }>;
};

export async function generateStaticParams() {
  const pages = await getPublishedPages();
  return pages
    .filter((page) => page.seo.slug.trim().length > 0 && !isReservedPublicSlug(page.seo.slug))
    .map((page) => ({ slug: page.seo.slug }));
}

export async function generateMetadata({ params }: DynamicPageProps) {
  const { locale, slug } = await params;
  if (isReservedPublicSlug(slug)) return {};
  const isPreview = (await draftMode()).isEnabled;
  const [settings, page] = await Promise.all([
    getSiteSettings(),
    isPreview ? getPreviewPageBySlug(slug) : getPublishedPageBySlug(slug)
  ]);
  if (!page) return { title: 'Page not found' };
  const seo = localize(page.seo, locale);
  const metadata = buildMetadata(settings, seo, localize(page.title, locale), '');
  return hasIndonesianPage(page) ? withLanguages(metadata, settings, seo, locale) : metadata;
}

/** The projects that name this service under "Related Services" in the admin. */
async function RelatedProjects({ id, locale, isPreview }: { id: ServiceDetailPageId; locale: string; isPreview: boolean }) {
  const [t, all] = await Promise.all([
    getTranslations({ locale, namespace: 'portfolio' }),
    isPreview ? getPreviewPortfolioProjects() : getPublishedPortfolioProjects()
  ]);
  const projects = all.filter((project) => project.relatedServicePageIds.includes(id)).slice(0, 3);
  if (projects.length === 0) return null;
  return (
    <section className="v-sec" data-theme="tint">
      <h2 className="v-h2">{t('relatedToService')}</h2>
      <ProjectGrid projects={localize(projects, locale)} />
    </section>
  );
}

/** Every page of the CMS except the home page: the first section is the top of the page, the others follow in order. */
export default async function DynamicLandingPage({ params }: DynamicPageProps) {
  const { locale, slug } = await params;
  if (isReservedPublicSlug(slug)) notFound();
  const isPreview = (await draftMode()).isEnabled;
  const [source, settings] = await Promise.all([
    isPreview ? getPreviewPageBySlug(slug) : getPublishedPageBySlug(slug),
    getSiteSettings()
  ]);
  if (!source || source.id === 'home') {
    const r = await getRedirectByFromPath(`/${slug}`);
    if (r) {
      if (r.type === '301' || r.type === '308') permanentRedirect(r.toPath);
      redirect(r.toPath);
    }
    notFound();
  }

  const banner = isPreview ? <PreviewModeBanner path={`/${slug}`} /> : null;

  const customEntry = customPageRegistry.find((entry) => entry.id === (source.id as string));
  if (customEntry) {
    const View = await customEntry.loadView();
    return (
      <>
        {banner}
        <View />
      </>
    );
  }

  const page = localize(source, locale);
  const [hero, ...sections] = page.sections;
  const isLegal = page.id === 'privacy-policy' || page.id === 'terms';
  const isService = isServiceDetailPageId(page.id);
  const t = await getTranslations({ locale, namespace: 'common' });
  const allPages = page.id === 'services' || isService ? await (isPreview ? getPreviewPages() : getPublishedPages()) : [];
  const servicesPage = allPages.find((item) => item.id === 'services');
  const path = `/${page.seo.slug}`;

  return (
    <>
      {banner}
      {isService ? (
        <SeoJsonLd
          data={[
            serviceSchema(settings, locale, page.title, page.seo.metaDescription, path),
            breadcrumbSchema(settings, locale, [
              { name: t('home'), path: '/' },
              ...(servicesPage ? [{ name: localize(servicesPage.title, locale), path: `/${servicesPage.seo.slug}` }] : []),
              { name: page.title, path }
            ])
          ]}
        />
      ) : null}
      <main className={isLegal ? 'v-legal' : undefined}>
        <PageHero
          title={hero?.heading || page.title}
          section={hero}
          back={isService && servicesPage ? { href: `/${servicesPage.seo.slug}`, label: localize(servicesPage.title, locale) } : undefined}
        />
        {page.id === 'services' ? (
          <ServiceCards
            pages={serviceDetailPageIds
              .map((id) => allPages.find((item) => item.id === id))
              .filter((item) => item !== undefined)
              .map((item) => localize(item, locale))}
          />
        ) : null}
        {page.id === 'contact' ? <ContactPanel contact={localize(settings.contact, locale)} /> : null}
        <PageSections sections={sections} />
        {page.id === 'privacy-policy' && usesGoogleTag(settings) ? <GoogleNotice locale={locale} /> : null}
        {isService && isServiceDetailPageId(page.id) ? <RelatedProjects id={page.id} locale={locale} isPreview={isPreview} /> : null}
      </main>
    </>
  );
}

async function GoogleNotice({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'cookies' });
  return (
    <section className="v-sec v-text">
      <h2 className="v-h2">{t('policyTitle')}</h2>
      <p>{t('policyText')}</p>
      <CookieChoiceButton />
    </section>
  );
}
