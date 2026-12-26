import translations from '../../messages/content.id.json';

import type { BlogPost, LandingPage, PortfolioProject } from '@/features/cms/types';

/**
 * Indonesian versions of texts that live in the CMS.
 *
 * messages/content.id.json is a plain list of "English text": "Indonesian text". A text is looked up by its exact
 * English wording, paragraph by paragraph, so a text changed in the admin shows as written until its translation is
 * added. Nobody ever sees a translation of something the page no longer says.
 */
const dictionary = translations as Record<string, string>;

/** Fields that hold names, addresses or choices, not words for the reader. */
const SKIP = /^(id|type|theme|layout|icon|slug|canonical|status|tags|keywords|categoryId|relatedServicePageIds)$|(Href|href|Url|url|Image|Logo|Icon|At|Style)$/;

const paragraphs = (text: string) => text.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
const known = (text: string) => Object.hasOwn(dictionary, text.trim());

function translate(text: string): string {
  if (known(text)) return dictionary[text.trim()];
  if (!text.includes('\n\n')) return text;
  return paragraphs(text).map((part) => (known(part) ? dictionary[part] : part)).join('\n\n');
}

function walk(value: unknown): unknown {
  if (typeof value === 'string') return translate(value);
  if (Array.isArray(value)) return value.map(walk);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, SKIP.test(key) ? item : walk(item)]));
  }
  return value;
}

/** The same page, post, project or settings, in the visitor's language where a translation exists. */
export function localize<T>(content: T, locale: string): T {
  return locale === 'id' ? (walk(content) as T) : content;
}

const isTranslated = (texts: Array<string | undefined>) =>
  texts.flatMap((text) => paragraphs(text ?? '')).every(known);

/** True when the whole page reads in Indonesian, so search engines may list /id/… as its own page. */
export function hasIndonesianPage(page: LandingPage) {
  const blocks = (page.homeBlocks ?? []).filter((block) => block.enabled).flatMap((block) => {
    switch (block.type) {
      case 'hero':
        return [block.titlePrimary, block.titleAccent, block.description];
      case 'value_triplet':
        return block.items.flatMap((item) => [item.title, item.text]);
      case 'solutions_grid':
        return [block.heading, block.subheading, ...block.items.flatMap((item) => [item.title, item.text])];
      case 'why_split':
        return [block.heading, block.description, ...block.bullets.flatMap((item) => [item.title, item.text])];
      case 'logo_cloud':
        return [block.heading];
      case 'primary_cta':
        return [block.heading, block.accentText, block.description];
    }
  });
  return isTranslated([page.title, ...page.sections.flatMap((section) => [section.heading, section.body]), ...blocks]);
}

export function hasIndonesianPost(post: BlogPost) {
  return isTranslated([post.title, post.excerpt, post.content]);
}

export function hasIndonesianProject(project: PortfolioProject) {
  return isTranslated([project.title, project.summary, project.challenge, project.solution, project.outcome]);
}
