import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import type { BlogPost, PortfolioProject } from '@/features/cms/types';
import { getPathname, Link } from '@/i18n/navigation';

import { formatDate, readingMinutes } from './format';

type Search = { q?: string | string[]; tag?: string | string[]; page?: string | string[] };
type Filter = { q: string; tag: string };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? '';

function listHref(path: string, { q, tag }: Filter, page = 1) {
  const query = new URLSearchParams();
  if (q) query.set('q', q);
  if (tag) query.set('tag', tag);
  if (page > 1) query.set('page', String(page));
  return query.size > 0 ? `${path}?${query}` : path;
}

/** Tags in use, the most used first. */
function tagsOf(items: Array<{ tags: string[] }>) {
  const count = new Map<string, number>();
  for (const tag of items.flatMap((item) => item.tags)) count.set(tag, (count.get(tag) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
}

type ListPageProps<T> = {
  path: '/blog' | '/portfolio';
  namespace: 'blog' | 'portfolio';
  search: Search;
  pageSize: number;
  items: T[];
  textOf: (item: T) => string[];
  render: (items: T[]) => ReactNode;
};

/** The blog and the portfolio list: search, tags and pages, all in the address so they work without JavaScript. */
export function ListPage<T extends { tags: string[] }>({ path, namespace, search, pageSize, items, textOf, render }: ListPageProps<T>) {
  const t = useTranslations(namespace);
  const tList = useTranslations('list');
  const locale = useLocale();
  const filter = { q: one(search.q), tag: one(search.tag) };
  const words = filter.q.toLowerCase();
  const matches = items.filter(
    (item) =>
      (!filter.tag || item.tags.some((tag) => tag.toLowerCase() === filter.tag.toLowerCase())) &&
      (!words || [...textOf(item), ...item.tags].join(' ').toLowerCase().includes(words))
  );
  const size = Math.max(1, pageSize);
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const page = Math.min(Math.max(Number.parseInt(one(search.page), 10) || 1, 1), pages);

  return (
    <main>
      <section className="v-hero v-hero--page">
        <h1 className="v-h1">{t('title')}</h1>
        <p className="v-lead">{t('lead')}</p>
        <form className="v-search" action={getPathname({ href: path, locale })} role="search">
          <input className="v-input" type="search" name="q" defaultValue={filter.q} aria-label={t('search')} placeholder={t('search')} />
          {filter.tag ? <input type="hidden" name="tag" value={filter.tag} /> : null}
          <button className="v-btn" type="submit">{tList('search')}</button>
        </form>
      </section>
      <section className="v-sec">
        <nav className="v-tags" aria-label={tList('topics')}>
          <Link href={listHref(path, { q: filter.q, tag: '' })} aria-current={filter.tag ? undefined : 'true'}>
            {tList('all')}
          </Link>
          {tagsOf(items).map((tag) => (
            <Link
              key={tag}
              href={listHref(path, { q: filter.q, tag })}
              aria-current={tag.toLowerCase() === filter.tag.toLowerCase() ? 'true' : undefined}
            >
              {tag}
            </Link>
          ))}
        </nav>
        {matches.length > 0 ? (
          render(matches.slice((page - 1) * size, page * size))
        ) : (
          <div className="v-empty">
            <h2 className="v-h3">{items.length > 0 ? tList('nothing') : t('empty')}</h2>
            {items.length > 0 ? <Link className="v-link" href={path}>{tList('showAll')}</Link> : null}
          </div>
        )}
        {pages > 1 ? (
          <nav className="v-pages" aria-label={tList('pages')}>
            {page > 1 ? <Link href={listHref(path, filter, page - 1)}>{tList('previous')}</Link> : null}
            <span>{tList('pageOf', { page, pages })}</span>
            {page < pages ? <Link href={listHref(path, filter, page + 1)}>{tList('next')}</Link> : null}
          </nav>
        ) : null}
      </section>
    </main>
  );
}

function PictureCard({ href, picture, title, text, note }: { href: string; picture: string; title: string; text: string; note: string }) {
  return (
    <li className="v-card">
      {picture ? <img src={picture} alt="" loading="lazy" decoding="async" /> : <span className="v-card__blank" aria-hidden="true" />}
      <div className="v-card__say">
        {note ? <p className="v-note">{note}</p> : null}
        <h3 className="v-h4">
          <Link href={href}>{title}</Link>
        </h3>
        <p>{text}</p>
      </div>
    </li>
  );
}

export function PostGrid({ posts }: { posts: BlogPost[] }) {
  const locale = useLocale();
  const t = useTranslations('blog');
  return (
    <ul className="v-grid">
      {posts.map((post) => (
        <PictureCard
          key={post.id}
          href={`/blog/${post.seo.slug}`}
          picture={post.coverImage}
          title={post.title}
          text={post.excerpt}
          note={[formatDate(post.publishedAt || post.updatedAt, locale), t('minutes', { count: readingMinutes(post.content) })]
            .filter(Boolean)
            .join(' · ')}
        />
      ))}
    </ul>
  );
}

export function ProjectGrid({ projects }: { projects: PortfolioProject[] }) {
  return (
    <ul className="v-grid">
      {projects.map((project) => (
        <PictureCard
          key={project.id}
          href={`/portfolio/${project.seo.slug}`}
          picture={project.coverImage}
          title={project.title}
          text={project.summary}
          note={project.serviceType}
        />
      ))}
    </ul>
  );
}
