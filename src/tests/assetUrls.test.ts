import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ mediaPublicBaseUrl: '', siteUrl: 'https://example.com' }));
vi.mock('@/services/env', () => ({ env }));

import { resolveStoredAssetUrl } from '@/features/cms/assetUrls';

const storage = 'https://storage.example.com/public/media';

describe('picture addresses', () => {
  beforeEach(() => {
    env.mediaPublicBaseUrl = `${storage}/`;
  });

  it('loads uploads from the storage', () => {
    expect(resolveStoredAssetUrl('/media/2026/05/logo.png')).toBe(`${storage}/media/2026/05/logo.png`);
    expect(resolveStoredAssetUrl(`${storage}/media/2026/05/logo.png`)).toBe(`${storage}/media/2026/05/logo.png`);
  });

  it('loads pictures that ship with the site from the site', () => {
    expect(resolveStoredAssetUrl('/portfolio/cover.jpg')).toBe('/portfolio/cover.jpg');
    expect(resolveStoredAssetUrl(`${storage}/portfolio/shop/front.jpeg`)).toBe('/portfolio/shop/front.jpeg');
    expect(resolveStoredAssetUrl('/blog/cover.jpg')).toBe('/blog/cover.jpg');
  });

  it('changes nothing without a storage address', () => {
    env.mediaPublicBaseUrl = '';
    expect(resolveStoredAssetUrl('/media/logo.png')).toBe('/media/logo.png');
  });
});
