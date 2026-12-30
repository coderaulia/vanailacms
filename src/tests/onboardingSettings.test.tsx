import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import AdminOnboardingPage from '@/app/admin/onboarding/page';
import { getDefaultContent } from '@/features/cms/defaultContent';

const csrfFetch = vi.fn();
vi.mock('@/lib/clientCsrf', () => ({ csrfFetch: (...args: unknown[]) => csrfFetch(...args) }));
vi.mock('@/components/AdminShell', () => ({
  AdminShell: ({ children }: { children: (user: unknown) => React.ReactNode }) => <>{children({})}</>
}));

describe('onboarding', () => {
  it('keeps the other settings when a step saves', async () => {
    const settings = structuredClone(getDefaultContent().settings);
    csrfFetch.mockImplementation(async () => ({ ok: true, json: async () => ({ settings: structuredClone(settings) }) }));
    render(<AdminOnboardingPage />);
    const name = screen.getByLabelText('Site Brand Name');
    await waitFor(() => expect(name).toHaveValue(settings.siteName));
    fireEvent.change(name, { target: { value: 'Acme Studio' } });
    fireEvent.click(screen.getByRole('button', { name: /save & continue/i }));

    await waitFor(() => expect(csrfFetch.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true));
    const [, init] = csrfFetch.mock.calls.find(([, options]) => options?.method === 'PUT')!;
    const sent = JSON.parse(init.body);
    expect(sent.general.siteName).toBe('Acme Studio');
    expect(sent.navigation).toEqual(settings.navigation);
    expect(sent.seo).toEqual(settings.seo);
  });
});
