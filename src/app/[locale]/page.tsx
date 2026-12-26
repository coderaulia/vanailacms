import { draftMode } from 'next/headers';
import { notFound, redirect } from 'next/navigation';

import { HomeBlockRenderer } from '@/components/site/HomeBlocks';
import { PageSections } from '@/components/site/PageSections';
import { PreviewModeBanner } from '@/components/PreviewModeBanner';
import { getPreviewPages, getPublishedPage, getSiteSettings } from '@/features/cms/publicApi';
import { buildMetadata, withLanguages } from '@/features/cms/seo';
import { hasIndonesianPage, localize } from '@/i18n/localizeContent';

type HomeProps = { params: Promise<{ locale: string }> };

async function getHome() {
  const isPreview = (await draftMode()).isEnabled;
  const page = isPreview
    ? ((await getPreviewPages()).find((item) => item.id === 'home') ?? null)
    : await getPublishedPage('home');
  return { page, isPreview };
}

export async function generateMetadata({ params }: HomeProps) {
  const [{ locale }, settings, { page }] = await Promise.all([params, getSiteSettings(), getHome()]);
  if (!page) return { title: 'Not found' };
  const seo = localize({ ...page.seo, slug: '' }, locale);
  const metadata = buildMetadata(settings, seo, page.title, '');
  return hasIndonesianPage(page) ? withLanguages(metadata, settings, seo, locale) : metadata;
}

export default async function HomePage({ params }: HomeProps) {
  const [{ locale }, settings, { page: source, isPreview }] = await Promise.all([params, getSiteSettings(), getHome()]);
  const prefix = locale === 'id' ? '/id' : '';

  if (!isPreview && settings.reading.homepageDisplay === 'latest_posts') {
    redirect(`${prefix}/blog`);
  }
  if (!isPreview && settings.reading.homepagePageId && settings.reading.homepagePageId !== 'home') {
    const targetPage = await getPublishedPage(settings.reading.homepagePageId);
    if (targetPage?.seo.slug) redirect(`${prefix}/${targetPage.seo.slug}`);
  }
  if (!source) notFound();

  const page = localize(source, locale);
  return (
    <>
      {isPreview ? <PreviewModeBanner path="/" /> : null}
      <main>
        {page.homeBlocks?.length ? <HomeBlockRenderer page={page} /> : <PageSections sections={page.sections} />}
      </main>
    </>
  );
}
