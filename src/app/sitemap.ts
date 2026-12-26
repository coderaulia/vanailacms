import type { MetadataRoute } from 'next';

import {
  getPublishedBlogPosts,
  getPublishedPages,
  getPublishedPortfolioProjects,
  getSiteSettings
} from '@/features/cms/publicApi';
import { buildCanonical } from '@/features/cms/seo';
import type { SeoFields } from '@/features/cms/types';
import { hasIndonesianPage, hasIndonesianPost, hasIndonesianProject } from '@/i18n/localizeContent';

type Entry = MetadataRoute.Sitemap[number];

/** The page itself, plus its Indonesian version when there is one, each naming the other. */
function inEveryLanguage(baseUrl: string, path: string, translated: boolean, entry: Omit<Entry, 'url'>): Entry[] {
  const en = `${baseUrl}${path}`;
  if (!translated) return [{ url: en, ...entry }];
  const id = `${baseUrl}/id${path}`;
  const alternates = { languages: { en, id, 'x-default': en } };
  return [
    { url: en, ...entry, alternates },
    { url: id, ...entry, alternates }
  ];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [settings, pages, posts, portfolioProjects] = await Promise.all([
    getSiteSettings(),
    getPublishedPages(),
    getPublishedBlogPosts(),
    getPublishedPortfolioProjects()
  ]);

  const indexingBlocked =
    settings.reading.discourageSearchEngines || settings.seo.defaultNoIndex;

  const isLocalhost = /localhost|127\.0\.0\.1/i.test(settings.baseUrl);

  if (!settings.sitemap.enabled || indexingBlocked || isLocalhost) {
    return [];
  }

  const withLastModified = settings.sitemap.includeLastModified;

  // Store timestamps come back in Postgres format ("2026-06-12 08:05:00+00"),
  // which is not valid sitemap lastmod. Convert to Date so Next emits W3C ISO.
  const toLastModified = (value: string | null | undefined) => {
    if (!withLastModified || !value) return undefined;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  };

  // A page hidden from search engines, or whose main address is another page, does not belong here.
  const isListed = (seo: SeoFields, path: string) =>
    !seo.noIndex &&
    buildCanonical(settings.baseUrl, path, seo.canonical).replace(/\/$/, '') ===
      buildCanonical(settings.baseUrl, path).replace(/\/$/, '');

  const pageEntries: MetadataRoute.Sitemap = settings.sitemap.includePages
    ? pages.filter(({ seo }) => isListed(seo, seo.slug)).flatMap((page) => {
        const path = page.seo.slug ? `/${page.seo.slug}` : '';
        return inEveryLanguage(settings.baseUrl, path, hasIndonesianPage(page), {
          lastModified: toLastModified(page.updatedAt),
          changeFrequency: 'weekly',
          priority: page.id === 'home' ? 1 : 0.7
        });
      })
    : [];

  const blogEntries: MetadataRoute.Sitemap = settings.sitemap.includePosts
    ? posts.filter(({ seo }) => isListed(seo, `blog/${seo.slug}`)).flatMap((post) =>
        inEveryLanguage(settings.baseUrl, `/blog/${post.seo.slug}`, hasIndonesianPost(post), {
          lastModified: toLastModified(post.updatedAt),
          changeFrequency: 'weekly',
          priority: 0.6
        })
      )
    : [];

  const portfolioEntries: MetadataRoute.Sitemap = settings.sitemap.includePortfolio
    ? portfolioProjects.filter(({ seo }) => isListed(seo, `portfolio/${seo.slug}`)).flatMap((project) =>
        inEveryLanguage(settings.baseUrl, `/portfolio/${project.seo.slug}`, hasIndonesianProject(project), {
          lastModified: toLastModified(project.updatedAt),
          changeFrequency: 'monthly',
          priority: project.featured ? 0.8 : 0.6
        })
      )
    : [];

  const listEntries = [
    ...(settings.sitemap.includePosts
      ? inEveryLanguage(settings.baseUrl, '/blog', true, { changeFrequency: 'daily', priority: 0.8 })
      : []),
    ...(settings.sitemap.includePortfolio
      ? inEveryLanguage(settings.baseUrl, '/portfolio', true, { changeFrequency: 'weekly', priority: 0.7 })
      : [])
  ];

  return [...pageEntries, ...listEntries, ...blogEntries, ...portfolioEntries];
}
