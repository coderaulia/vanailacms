import type { BlogPost, PortfolioProject, SiteSettings } from './types';

/** Facts for search engines (schema.org). Everything here must also be visible on the page it is added to. */
type Schema = Record<string, unknown>;
type Crumb = { name: string; path: string };

const context = 'https://schema.org';

const absolute = (settings: SiteSettings, path: string) => new URL(path, settings.general.baseUrl).toString();
const organizationId = (settings: SiteSettings) => absolute(settings, '/#organization');
export const localizedPath = (path: string, locale: string) => (locale === 'id' ? `/id${path === '/' ? '' : path}` : path);

/** Store timestamps come back as "2026-06-12 08:50:45+00"; schema.org wants ISO 8601. */
export function isoDate(value: string | null | undefined) {
  const date = new Date(value ?? '');
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function organizationSchema(settings: SiteSettings): Schema {
  const { contact, branding, general, social } = settings;
  const logo = branding.headerLogo || settings.organizationLogo;
  const address = [contact.addressLine1, contact.addressLine2].filter(Boolean).join(', ');
  const profiles = [contact.instagramHref || social.instagramHref].filter((href) => /^https:\/\//.test(href));
  return {
    '@context': context,
    '@type': 'Organization',
    '@id': organizationId(settings),
    name: settings.organizationName || general.siteName,
    url: general.baseUrl,
    logo: logo ? absolute(settings, logo) : undefined,
    email: contact.emailValue || undefined,
    telephone: contact.whatsappValue.replace(/[^\d+]/g, '') || undefined,
    address: address || undefined,
    sameAs: profiles.length > 0 ? profiles : undefined
  };
}

export function websiteSchema(settings: SiteSettings): Schema {
  return {
    '@context': context,
    '@type': 'WebSite',
    name: settings.general.siteName,
    url: settings.general.baseUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${absolute(settings, '/blog')}?q={search_term_string}`,
      'query-input': 'required name=search_term_string'
    }
  };
}

export function breadcrumbSchema(settings: SiteSettings, locale: string, crumbs: Crumb[]): Schema {
  return {
    '@context': context,
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(({ name, path }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item: absolute(settings, localizedPath(path, locale))
    }))
  };
}

export function serviceSchema(settings: SiteSettings, locale: string, name: string, description: string, path: string): Schema {
  return {
    '@context': context,
    '@type': 'Service',
    name,
    description,
    url: absolute(settings, localizedPath(path, locale)),
    provider: { '@id': organizationId(settings) }
  };
}

export function postSchema(settings: SiteSettings, language: string, post: BlogPost, url: string): Schema {
  const picture = post.seo.socialImage || post.coverImage || settings.defaultOgImage;
  return {
    '@context': context,
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    image: picture ? absolute(settings, picture) : undefined,
    inLanguage: language,
    author: post.author ? { '@type': 'Person', name: post.author } : { '@id': organizationId(settings) },
    publisher: { '@type': 'Organization', '@id': organizationId(settings), name: settings.general.siteName },
    mainEntityOfPage: url,
    datePublished: isoDate(post.publishedAt || post.updatedAt),
    dateModified: isoDate(post.updatedAt)
  };
}

export function projectSchema(settings: SiteSettings, project: PortfolioProject, url: string): Schema {
  const picture = project.seo.socialImage || project.coverImage || settings.defaultOgImage;
  return {
    '@context': context,
    '@type': 'CreativeWork',
    name: project.title,
    description: project.summary,
    image: picture ? absolute(settings, picture) : undefined,
    url,
    datePublished: isoDate(project.publishedAt || project.updatedAt),
    dateModified: isoDate(project.updatedAt),
    creator: { '@id': organizationId(settings) },
    keywords: project.tags.join(', ')
  };
}
