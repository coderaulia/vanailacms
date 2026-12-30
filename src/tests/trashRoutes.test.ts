import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

import { hasAdminPermission } from '@/features/cms/adminPermissions';
import { TrashUnavailableError } from '@/features/cms/contentTrash';
import { getDefaultContent } from '@/features/cms/defaultContent';
import type { AdminPermission, AdminRole } from '@/features/cms/types';

let role: AdminRole = 'admin';
const content = vi.hoisted(() => ({
  getBlogPostById: vi.fn(),
  deleteBlogPost: vi.fn(),
  getPortfolioProjectById: vi.fn(),
  deletePortfolioProject: vi.fn()
}));
const trash = vi.hoisted(() => ({
  listTrash: vi.fn(),
  restoreTrashItem: vi.fn(),
  deleteTrashItem: vi.fn(),
  emptyTrash: vi.fn()
}));

vi.mock('@/features/cms/contentStore', () => content);
vi.mock('@/features/cms/contentTrash', async (original) => ({ ...(await original<object>()), ...trash }));
vi.mock('@/features/cms/publicCache', () => ({ revalidateBlogCache: vi.fn(), revalidatePublicCmsCache: vi.fn() }));
vi.mock('@/features/cms/adminAuth', () => ({
  logAdminAuditEvent: vi.fn(),
  assertAdminPermission: async (_request: Request, permission: AdminPermission) =>
    hasAdminPermission(role, permission)
      ? { session: { user: { id: 'u1', role, displayName: 'User' } } }
      : { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
}));

const post = getDefaultContent().blogPosts[0];
const request = () => new Request('http://localhost/api/admin/trash', { method: 'POST' });
const context = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  role = 'admin';
  content.getBlogPostById.mockResolvedValue(post);
  content.deleteBlogPost.mockResolvedValue(true);
});

describe('trash permissions', () => {
  it('lets an editor neither delete nor use the trash', async () => {
    role = 'editor';
    const blog = await import('@/app/api/admin/blog/[id]/route');
    const all = await import('@/app/api/admin/trash/route');
    const one = await import('@/app/api/admin/trash/[id]/route');
    const restore = await import('@/app/api/admin/trash/[id]/restore/route');

    for (const response of [
      await blog.DELETE(request(), context(post.id)),
      await all.GET(request()),
      await all.DELETE(request()),
      await one.DELETE(request(), context('t1')),
      await restore.POST(request(), context('t1'))
    ]) {
      expect(response.status).toBe(403);
    }
    expect(content.deleteBlogPost).not.toHaveBeenCalled();
    for (const fn of Object.values(trash)) expect(fn).not.toHaveBeenCalled();
  });

  it('records who deleted, and says when the migration is missing', async () => {
    const blog = await import('@/app/api/admin/blog/[id]/route');
    expect((await blog.DELETE(request(), context(post.id))).status).toBe(200);
    expect(content.deleteBlogPost).toHaveBeenCalledWith(post.id, 'User');

    content.deleteBlogPost.mockRejectedValue(new TrashUnavailableError());
    const response = await blog.DELETE(request(), context(post.id));
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain('npm run db:migrate');
  });

  it('rejects a bad id and reports an item that is gone', async () => {
    const restore = await import('@/app/api/admin/trash/[id]/restore/route');
    expect((await restore.POST(request(), context('a b'))).status).toBe(400);
    trash.restoreTrashItem.mockResolvedValue(null);
    expect((await restore.POST(request(), context('t1'))).status).toBe(404);
  });
});
