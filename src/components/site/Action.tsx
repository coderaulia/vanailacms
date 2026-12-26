import type { ComponentProps } from 'react';

import { Link } from '@/i18n/navigation';

type ActionProps = Omit<ComponentProps<'a'>, 'href' | 'ref'> & {
  href: string;
  /** Name shown under "CTA clicks" in the admin's Analytics. */
  track?: string;
};

/** Every link on the site: inside links keep the language, outside links open in a new tab. */
export function Action({ href, track, children, ...props }: ActionProps) {
  const tracking = track ? { 'data-analytics-event': 'cta_click', 'data-analytics-label': track } : {};
  if (href.startsWith('/')) {
    return (
      <Link href={href} {...tracking} {...props}>
        {children}
      </Link>
    );
  }
  const outside = /^https?:/.test(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  return (
    <a href={href} {...outside} {...tracking} {...props}>
      {children}
    </a>
  );
}
