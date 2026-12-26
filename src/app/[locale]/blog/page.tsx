import { getTranslations } from 'next-intl/server';

import { ListPage, PostGrid } from '@/components/site/listing';
import { getPublishedBlogPosts, getSiteSettings } from '@/features/cms/publicApi';
import { buildMetadata, withLanguages } from '@/features/cms/seo';
import { localize } from '@/i18n/localizeContent';

type BlogListPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; tag?: string; page?: string }>;
};

export async function generateMetadata({ params }: Pick<BlogListPageProps, 'params'>) {
  const { locale } = await params;
  const [settings, t] = await Promise.all([getSiteSettings(), getTranslations({ locale, namespace: 'blog' })]);
  const seo = { metaTitle: '', metaDescription: t('metaDescription'), slug: 'blog', canonical: '', socialImage: '', noIndex: false };
  return withLanguages(buildMetadata(settings, seo, t('metaTitle'), ''), settings, seo, locale);
}

export default async function BlogListPage({ params, searchParams }: BlogListPageProps) {
  const [{ locale }, search, settings, source] = await Promise.all([
    params,
    searchParams,
    getSiteSettings(),
    getPublishedBlogPosts()
  ]);
  const posts = localize(source, locale);

  return (
    <ListPage
      path="/blog"
      namespace="blog"
      search={search}
      pageSize={settings.reading.postsPerPage}
      items={posts}
      textOf={(post) => [post.title, post.excerpt, post.author]}
      render={(items) => <PostGrid posts={items} />}
    />
  );
}
