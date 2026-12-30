import { draftMode } from 'next/headers';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { PreviewModeBanner } from '@/components/PreviewModeBanner';
import { SeoJsonLd } from '@/components/SeoJsonLd';
import { PostView } from '@/components/site/PostView';
import { getRedirectByFromPath } from '@/features/cms/contentStore';
import {
  getPreviewBlogPostBySlug,
  getPreviewBlogPosts,
  getPublishedBlogPostBySlug,
  getPublishedBlogPosts,
  getSiteSettings
} from '@/features/cms/publicApi';
import { relatedByTags } from '@/features/cms/related';
import { buildCanonical, buildMetadata, withLanguages } from '@/features/cms/seo';
import { breadcrumbSchema, isoDate, postSchema } from '@/features/cms/structuredData';
import { hasIndonesianPost, localize } from '@/i18n/localizeContent';

type BlogDetailPageProps = {
  params: Promise<{ locale: string; slug: string }>;
};

// The layout reads request headers, so this cannot be static. Without this line a site that was built before it had
// content would answer 500 here until the next build.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: BlogDetailPageProps) {
  const { locale, slug } = await params;
  const isPreview = (await draftMode()).isEnabled;
  const [settings, source] = await Promise.all([
    getSiteSettings(),
    isPreview ? getPreviewBlogPostBySlug(slug) : getPublishedBlogPostBySlug(slug)
  ]);
  if (!source) return { title: 'Not found' };
  const post = localize(source, locale);
  const seo = { ...post.seo, slug: `blog/${post.seo.slug}`, keywords: post.seo.keywords ?? post.tags };
  const metadata = buildMetadata(settings, seo, post.title, post.excerpt, post.coverImage || undefined, {
    publishedTime: isoDate(post.publishedAt),
    modifiedTime: isoDate(post.updatedAt),
    authors: post.author ? [post.author] : undefined,
    tags: post.tags.length > 0 ? post.tags : undefined
  });
  return hasIndonesianPost(source) ? withLanguages(metadata, settings, seo, locale) : metadata;
}

export default async function BlogDetailPage({ params }: BlogDetailPageProps) {
  const { locale, slug } = await params;
  const isPreview = (await draftMode()).isEnabled;
  const [settings, source, allPosts, t, tBlog] = await Promise.all([
    getSiteSettings(),
    isPreview ? getPreviewBlogPostBySlug(slug) : getPublishedBlogPostBySlug(slug),
    isPreview ? getPreviewBlogPosts() : getPublishedBlogPosts(),
    getTranslations({ locale, namespace: 'common' }),
    getTranslations({ locale, namespace: 'blog' })
  ]);
  if (!source) {
    const r = await getRedirectByFromPath(`/blog/${slug}`);
    if (r) {
      if (r.type === '301' || r.type === '308') permanentRedirect(r.toPath);
      redirect(r.toPath);
    }
    notFound();
  }

  const post = localize(source, locale);
  const language = locale === 'id' && hasIndonesianPost(source) ? 'id' : 'en';
  const path = `/blog/${post.seo.slug}`;
  const url = language === 'id'
    ? new URL(`/id${path}`, settings.baseUrl).toString()
    : buildCanonical(settings.baseUrl, path.slice(1), post.seo.canonical);

  return (
    <>
      {isPreview ? <PreviewModeBanner path={path} /> : null}
      <SeoJsonLd
        data={[
          postSchema(settings, language, post, url),
          breadcrumbSchema(settings, language, [
            { name: t('home'), path: '/' },
            { name: tBlog('name'), path: '/blog' },
            { name: post.title, path }
          ])
        ]}
      />
      <PostView post={post} related={relatedByTags(source, allPosts).map((item) => localize(item, locale))} url={url} />
    </>
  );
}
