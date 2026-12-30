import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

import { hasAdminPermission } from '@/features/cms/adminPermissions';
import { getDefaultContent } from '@/features/cms/defaultContent';
import type { AdminPermission, AdminRole } from '@/features/cms/types';

let role: AdminRole = 'editor';
const store = vi.hoisted(() => ({
  getBlogPostById: vi.fn(),
  updateBlogPost: vi.fn(),
  createBlogPost: vi.fn(),
  getPortfolioProjectById: vi.fn(),
  updatePortfolioProject: vi.fn(),
  createPortfolioProject: vi.fn(),
  getPageById: vi.fn()
}));
const revisions = vi.hoisted(() => ({
  captureContentRevision: vi.fn(),
  getContentRevision: vi.fn(),
  restoreContentRevision: vi.fn()
}));

vi.mock('@/features/cms/contentStore', () => store);
vi.mock('@/features/cms/contentRevisions', () => revisions);
vi.mock('@/features/cms/publicCache', () => ({ revalidateBlogCache: vi.fn(), revalidatePublicCmsCache: vi.fn() }));
vi.mock('@/features/cms/adminAuth', () => ({
  logAdminAuditEvent: vi.fn(),
  assertAdminPermission: async (_request: Request, permission: AdminPermission) =>
    hasAdminPermission(role, permission)
      ? { session: { user: { id: 'u1', role, displayName: 'User' } } }
      : { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
}));

const content = getDefaultContent();
const post = { ...content.blogPosts[0], status: 'draft' as const, publishedAt: null };
const project = { ...content.portfolioProjects[0], status: 'draft' as const, publishedAt: null };
const request = (body: unknown = {}) =>
  new Request('http://localhost/api', { method: 'POST', body: JSON.stringify(body) });
const context = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  role = 'editor';
  store.getBlogPostById.mockResolvedValue(post);
  store.getPortfolioProjectById.mockResolvedValue(project);
  store.updateBlogPost.mockImplementation(async (_id, value) => value);
  store.updatePortfolioProject.mockImplementation(async (_id, value) => value);
  store.createBlogPost.mockImplementation(async (value) => ({ ...post, ...value }));
  store.createPortfolioProject.mockImplementation(async (value) => ({ ...project, ...value }));
});

describe('publishing needs the publish permission', () => {
  it('stops an editor from publishing or scheduling through a save', async () => {
    const blog = await import('@/app/api/admin/blog/[id]/route');
    const portfolio = await import('@/app/api/admin/portfolio/[id]/route');

    expect((await blog.PUT(request({ ...post, status: 'published' }), context(post.id))).status).toBe(403);
    expect(
      (await blog.PUT(request({ ...post, scheduledPublishAt: '2020-01-01T00:00:00.000Z' }), context(post.id))).status
    ).toBe(403);
    expect((await portfolio.PUT(request({ ...project, status: 'published' }), context(project.id))).status).toBe(403);
    expect(store.updateBlogPost).not.toHaveBeenCalled();
    expect(store.updatePortfolioProject).not.toHaveBeenCalled();
  });

  it('lets an editor save content, and an admin publish', async () => {
    const blog = await import('@/app/api/admin/blog/[id]/route');
    expect((await blog.PUT(request({ ...post, title: 'New' }), context(post.id))).status).toBe(200);
    role = 'admin';
    expect((await blog.PUT(request({ ...post, status: 'published' }), context(post.id))).status).toBe(200);
  });

  it('stops an editor from creating published content', async () => {
    const blog = await import('@/app/api/admin/blog/route');
    const portfolio = await import('@/app/api/admin/portfolio/route');
    expect((await blog.POST(request({ title: 'A', status: 'published' }))).status).toBe(403);
    expect((await portfolio.POST(request({ title: 'A', status: 'published' }))).status).toBe(403);
    expect((await blog.POST(request({ title: 'A' }))).status).toBe(201);
    expect(store.createBlogPost).toHaveBeenCalledWith(expect.objectContaining({ title: 'A', status: 'draft' }));
  });

  it('keeps the content of a new post and cleans it the same way as an update', async () => {
    const blog = await import('@/app/api/admin/blog/route');
    await blog.POST(request({ title: 'A', content: 'Text', tags: ['seo'], coverImage: 'javascript:alert(1)' }));
    expect(store.createBlogPost).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'A', content: 'Text', tags: ['seo'], coverImage: '' })
    );
    await blog.POST(request({ title: 'B' }));
    expect(store.createBlogPost.mock.lastCall?.[0].tags).toBeUndefined();
  });

  it('cleans a new project the same way as an update', async () => {
    const portfolio = await import('@/app/api/admin/portfolio/route');
    await portfolio.POST(request({ title: 'A', projectUrl: 'javascript:alert(1)', tags: ['Next JS'] }));
    expect(store.createPortfolioProject).toHaveBeenCalledWith(
      expect.objectContaining({ projectUrl: '', tags: ['next-js'], status: 'draft' })
    );
  });

  it('stops an editor from publishing by restoring a published version', async () => {
    const restore = await import('@/app/api/admin/revisions/[id]/restore/route');
    revisions.getContentRevision.mockResolvedValue({
      entityType: 'blog_post',
      entityId: post.id,
      payload: { ...post, status: 'published' }
    });
    expect((await restore.POST(request(), context('r1'))).status).toBe(403);
    expect(revisions.restoreContentRevision).not.toHaveBeenCalled();
  });
});
