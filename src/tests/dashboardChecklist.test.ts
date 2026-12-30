import { describe, expect, it } from 'vitest';

import { buildChecklist } from '@/features/cms/dashboardSummary';
import { getDefaultContent } from '@/features/cms/defaultContent';

const fresh = () => structuredClone(getDefaultContent());

function check(content = fresh()) {
  const list = buildChecklist(content.settings, Object.values(content.pages), content.blogPosts, content.portfolioProjects);
  return Object.fromEntries(list.map((item) => [item.id, item]));
}

function launched() {
  const content = fresh();
  content.settings.baseUrl = 'https://studio.test';
  content.settings.contact.emailValue = 'team@studio.test';
  content.settings.defaultOgImage = 'https://studio.test/media/share.jpg';
  content.settings.siteName = 'Acme Studio';
  content.pages.home.seo.metaTitle = 'Acme Studio: websites';
  content.pages.home.seo.metaDescription = 'We build websites for small firms.';
  return content;
}

describe('setup checklist', () => {
  it('marks every item done on a set up site, with no text asking for something', () => {
    for (const item of Object.values(check(launched()))) {
      expect(item.done, item.id).toBe(true);
      expect(item.detail, item.id).not.toMatch(/empty|enter|upload|replace|draft|publish a /i);
    }
  });

  it('keeps the settings of a fresh site pending and says what to do', () => {
    const items = check();
    expect(items['site-url'].done).toBe(false);
    expect(items['site-url'].detail).toMatch(/^Enter the address/);
    expect(items['contact-email'].done).toBe(false);
    expect(items['contact-email'].detail).toMatch(/^Enter your own contact email.*hello@example.com/);
    expect(items['default-og'].done).toBe(false);
    expect(items['default-og'].detail).toMatch(/^Upload/);
    expect(items['homepage-copy'].done).toBe(false);
    expect(items['homepage-copy'].detail).toMatch(/^Replace/);
  });

  it.each(['', '/og-default.jpg', 'https://cdn.studio.test/og-default.jpg?v=2', 'https://placehold.co/1200x630'])(
    'does not count %j as a real share picture',
    (value) => {
      const content = launched();
      content.settings.defaultOgImage = value;
      expect(check(content)['default-og'].done).toBe(false);
    }
  );

  it('names what is missing in the SEO defaults', () => {
    const content = launched();
    content.settings.seo.defaultMetaDescription = '';
    content.settings.seo.defaultNoIndex = true;
    const item = check(content)['seo-defaults'];
    expect(item.done).toBe(false);
    expect(item.detail).toContain('add a default description, let search engines index the site');
  });

  it('asks to publish only when nothing is live', () => {
    const content = launched();
    for (const page of Object.values(content.pages)) page.published = false;
    for (const post of content.blogPosts) post.status = 'draft';
    for (const project of content.portfolioProjects) project.status = 'draft';
    expect(check(content)['first-publish']).toMatchObject({ done: false, detail: expect.stringMatching(/^Publish a/) });

    content.pages.about.published = true;
    expect(check(content)['first-publish']).toMatchObject({ done: true, detail: 'Published now: 1.' });
  });
});
