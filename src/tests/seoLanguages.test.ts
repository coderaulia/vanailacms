import { beforeEach, describe, expect, it, vi } from 'vitest';

import sitemap from '@/app/sitemap';
import { getDefaultContent } from '@/features/cms/defaultContent';
import * as publicApi from '@/features/cms/publicApi';
import { buildMetadata, withLanguages } from '@/features/cms/seo';
import { organizationSchema, postSchema } from '@/features/cms/structuredData';
import { asTrackingSettings, cleanTrackingValue, usesGoogleTag } from '@/features/cms/tracking';
import type { SeoFields, SiteSettings } from '@/features/cms/types';
import { validateSiteSettings } from '@/features/cms/validators';

vi.mock('@/features/cms/publicApi');

const { settings, pages, blogPosts, portfolioProjects } = getDefaultContent();
const site: SiteSettings = {
  ...settings,
  baseUrl: 'https://example.com',
  general: { ...settings.general, baseUrl: 'https://example.com' }
};
const seo: SeoFields = {
  metaTitle: 'About',
  metaDescription: 'About us',
  slug: 'about',
  canonical: '',
  socialImage: '',
  noIndex: false
};
const metadataFor = (fields: SeoFields, locale: string) =>
  withLanguages(buildMetadata(site, fields, '', ''), site, fields, locale);

describe('search tags of translated pages', () => {
  it('gives each language its own main address and links both', () => {
    const languages = {
      en: 'https://example.com/about',
      id: 'https://example.com/id/about',
      'x-default': 'https://example.com/about'
    };
    expect(metadataFor(seo, 'en').alternates).toEqual({ canonical: languages.en, languages });
    expect(metadataFor(seo, 'id').alternates).toEqual({ canonical: languages.id, languages });
  });

  it('handles the home page', () => {
    expect(metadataFor({ ...seo, slug: '' }, 'id').alternates?.canonical).toBe('https://example.com/id');
  });

  it('treats a canonical that repeats the page address as not set', () => {
    const metadata = metadataFor({ ...seo, canonical: 'https://example.com/about/' }, 'id');
    expect(metadata.alternates?.canonical).toBe('https://example.com/id/about');
  });

  it('keeps a canonical set by an editor to another address', () => {
    const metadata = metadataFor({ ...seo, canonical: 'https://other.com/x' }, 'id');
    expect(metadata.alternates?.canonical).toBe('https://other.com/x');
  });
});

describe('sitemap', () => {
  beforeEach(() => {
    vi.mocked(publicApi.getSiteSettings).mockResolvedValue(site);
    vi.mocked(publicApi.getPublishedPages).mockResolvedValue(Object.values(pages));
    vi.mocked(publicApi.getPublishedPortfolioProjects).mockResolvedValue(portfolioProjects);
    const [first] = blogPosts;
    vi.mocked(publicApi.getPublishedBlogPosts).mockResolvedValue([
      first,
      { ...first, title: 'Only in English', seo: { ...first.seo, slug: 'english-only' } },
      { ...first, seo: { ...first.seo, slug: 'hidden', noIndex: true } },
      { ...first, seo: { ...first.seo, slug: 'moved', canonical: '/blog/elsewhere' } }
    ]);
  });

  it('lists every address once, and Indonesian ones only for translated texts', async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const path of ['', '/about', '/services', '/blog', '/portfolio', `/blog/${blogPosts[0].seo.slug}`]) {
      expect(urls).toContain(`https://example.com${path}`);
      expect(urls).toContain(`https://example.com/id${path}`);
    }
    expect(urls).toContain('https://example.com/blog/english-only');
    expect(urls).not.toContain('https://example.com/id/blog/english-only');
    expect(urls.filter((url) => /hidden|moved/.test(url))).toEqual([]);
  });
});

describe('structured data', () => {
  it('names the company and leaves out what is not filled in', () => {
    const org = organizationSchema(site);
    expect(org.name).toBe(site.organizationName);
    expect(org.telephone).toBeUndefined();
    expect(org.address).toBeUndefined();
  });

  it('writes post dates in ISO form', () => {
    const post = { ...blogPosts[0], publishedAt: '2026-06-02 02:00:00+00' };
    expect(postSchema(site, 'en', post, 'https://example.com/blog/a').datePublished).toBe('2026-06-02T02:00:00.000Z');
  });
});

describe('Google and Bing ids', () => {
  it('takes the id out of a pasted snippet', () => {
    expect(
      cleanTrackingValue('googleSiteVerification', '<meta name="google-site-verification" content="abcDEF_123-abcDEF_123-x" />')
    ).toBe('abcDEF_123-abcDEF_123-x');
    expect(cleanTrackingValue('googleAdsWhatsappLabel', 'AW-1234567890/AbC-D_efG')).toBe('AbC-D_efG');
    expect(cleanTrackingValue('googleAdsId', ' aw-1234567890/AbC-D_efG ')).toBe('AW-1234567890');
  });

  it('refuses anything else, so nothing odd reaches the page', () => {
    expect(cleanTrackingValue('googleAdsId', 'AW-1"><script>')).toBe('');
    expect(cleanTrackingValue('googleAnalyticsId', 'UA-123456-1')).toBe('');
  });

  it('keeps the ids when settings are saved, and loads nothing without one', () => {
    const saved = validateSiteSettings({ ...site, tracking: { googleAdsId: 'AW-1234567890' } });
    expect(saved?.tracking.googleAdsId).toBe('AW-1234567890');
    expect(saved && usesGoogleTag(saved)).toBe(true);
    expect(usesGoogleTag({ tracking: asTrackingSettings({}) })).toBe(false);
  });
});
