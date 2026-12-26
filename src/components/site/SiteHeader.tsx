'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { LanguageToggle } from '@/components/LanguageToggle';
import type { NavigationLink } from '@/features/cms/types';
import { Link, usePathname } from '@/i18n/navigation';

import { Action } from './Action';
import { SiteLogo } from './SiteLogo';

type SiteHeaderProps = {
  siteName: string;
  logo: string;
  links: NavigationLink[];
  cta: { label: string; href: string };
};

const childrenOf = (link: NavigationLink) => (link.children ?? []).filter((child) => child.enabled !== false);

export function SiteHeader({ siteName, logo, links, cta }: SiteHeaderProps) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const [stuck, setStuck] = useState(false);
  // Menus remember the page they were opened on, so following a link closes them.
  const [open, setOpen] = useState<{ page: string; menu: string } | null>(null);
  const openMenu = open?.page === pathname ? open.menu : '';
  const sheetOpen = openMenu === 'sheet';
  const headerRef = useRef<HTMLElement>(null);
  const toggle = (menu: string) => setOpen(openMenu === menu ? null : { page: pathname, menu });

  useEffect(() => {
    const onScroll = () => setStuck(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpen(null);
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close();
    const onLeave = (event: Event) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onLeave);
    document.addEventListener('focusin', onLeave);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onLeave);
      document.removeEventListener('focusin', onLeave);
    };
  }, [openMenu]);

  const item = (link: NavigationLink) => (
    <Link key={link.id} href={link.href} aria-current={pathname === link.href ? 'page' : undefined}>
      {link.label}
    </Link>
  );

  return (
    <header ref={headerRef} className={`v-header${stuck || sheetOpen ? ' is-solid' : ''}`}>
      <SiteLogo siteName={siteName} logo={logo} />

      <nav className={`v-nav${sheetOpen ? ' is-open' : ''}`} id="site-menu" aria-label={t('main')}>
        {links.map((link) => {
          const children = childrenOf(link);
          if (children.length === 0) return item(link);
          return (
            <div key={link.id} className="v-menu">
              <button type="button" aria-expanded={openMenu === link.id} onClick={() => toggle(link.id)}>
                {link.label}
                <svg width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true">
                  <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <div className="v-menu__panel" hidden={!sheetOpen && openMenu !== link.id}>
                {/* The menu name is a button, so its own page is listed first unless the menu already has it. */}
                {link.href.startsWith('/') && !children.some((child) => child.href === link.href)
                  ? item({ ...link, id: `${link.id}-page` })
                  : null}
                {children.map(item)}
              </div>
            </div>
          );
        })}
        <LanguageToggle />
      </nav>

      <div className="v-header__end">
        <LanguageToggle />
        {cta.label && cta.href ? (
          <Action href={cta.href} track="Header CTA" className="v-btn v-btn--small">
            {cta.label}
          </Action>
        ) : null}
        <button
          type="button"
          className="v-burger"
          aria-controls="site-menu"
          aria-expanded={sheetOpen}
          aria-label={sheetOpen ? t('closeMenu') : t('openMenu')}
          onClick={() => toggle('sheet')}
        >
          <svg width="22" height="16" viewBox="0 0 22 16" fill="none" aria-hidden="true">
            <path d={sheetOpen ? 'M4 1l14 14M18 1L4 15' : 'M1 2h20M1 8h20M1 14h20'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </header>
  );
}
