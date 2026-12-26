import { SymbolIcon } from '@/components/ui/symbol-icon';
import type { CtaStyleToken, HomeBlock, LandingPage } from '@/features/cms/types';

import { Action } from './Action';
import { AdminPreview } from './AdminPreview';

const buttonClass = (style: CtaStyleToken) => (style === 'primary' ? 'v-btn' : `v-btn v-btn--${style}`);

function Button({ label, href, style, track }: { label: string; href: string; style: CtaStyleToken; track: string }) {
  if (!label || !href) return null;
  return (
    <Action href={href} track={track} className={buttonClass(style)}>
      {label}
    </Action>
  );
}

/** A new block type needs an entry here, in types.ts, validators.ts and components/forms/HomeBlockFields.tsx. */
function Block({ block }: { block: HomeBlock }) {
  switch (block.type) {
    case 'hero':
      return (
        <section className="v-hero" data-theme={block.theme}>
          <div className="v-hero__say">
            {block.badge ? <p className="v-pill">{block.badge}</p> : null}
            <h1 className="v-h1">
              {block.titlePrimary} <em>{block.titleAccent}</em>
            </h1>
            <p className="v-lead">{block.description}</p>
            <div className="v-btns">
              <Button label={block.primaryCtaLabel} href={block.primaryCtaHref} style={block.primaryCtaStyle} track="Home hero" />
              <Button label={block.secondaryCtaLabel} href={block.secondaryCtaHref} style={block.secondaryCtaStyle} track="Home hero second" />
            </div>
          </div>
          {block.mediaImage ? (
            <img className="v-hero__pic" src={block.mediaImage} alt={block.mediaAlt ?? ''} fetchPriority="high" />
          ) : (
            <AdminPreview />
          )}
        </section>
      );
    case 'value_triplet':
      return (
        <section className="v-sec" data-theme={block.theme}>
          <ul className="v-values">
            {block.items.map((item) => (
              <li key={item.id}>
                <span className="v-icon"><SymbolIcon name={item.icon} /></span>
                <h2 className="v-h4">{item.title}</h2>
                <p>{item.text}</p>
              </li>
            ))}
          </ul>
        </section>
      );
    case 'solutions_grid':
      return (
        <section className="v-sec" data-theme={block.theme}>
          <div className="v-head">
            <h2 className="v-h2">{block.heading}</h2>
            {block.subheading ? <p className="v-lead">{block.subheading}</p> : null}
          </div>
          <ul className="v-grid">
            {block.items.map((item) => (
              <li key={item.id} className="v-card v-card--text">
                {item.icon ? <span className="v-icon"><SymbolIcon name={item.icon} /></span> : null}
                <h3 className="v-h4">{item.title}</h3>
                <p>{item.text}</p>
                {item.ctaLabel && item.ctaHref ? (
                  <Action href={item.ctaHref} track={`Home card: ${item.title}`} className="v-link">
                    {item.ctaLabel}
                  </Action>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      );
    case 'why_split':
      return (
        <section className="v-sec" data-theme={block.theme}>
          <div className={block.mediaImage ? 'v-split' : 'v-split v-split--text'}>
            {block.mediaImage ? <img src={block.mediaImage} alt={block.mediaAlt} loading="lazy" decoding="async" /> : null}
            <div className="v-split__say">
              <h2 className="v-h2">{block.heading}</h2>
              {block.description ? <p className="v-lead">{block.description}</p> : null}
            </div>
            <ul className="v-checks">
              {block.bullets.map((bullet) => (
                <li key={bullet.id}>
                  <h3 className="v-h4">{bullet.title}</h3>
                  <p>{bullet.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      );
    case 'logo_cloud':
      return (
        <section className="v-names" data-theme={block.theme}>
          <h2>{block.heading}</h2>
          <ul>
            {block.logos.map((logo) => (
              <li key={logo.id}>{logo.name}</li>
            ))}
          </ul>
          <div className="v-btns">
            <Button label={block.primaryCtaLabel} href={block.primaryCtaHref} style="secondary" track="Home names" />
            <Button label={block.secondaryCtaLabel} href={block.secondaryCtaHref} style="ghost" track="Home names second" />
          </div>
        </section>
      );
    case 'primary_cta':
      return (
        <section className="v-cta" data-theme={block.theme}>
          <h2 className="v-h2">
            {block.heading} <em>{block.accentText}</em>
          </h2>
          {block.description ? <p className="v-lead">{block.description}</p> : null}
          <Button label={block.ctaLabel} href={block.ctaHref} style={block.ctaStyle} track="Home closing" />
        </section>
      );
  }
}

export function HomeBlockRenderer({ page }: { page: LandingPage }) {
  return (page.homeBlocks ?? []).filter((block) => block.enabled).map((block) => <Block key={block.id} block={block} />);
}
