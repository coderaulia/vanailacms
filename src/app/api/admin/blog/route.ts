import { NextResponse } from 'next/server';

import { assertAdminPermission, getAdminSession, logAdminAuditEvent } from '@/features/cms/adminAuth';
import { createBlogPost, queryBlogPosts } from '@/features/cms/contentStore';
import { revalidateBlogCache } from '@/features/cms/publicCache';
import { getViewCountsForPaths } from '@/features/cms/analyticsStore';
import { captureContentRevision } from '@/features/cms/contentRevisions';
import { hasAdminPermission } from '@/features/cms/adminPermissions';
import { publishStateChanged } from '@/features/cms/publicationState';
import { validateBlogPost } from '@/features/cms/validators';
import type { BlogPost } from '@/features/cms/types';

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const includeDrafts = searchParams.get('includeDrafts') === '1';
  const q = searchParams.get('q') ?? undefined;
  const status = (searchParams.get('status') ?? 'all') as 'all' | 'draft' | 'published';
  const category = searchParams.get('category') ?? undefined;
  const dateSort = (searchParams.get('dateSort') ?? 'newest') as 'newest' | 'oldest';
  const page = Number(searchParams.get('page') ?? '1');
  const pageSize = Number(searchParams.get('pageSize') ?? '10');

  const payload = await queryBlogPosts({
    includeDrafts,
    q,
    status,
    category,
    dateSort,
    page,
    pageSize
  });

  const paths = payload.posts.filter((p) => p.seo.slug).map((p) => `/blog/${p.seo.slug}`);
  const countsMap = await getViewCountsForPaths(paths).catch(() => new Map<string, number>());
  const viewCounts = Object.fromEntries(countsMap);

  return NextResponse.json({ ...payload, viewCounts });
}

export async function POST(request: Request) {
  const auth = await assertAdminPermission(request, 'content:edit');
  if ('error' in auth) return auth.error;

  const session = auth.session;

  const payload = (await request.json().catch(() => null)) as Partial<BlogPost> | null;
  const canPublish = hasAdminPermission(session.user.role, 'content:publish');
  if (!canPublish && publishStateChanged(null, payload ?? {})) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  // Cleaned like a later save, so the first save cannot store what an update would refuse.
  const cleaned = validateBlogPost({ ...payload, id: 'new', title: payload?.title?.trim() || 'Untitled post' });
  const post = await createBlogPost({
    ...cleaned,
    // Left out, these come from the writing settings.
    tags: payload?.tags && cleaned?.tags,
    status: canPublish ? payload?.status && cleaned?.status : 'draft'
  });

  try {
    if ((request.headers.get('x-cms-save-mode') ?? 'manual').trim().toLowerCase() !== 'autosave') {
      await captureContentRevision({
        entityType: 'blog_post',
        entityId: post.id,
        label: 'Created post',
        payload: post,
        userId: session.user.id,
        userDisplayName: session.user.displayName ?? null
      });
    }

    await logAdminAuditEvent(request, {
      action: 'blog.create',
      entityType: 'blog_post',
      entityId: post.id,
      userId: session.user.id,
      metadata: {
        title: post.title,
        slug: post.seo.slug,
        status: post.status
      }
    });
  } catch {
    // swallow audit log failures
  }

  revalidateBlogCache();
  return NextResponse.json({ post }, { status: 201 });
}
