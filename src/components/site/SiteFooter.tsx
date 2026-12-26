import { useTranslations } from 'next-intl';

import type { NavigationLink, SiteSettings } from '@/features/cms/types';

import { Action } from './Action';
import { SiteLogo } from './SiteLogo';

export function SiteFooter({ settings }: { settings: SiteSettings }) {
  const t = useTranslations('footer');
  const { branding, contact, general, navigation, social } = settings;

  const groups = [
    { title: t('pages'), links: navigation.footerNavigatorLinks },
    { title: t('services'), links: navigation.footerServiceLinks }
  ].map(({ title, links }) => ({ title, links: links.filter((link: NavigationLink) => link.enabled) }));

  const talk = [
    { href: contact.emailHref || social.emailHref, label: contact.emailValue || t('email') },
    { href: contact.whatsappHref, label: 'WhatsApp' },
    { href: contact.instagramHref || social.instagramHref, label: 'Instagram' }
  ].filter((link) => link.href);

  return (
    <footer className="v-footer">
      <div className="v-footer__grid">
        <div>
          <SiteLogo siteName={general.siteName} logo={branding.footerLogo || branding.headerLogo || settings.organizationLogo} />
          {branding.footerTagline ? <p>{branding.footerTagline}</p> : null}
        </div>
        {groups.map(({ title, links }) =>
          links.length > 0 ? (
            <nav key={title} aria-label={title}>
              <h2>{title}</h2>
              {links.map((link) => (
                <Action key={link.id} href={link.href}>
                  {link.label}
                </Action>
              ))}
            </nav>
          ) : null
        )}
        {talk.length > 0 ? (
          <div>
            <h2>{t('contact')}</h2>
            {talk.map((link) => (
              <Action key={link.label} href={link.href}>
                {link.label}
              </Action>
            ))}
          </div>
        ) : null}
      </div>
      <div className="v-footer__end">
        <span>{branding.copyrightText.trim() || `© ${new Date().getFullYear()} ${general.siteName}`}</span>
        <nav aria-label={t('legal')}>
          <Action href="/privacy-policy">{t('privacy')}</Action>
          <Action href="/terms">{t('terms')}</Action>
        </nav>
      </div>
    </footer>
  );
}
