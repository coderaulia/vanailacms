import { NextResponse } from 'next/server';

import { assertAdminRequest } from '@/features/cms/adminAuth';
import { getPages } from '@/features/cms/contentStore';
import { serviceDetailPageIds } from '@/features/cms/servicePages';
import { getViewCountsForPaths } from '@/features/cms/analyticsStore';

export async function GET(request: Request) {
  const auth = await assertAdminRequest(request);
  if (auth instanceof NextResponse) return auth;

  const pages = await getPages();
  const ordered = ['home', 'about', 'services', ...serviceDetailPageIds, 'contact', 'privacy-policy', 'terms']
    .map((id) => pages[id as keyof typeof pages])
    .filter(Boolean);
  const pagePaths = ordered.map((p) => (p.id === 'home' ? '/' : `/${p.seo.slug || p.id}`));
  const countsMap = await getViewCountsForPaths(pagePaths).catch(() => new Map<string, number>());
  const viewCounts = Object.fromEntries(countsMap);

  return NextResponse.json({ pages: ordered, viewCounts });
}

