import { draftMode } from 'next/headers';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { PreviewModeBanner } from '@/components/PreviewModeBanner';
import { SeoJsonLd } from '@/components/SeoJsonLd';
import { ProjectView } from '@/components/site/ProjectView';
import { getRedirectByFromPath } from '@/features/cms/contentStore';
import {
  getPreviewPages,
  getPreviewPortfolioProjectBySlug,
  getPreviewPortfolioProjects,
  getPublishedPages,
  getPublishedPortfolioProjectBySlug,
  getPublishedPortfolioProjects,
  getSiteSettings
} from '@/features/cms/publicApi';
import { relatedByTags } from '@/features/cms/related';
import { buildCanonical, buildMetadata, withLanguages } from '@/features/cms/seo';
import { breadcrumbSchema, projectSchema } from '@/features/cms/structuredData';
import { hasIndonesianProject, localize } from '@/i18n/localizeContent';

type PortfolioDetailPageProps = {
  params: Promise<{ locale: string; slug: string }>;
};

// The layout reads request headers, so this cannot be static. Without this line a site that was built before it had
// content would answer 500 here until the next build.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: PortfolioDetailPageProps) {
  const { locale, slug } = await params;
  const isPreview = (await draftMode()).isEnabled;
  const [settings, source] = await Promise.all([
    getSiteSettings(),
    isPreview ? getPreviewPortfolioProjectBySlug(slug) : getPublishedPortfolioProjectBySlug(slug)
  ]);
  if (!source) return { title: 'Not found' };
  const project = localize(source, locale);
  const seo = { ...project.seo, slug: `portfolio/${project.seo.slug}`, keywords: project.seo.keywords ?? project.tags };
  const metadata = buildMetadata(settings, seo, project.title, project.summary, project.coverImage || undefined);
  return hasIndonesianProject(source) ? withLanguages(metadata, settings, seo, locale) : metadata;
}

export default async function PortfolioDetailPage({ params }: PortfolioDetailPageProps) {
  const { locale, slug } = await params;
  const isPreview = (await draftMode()).isEnabled;
  const [settings, source, allProjects, pages, t, tPortfolio] = await Promise.all([
    getSiteSettings(),
    isPreview ? getPreviewPortfolioProjectBySlug(slug) : getPublishedPortfolioProjectBySlug(slug),
    isPreview ? getPreviewPortfolioProjects() : getPublishedPortfolioProjects(),
    isPreview ? getPreviewPages() : getPublishedPages(),
    getTranslations({ locale, namespace: 'common' }),
    getTranslations({ locale, namespace: 'portfolio' })
  ]);
  if (!source) {
    const r = await getRedirectByFromPath(`/portfolio/${slug}`);
    if (r) {
      if (r.type === '301' || r.type === '308') permanentRedirect(r.toPath);
      redirect(r.toPath);
    }
    notFound();
  }

  const project = localize(source, locale);
  const language = locale === 'id' && hasIndonesianProject(source) ? 'id' : 'en';
  const path = `/portfolio/${project.seo.slug}`;
  const url = language === 'id'
    ? new URL(`/id${path}`, settings.baseUrl).toString()
    : buildCanonical(settings.baseUrl, path.slice(1), project.seo.canonical);
  const services = pages
    .filter((page) => (project.relatedServicePageIds as string[]).includes(page.id))
    .map((page) => ({ href: `/${page.seo.slug}`, label: localize(page.title, locale) }));

  return (
    <>
      {isPreview ? <PreviewModeBanner path={path} /> : null}
      <SeoJsonLd
        data={[
          projectSchema(settings, project, url),
          breadcrumbSchema(settings, language, [
            { name: t('home'), path: '/' },
            { name: tPortfolio('name'), path: '/portfolio' },
            { name: project.title, path }
          ])
        ]}
      />
      <ProjectView
        project={project}
        services={services}
        related={relatedByTags(source, allProjects).map((item) => localize(item, locale))}
      />
    </>
  );
}
