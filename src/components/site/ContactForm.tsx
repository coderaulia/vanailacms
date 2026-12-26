'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';

import { siteProfile } from '@/config/site-profile';
import { trackClientAnalyticsEvent } from '@/lib/analyticsClient';
import { csrfFetch } from '@/lib/clientCsrf';

type Status = 'idle' | 'sending' | 'sent' | 'errorSend' | 'errorTooMany' | 'errorUnavailable';

const errorFor = (status: number): Status => {
  if (status === 429) return 'errorTooMany';
  return status === 503 ? 'errorUnavailable' : 'errorSend';
};

// The form is taller than the thank-you card, so bring the card into view on phones.
const focusOnMount = (element: HTMLElement | null) => element?.focus();

/** Sends to /api/contact; messages show in the admin under Contact Leads. /contact?topic=Web+development picks a topic. */
export function ContactForm() {
  const t = useTranslations('contact');
  const wanted = useSearchParams().get('topic');
  const topics: readonly string[] = siteProfile.contactTopics;
  const [status, setStatus] = useState<Status>('idle');
  const [sentTo, setSentTo] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setStatus('sending');
    try {
      const response = await csrfFetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields)
      });
      if (!response.ok) {
        setStatus(errorFor(response.status));
        return;
      }
      setSentTo(fields.email);
      setStatus('sent');
      void trackClientAnalyticsEvent('contact_submit', fields.serviceCategory);
    } catch {
      setStatus('errorSend');
    }
  };

  if (status === 'sent') {
    return (
      <div className="v-card v-card--text" role="status" tabIndex={-1} ref={focusOnMount}>
        <h2 className="v-h3">{t('sentTitle')}</h2>
        <p>{t('sentText', { email: sentTo })}</p>
      </div>
    );
  }

  return (
    <form className="v-card v-form" onSubmit={handleSubmit}>
      <label>
        {t('name')}
        <input className="v-input" name="name" autoComplete="name" required maxLength={120} />
      </label>
      <label>
        {t('email')}
        <input className="v-input" type="email" name="email" autoComplete="email" required maxLength={254} />
      </label>
      <label>
        {t('company')}
        <input className="v-input" name="company" autoComplete="organization" maxLength={160} />
      </label>
      <label>
        {t('topic')}
        <select className="v-input" name="serviceCategory" required defaultValue={wanted && topics.includes(wanted) ? wanted : ''}>
          <option value="" disabled>{t('topicChoose')}</option>
          {topics.map((topic) => (
            <option key={topic} value={topic}>{t.has(`topics.${topic}`) ? t(`topics.${topic}`) : topic}</option>
          ))}
        </select>
      </label>
      <label className="v-form__wide">
        {t('message')}
        <textarea className="v-input" name="projectOverview" rows={6} required maxLength={5000} />
      </label>
      {status.startsWith('error') ? <p className="v-form__wide v-error" role="alert">{t(status)}</p> : null}
      <button type="submit" className="v-btn v-form__wide" disabled={status === 'sending'}>
        {status === 'sending' ? t('sending') : t('send')}
      </button>
    </form>
  );
}
