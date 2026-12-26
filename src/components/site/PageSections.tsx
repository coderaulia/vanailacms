import type { CSSProperties } from 'react';
import ReactMarkdown from 'react-markdown';

import type { PageSection } from '@/features/cms/types';

import { Action } from './Action';

export function Markdown({ children }: { children: string }) {
  // The page title is the only h1, so a "# heading" in the text becomes an h2.
  return (
    <div className="v-prose">
      <ReactMarkdown components={{ h1: 'h2' }}>{children}</ReactMarkdown>
    </div>
  );
}

type PageHeroProps = {
  title: string;
  section?: PageSection;
  back?: { href: string; label: string };
};

/** The top of a page: its first section in the CMS. */
export function PageHero({ title, section, back }: PageHeroProps) {
  return (
    <section className="v-hero v-hero--page">
      {back ? (
        <Action href={back.href} className="v-back">
          {back.label}
        </Action>
      ) : null}
      <h1 className="v-h1">{title}</h1>
      {section?.body ? <p className="v-lead">{section.body}</p> : null}
      {section?.ctaLabel && section.ctaHref ? (
        <Action href={section.ctaHref} track={`Page top: ${title}`} className="v-btn">
          {section.ctaLabel}
        </Action>
      ) : null}
      {section?.mediaImage ? <img className="v-hero__wide" src={section.mediaImage} alt={section.mediaAlt} /> : null}
    </section>
  );
}

/** Colours set on a section in the admin. Empty ones keep the site's own. */
function sectionStyle({ theme }: PageSection): CSSProperties {
  const style: Record<string, string> = {};
  if (theme.background) style['--v-bg'] = theme.background;
  if (theme.text) Object.assign(style, { '--v-ink': theme.text, '--v-soft-ink': theme.text });
  if (theme.accent) Object.assign(style, { '--v-accent': theme.accent, '--v-accent-dark': theme.accent });
  return style as CSSProperties;
}

export function PageSections({ sections }: { sections: PageSection[] }) {
  return sections.map((section) => (
    <section key={section.id} id={section.id} className="v-sec" style={sectionStyle(section)}>
      <div className={section.layout === 'split' ? `v-split${section.mediaImage ? '' : ' v-split--text'}` : 'v-stack'}>
        {section.layout === 'split' && section.mediaImage ? (
          <img src={section.mediaImage} alt={section.mediaAlt} loading="lazy" decoding="async" />
        ) : null}
        <h2 className="v-h2">{section.heading}</h2>
        <div className="v-stack__say">
          <Markdown>{section.body}</Markdown>
          {section.ctaLabel && section.ctaHref ? (
            <Action href={section.ctaHref} track={`Section: ${section.heading}`} className="v-btn">
              {section.ctaLabel}
            </Action>
          ) : null}
        </div>
        {section.layout !== 'split' && section.mediaImage ? (
          <img src={section.mediaImage} alt={section.mediaAlt} loading="lazy" decoding="async" />
        ) : null}
      </div>
    </section>
  ));
}
