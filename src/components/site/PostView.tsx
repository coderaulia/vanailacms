import { useLocale, useTranslations } from 'next-intl';

import type { BlogPost } from '@/features/cms/types';
import { Link } from '@/i18n/navigation';

import { Action } from './Action';
import { formatDate, readingMinutes } from './format';
import { PostGrid } from './listing';
import { Markdown } from './PageSections';

/** Plain share links: nothing from these networks loads on the page. */
const shareLinks = (title: string, url: string) => [
  { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
  { name: 'X', href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}` },
  { name: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}` },
  { name: 'WhatsApp', href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}` },
  { name: 'Email', href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}` }
];

type PostViewProps = {
  post: BlogPost;
  related: BlogPost[];
  /** Full public address of the post, for the share links. */
  url: string;
};

export function PostView({ post, related, url }: PostViewProps) {
  const t = useTranslations('blog');
  const locale = useLocale();
  const facts = [
    post.author,
    formatDate(post.publishedAt || post.updatedAt, locale),
    t('minutes', { count: readingMinutes(post.content) })
  ].filter(Boolean);

  return (
    <main>
      <article>
        <header className="v-hero v-hero--page">
          <Link href="/blog" className="v-back">{t('name')}</Link>
          <h1 className="v-h1 v-h1--post">{post.title}</h1>
          <p className="v-lead">{post.excerpt}</p>
          <p className="v-note">{facts.join(' · ')}</p>
          {post.coverImage ? <img className="v-hero__wide" src={post.coverImage} alt="" /> : null}
        </header>
        <div className="v-sec v-text">
          <Markdown>{post.content}</Markdown>
          {post.tags.length > 0 ? (
            <nav className="v-tags" aria-label={t('tags')}>
              {post.tags.map((tag) => (
                <Link key={tag} href={`/blog?tag=${encodeURIComponent(tag)}`}>{tag}</Link>
              ))}
            </nav>
          ) : null}
          <div className="v-share">
            <h2 className="v-h4">{t('share')}</h2>
            {shareLinks(post.title, url).map(({ name, href }) => (
              <Action key={name} href={href} track={`Share post: ${name}`} className="v-link">
                {name}
              </Action>
            ))}
          </div>
        </div>
      </article>
      {related.length > 0 ? (
        <section className="v-sec" data-theme="tint">
          <h2 className="v-h2">{t('related')}</h2>
          <PostGrid posts={related} />
        </section>
      ) : null}
    </main>
  );
}
