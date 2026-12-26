import { existsSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { siteProfile } from '@/config/site-profile';
import { getDefaultContent } from '@/features/cms/defaultContent';
import { validateBlogEditor, validatePageEditor, validatePortfolioEditor } from '@/features/cms/editorValidation';
import { validateBlogPost, validateLandingPage, validatePortfolioProject, validateSiteSettings } from '@/features/cms/validators';
import { hasIndonesianPage, hasIndonesianPost, hasIndonesianProject, localize } from '@/i18n/localizeContent';

import en from '../../messages/en.json';
import id from '../../messages/id.json';

const content = getDefaultContent();
const pages = Object.values(content.pages);

/** The names of all texts, without the texts. */
const shape = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)]));
  return typeof value;
};

describe('sample content', () => {
  it('passes its own validators', () => {
    for (const page of pages) expect(validateLandingPage(page), page.id).toMatchObject(page);
    for (const post of content.blogPosts) expect(validateBlogPost(post)?.seo.slug, post.id).toBe(post.seo.slug);
    for (const project of content.portfolioProjects) {
      expect(validatePortfolioProject(project)?.relatedServicePageIds, project.id).toEqual(project.relatedServicePageIds);
    }
    expect(validateSiteSettings(content.settings)?.navigation).toEqual(content.settings.navigation);
  });

  it('can be saved in the admin as it is', () => {
    for (const page of pages) expect(validatePageEditor(page), page.id).toEqual([]);
    for (const post of content.blogPosts) expect(validateBlogEditor(post), post.id).toEqual([]);
    for (const project of content.portfolioProjects) expect(validatePortfolioEditor(project), project.id).toEqual([]);
  });

  it('only links to pages that exist', () => {
    const known = new Set([
      '/',
      '/blog',
      '/portfolio',
      ...pages.map((page) => `/${page.seo.slug}`),
      ...content.blogPosts.map((post) => `/blog/${post.seo.slug}`),
      ...content.portfolioProjects.map((project) => `/portfolio/${project.seo.slug}`)
    ]);
    const links = [...JSON.stringify(content).matchAll(/"[a-zA-Z]*[hH]ref":"(\/[^"?]*)/g)].map((match) => match[1]);
    expect(links.length).toBeGreaterThan(10);
    expect(links.filter((link) => !known.has(link))).toEqual([]);
  });

  it('only uses pictures that ship with the site, all listed in the media library', () => {
    const pictures = new Set([...JSON.stringify(content).matchAll(/"(\/[^"]+\.(?:jpg|png|svg))"/g)].map((match) => match[1]));
    const library = content.mediaAssets.map((asset) => asset.url);
    for (const picture of pictures) {
      expect(existsSync(`public${picture}`), picture).toBe(true);
      expect(library).toContain(picture);
    }
  });

  it('reads completely in Indonesian', () => {
    for (const page of pages) expect(hasIndonesianPage(page), page.id).toBe(true);
    for (const post of content.blogPosts) expect(hasIndonesianPost(post), post.id).toBe(true);
    for (const project of content.portfolioProjects) expect(hasIndonesianProject(project), project.id).toBe(true);
    expect(shape(id)).toEqual(shape(en));
    expect(Object.keys(en.contact.topics)).toEqual([...siteProfile.contactTopics]);
  });
});

describe('localize', () => {
  it('translates texts and leaves addresses and choices alone', () => {
    const page = localize(content.pages.services, 'id');
    expect(page.title).toBe('Layanan');
    expect(page.seo.slug).toBe('services');
    expect(page.sections[1].ctaHref).toBe('/contact');
    expect(localize(content.pages.services, 'en')).toBe(content.pages.services);
  });

  it('shows a text that was changed in the admin as it was written', () => {
    const page = { ...content.pages.about, title: 'Who we are' };
    expect(localize(page, 'id').title).toBe('Who we are');
    expect(hasIndonesianPage(page)).toBe(false);
  });
});
