import type { PageId } from '@/features/cms/types';

/** What the code needs to know about the site. Everything else is edited in the admin. */
export const siteProfile = {
  /** Shown in the admin, and on the site until a logo is uploaded in Settings → Branding. */
  brand: {
    mark: 'V',
    wordmark: 'Vanaila CMS'
  },
  /** Used for the header menu only when every link in Settings → Navigation is switched off. */
  primaryPageOrder: ['about', 'services', 'contact'] as const satisfies readonly PageId[],
  /** Choices on the contact form. Translate them under contact.topics in messages/. No commas in a name. */
  contactTopics: ['Website design', 'Web development', 'Content and SEO', 'Something else'],
  /** First part of an address that a CMS page can't use, because the app has a page of its own there. */
  reservedSlugs: ['admin', 'api', 'blog', 'portfolio', 'sitemap.xml', 'robots.txt', 'feed.xml']
} as const;

export function isReservedPublicSlug(slug: string) {
  return (siteProfile.reservedSlugs as readonly string[]).includes(slug);
}
