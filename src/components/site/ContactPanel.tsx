import { useTranslations } from 'next-intl';
import { Suspense } from 'react';

import type { ContactSettings } from '@/features/cms/types';

import { Action } from './Action';
import { ContactForm } from './ContactForm';

/** The contact form next to the details from Settings → General. Empty details are left out. */
export function ContactPanel({ contact }: { contact: ContactSettings }) {
  const t = useTranslations('contact');
  const channels = [
    { label: contact.emailLabel || t('email'), value: contact.emailValue, href: contact.emailHref },
    { label: contact.whatsappLabel || 'WhatsApp', value: contact.whatsappValue, href: contact.whatsappHref },
    { label: contact.instagramLabel || 'Instagram', value: contact.instagramValue, href: contact.instagramHref }
  ].filter((channel) => channel.value && channel.href);
  const address = [contact.companyName, contact.addressLine1, contact.addressLine2].filter(Boolean);

  return (
    <section className="v-sec">
      <div className="v-contact">
        <Suspense fallback={null}>
          <ContactForm />
        </Suspense>
        <div className="v-contact__side">
          {channels.map((channel) => (
            <div key={channel.label}>
              <h2 className="v-h4">{channel.label}</h2>
              <Action href={channel.href} track={`Contact: ${channel.label}`} className="v-link">
                {channel.value}
              </Action>
            </div>
          ))}
          {contact.addressLine1 || contact.addressLine2 ? (
            <div>
              <h2 className="v-h4">{t('address')}</h2>
              <address>
                {address.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </address>
            </div>
          ) : null}
          {contact.globalReachText ? (
            <div>
              <h2 className="v-h4">{contact.globalReachLabel}</h2>
              <p>{contact.globalReachText}</p>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
