/**
 * Pages with a design of their own, written as a React component.
 *
 * Add one entry here to:
 *   1. Create its row in the database on the next start, so its search texts can be edited in the admin
 *   2. Serve it at /<slug>
 *
 * Example:
 *   {
 *     id: 'pricing',
 *     slug: 'pricing',
 *     title: 'Pricing',
 *     navLabel: 'Pricing',
 *     seo: { metaTitle: 'Pricing', metaDescription: '…', socialImage: '', noIndex: false, keywords: [] },
 *     loadView: () => import('@/components/site/PricingView').then((m) => m.PricingView)
 *   }
 */
import type { SeoFields } from '@/features/cms/types';

export type CustomPageEntry = {
  id: string;
  slug: string;
  title: string;
  navLabel: string;
  seo: Omit<SeoFields, 'slug' | 'canonical'>;
  loadView: () => Promise<React.ComponentType>;
};

export const customPageRegistry: CustomPageEntry[] = [];
