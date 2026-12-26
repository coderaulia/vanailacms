import { getTranslations } from 'next-intl/server';

import { ListPage, ProjectGrid } from '@/components/site/listing';
import { getPublishedPortfolioProjects, getSiteSettings } from '@/features/cms/publicApi';
import { buildMetadata, withLanguages } from '@/features/cms/seo';
import { localize } from '@/i18n/localizeContent';

type PortfolioListPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; tag?: string; page?: string }>;
};

export async function generateMetadata({ params }: Pick<PortfolioListPageProps, 'params'>) {
  const { locale } = await params;
  const [settings, t] = await Promise.all([getSiteSettings(), getTranslations({ locale, namespace: 'portfolio' })]);
  const seo = { metaTitle: '', metaDescription: t('metaDescription'), slug: 'portfolio', canonical: '', socialImage: '', noIndex: false };
  return withLanguages(buildMetadata(settings, seo, t('metaTitle'), ''), settings, seo, locale);
}

export default async function PortfolioListPage({ params, searchParams }: PortfolioListPageProps) {
  const [{ locale }, search, settings, source] = await Promise.all([
    params,
    searchParams,
    getSiteSettings(),
    getPublishedPortfolioProjects()
  ]);
  const projects = localize(source, locale);

  return (
    <ListPage
      path="/portfolio"
      namespace="portfolio"
      search={search}
      pageSize={settings.reading.postsPerPage}
      items={projects}
      textOf={(project) => [project.title, project.summary, project.clientName, project.serviceType, project.industry]}
      render={(items) => <ProjectGrid projects={items} />}
    />
  );
}
