import React from 'react';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { HomeBlockRenderer } from '@/components/site/HomeBlocks';
import type { LandingPage } from '@/features/cms/types';

import messages from '../../messages/en.json';

vi.mock('@/i18n/navigation', () => ({ Link: (props: React.ComponentProps<'a'>) => <a {...props} /> }));

describe('HomeBlockRenderer', () => {
  it('renders enabled blocks only in configured order', () => {
    const page: LandingPage = {
      id: 'home',
      title: 'Home',
      navLabel: 'Home',
      published: true,
      seo: {
        metaTitle: 'Home',
        metaDescription: 'desc',
        slug: '',
        canonical: '',
        socialImage: '',
        noIndex: false
      },
      sections: [],
      homeBlocks: [
        {
          id: 'hero-1',
          type: 'hero',
          enabled: true,
          theme: 'light',
          badge: 'Badge',
          titlePrimary: 'Enabled title',
          titleAccent: 'Accent',
          description: 'Desc',
          primaryCtaLabel: 'CTA',
          primaryCtaHref: '/contact',
          primaryCtaStyle: 'primary',
          secondaryCtaLabel: 'CTA 2',
          secondaryCtaHref: '/services',
          secondaryCtaStyle: 'secondary'
        },
        {
          id: 'cta-1',
          type: 'primary_cta',
          enabled: false,
          theme: 'dark',
          heading: 'Hidden heading',
          accentText: 'Hidden accent',
          description: 'Hidden description',
          ctaLabel: 'Hidden CTA',
          ctaHref: '/contact',
          ctaStyle: 'primary'
        }
      ],
      updatedAt: new Date().toISOString()
    };

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <HomeBlockRenderer page={page} />
      </NextIntlClientProvider>
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Enabled title Accent');
    expect(screen.queryByText('Hidden heading')).not.toBeInTheDocument();
  });
});
