import React, { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CommaListInput } from '@/components/forms/CommaListInput';
import { PageEditorForm } from '@/components/forms/PageEditorForm';
import { getDefaultContent } from '@/features/cms/defaultContent';
import { fromDatetimeLocalValue, toDatetimeLocalValue } from '@/features/cms/editorSchedule';
import { validatePageEditor, validatePortfolioEditor } from '@/features/cms/editorValidation';
import { publishStateChanged } from '@/features/cms/publicationState';
import type { LandingPage } from '@/features/cms/types';

const csrfFetch = vi.fn();
vi.mock('@/lib/clientCsrf', () => ({ csrfFetch: (...args: unknown[]) => csrfFetch(...args) }));

const about = () => structuredClone(getDefaultContent().pages.about);
const json = (body: unknown) => ({ ok: true, json: async () => body }) as Response;

afterEach(() => vi.unstubAllEnvs());

function Keywords() {
  const [value, setValue] = useState<string[]>([]);
  return (
    <>
      <CommaListInput value={value} onChange={setValue} />
      <button type="button" onClick={() => setValue(['reset'])}>Outside change</button>
      <output>{value.join('|')}</output>
    </>
  );
}

describe('CommaListInput', () => {
  it('lets a comma and a space be typed, and follows changes from outside', () => {
    render(<Keywords />);
    const input = screen.getByRole('textbox');
    for (const text of ['web', 'web ', 'web design', 'web design,', 'web design, ']) {
      fireEvent.change(input, { target: { value: text } });
      expect(input).toHaveValue(text);
    }
    fireEvent.change(input, { target: { value: 'web design, Small Business' } });
    expect(screen.getByRole('status')).toHaveTextContent('web design|small business');
    fireEvent.click(screen.getByRole('button'));
    expect(input).toHaveValue('reset');
  });
});

describe('schedule fields', () => {
  it('shows and stores the time of the person using the admin', () => {
    vi.stubEnv('TZ', 'Asia/Jakarta');
    expect(fromDatetimeLocalValue('2030-01-01T09:00')).toBe('2030-01-01T02:00:00.000Z');
    expect(toDatetimeLocalValue('2030-01-01 02:00:00+00')).toBe('2030-01-01T09:00');
  });

  it('does not see a change when the database writes the same moment differently', () => {
    const stored = { published: true, scheduledUnpublishAt: '2030-01-01 02:00:00+00' };
    const sent = { published: true, scheduledUnpublishAt: '2030-01-01T02:00:00.000Z' };
    expect(publishStateChanged(stored, sent)).toBe(false);
    expect(publishStateChanged(stored, { ...sent, scheduledUnpublishAt: '2030-01-02T02:00:00.000Z' })).toBe(true);
  });
});

describe('addresses the server would empty', () => {
  it('are reported on their own field', () => {
    const page = about();
    page.sections[0].ctaHref = 'www.example.com';
    page.seo.canonical = '/about';
    expect(validatePageEditor(page).map((issue) => issue.path)).toEqual(['seo.canonical', 'sections.0.ctaHref']);

    const home = structuredClone(getDefaultContent().pages.home);
    expect(validatePageEditor(home)).toEqual([]);
    const hero = home.homeBlocks!.find((block) => block.type === 'hero')!;
    Object.assign(hero, { enabled: false, secondaryCtaHref: 'contact' });
    expect(validatePageEditor(home).map((issue) => issue.path)).toEqual([expect.stringMatching(/secondaryCtaHref$/)]);

    const project = structuredClone(getDefaultContent().portfolioProjects[0]);
    project.projectUrl = 'example.com';
    project.seo.slug = 'a/b';
    expect(validatePortfolioEditor(project).map((issue) => issue.path)).toEqual(['projectUrl', 'seo.slug']);
  });
});

describe('page sections', () => {
  it('gives an added section an id that is not taken', () => {
    csrfFetch.mockResolvedValue(json({ revisions: [] }));
    const page = about();
    page.sections = page.sections.slice(0, 2).map((section, index) => ({ ...section, id: `section-${index + 1}` }));
    render(<PageEditorForm initialPage={page} />);
    const add = screen.getByRole('button', { name: 'Add section' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
    fireEvent.click(add);
    fireEvent.click(add);
    const ids = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent).filter((t) => /section-/.test(t ?? ''));
    expect(new Set(ids.map((t) => t!.split('. ')[1])).size).toBe(3);
  });

  it('says when the server had to change the address', async () => {
    csrfFetch.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method !== 'PUT') return json({ revisions: [] });
      const sent = JSON.parse(String(init.body)) as LandingPage;
      return json({ page: { ...sent, seo: { ...sent.seo, slug: `${sent.seo.slug}-about` } } });
    });
    render(<PageEditorForm initialPage={about()} />);
    fireEvent.change(screen.getByPlaceholderText('e.g. services'), { target: { value: 'contact' } });
    fireEvent.click(screen.getByRole('button', { name: /save page/i }));
    await waitFor(() => expect(screen.getByText(/so it is now "contact-about"/)).toBeInTheDocument());
  });
});
