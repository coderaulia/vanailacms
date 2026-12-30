import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getTableName } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';

import { restoreTrashItem, trashBlogPost, TrashUnavailableError } from '@/features/cms/contentTrash';
import { getDefaultContent } from '@/features/cms/defaultContent';
import { isEmptyDraftPost, isEmptyDraftProject } from '@/features/cms/storeShared';

// A stand-in for the database: each table answers with the rows set for it, and writes are recorded.
const db = vi.hoisted(() => ({
  rows: {} as Record<string, unknown[]>,
  inserted: {} as Record<string, unknown>,
  deleted: [] as string[],
  updated: [] as string[],
  missing: ''
}));

vi.mock('@/db/client', () => {
  const query = (result: () => unknown[]) => {
    const chain = {
      from: (table: PgTable) => query(() => db.rows[getTableName(table)] ?? []),
      innerJoin: () => chain,
      where: () => chain,
      for: () => chain,
      then: (resolve: (value: unknown[]) => unknown) => Promise.resolve(result()).then(resolve)
    };
    return chain;
  };
  const client = {
    select: () => query(() => []),
    insert: (table: PgTable) => ({
      values: (value: unknown) => {
        const name = getTableName(table);
        const run = async () => {
          // What drizzle throws: the Postgres code is on the cause.
          if (name === db.missing) throw Object.assign(new Error('Failed query'), { cause: { code: '42P01' } });
          db.inserted[name] = value;
        };
        return {
          onConflictDoUpdate: run,
          onConflictDoNothing: run,
          then: (resolve: () => unknown, reject: (error: unknown) => unknown) => run().then(resolve, reject)
        };
      }
    }),
    update: (table: PgTable) => ({
      set: () => ({ where: async () => void db.updated.push(getTableName(table)) })
    }),
    delete: (table: PgTable) => ({
      where: async () => void db.deleted.push(getTableName(table))
    }),
    transaction: (task: (tx: unknown) => unknown) => task(client)
  };
  return { getDb: () => client };
});

const post = getDefaultContent().blogPosts[0];
const row = {
  ...post,
  slug: 'hello',
  seo: { ...post.seo, slug: 'hello' },
  status: 'published' as const,
  publishedAt: '2026-01-02 03:04:05+00',
  scheduledPublishAt: '2027-01-01 00:00:00+00',
  scheduledUnpublishAt: '2027-02-01 00:00:00+00',
  tags: ['news', 'gone']
};
const trashed = {
  id: 't1',
  entityType: 'blog_post',
  entityId: row.id,
  title: row.title,
  payload: {
    ...row,
    trashLinks: [
      { categoryId: 'c1', slug: 'news', createdAt: '2026-01-01' },
      { categoryId: 'c2', slug: 'gone', createdAt: '2026-01-01' }
    ]
  }
};

beforeEach(() => {
  db.rows = {};
  db.inserted = {};
  db.deleted = [];
  db.updated = [];
  db.missing = '';
});

describe('trash', () => {
  it('does not delete when the trash table is missing', async () => {
    db.rows.blog_posts = [row];
    db.missing = 'content_trash';
    await expect(trashBlogPost(row.id, 'Ann')).rejects.toThrow(TrashUnavailableError);
    expect(db.deleted).toEqual([]);
  });

  it('keeps the whole row, then removes the post and its links', async () => {
    db.rows.blog_posts = [row];
    db.rows.post_categories = trashed.payload.trashLinks;
    expect(await trashBlogPost(row.id, 'Ann')).toBe(true);
    expect(db.inserted.content_trash).toMatchObject({ deletedBy: 'Ann', payload: trashed.payload });
    expect(db.deleted.slice(0, 2)).toEqual(['post_categories', 'blog_posts']);
  });

  it('restores as a draft with the schedule cleared and the published date kept', async () => {
    db.rows.content_trash = [trashed];
    db.rows.categories = [{ id: 'c1', slug: 'updates' }];
    const item = await restoreTrashItem('t1');
    expect(item?.slug).toBe('hello');
    expect(db.inserted.blog_posts).toMatchObject({
      id: row.id,
      status: 'draft',
      scheduledPublishAt: null,
      scheduledUnpublishAt: null,
      publishedAt: row.publishedAt,
      // One category was renamed meanwhile, the other deleted.
      tags: ['updates']
    });
    expect(db.inserted.post_categories).toEqual([{ postId: row.id, categoryId: 'c1', createdAt: '2026-01-01' }]);
    expect(db.deleted).toEqual(['content_trash']);
  });

  it('uses a free address when the old one was taken', async () => {
    db.rows.content_trash = [trashed];
    db.rows.blog_posts = [{ id: 'other', slug: 'hello' }];
    const item = await restoreTrashItem('t1');
    expect(item).toMatchObject({ slug: 'hello-2', previousSlug: 'hello' });
    expect(db.inserted.blog_posts).toMatchObject({ slug: 'hello-2', seo: { slug: 'hello-2' } });
    expect(db.updated).toEqual(['cms_content_revisions']);
  });
});

describe('empty drafts', () => {
  it('only matches a draft that was never filled in', () => {
    const empty = {
      ...post,
      status: 'draft' as const,
      title: 'Untitled post',
      excerpt: '',
      content: '<p><br></p>',
      coverImage: '',
      seo: { ...post.seo, metaDescription: '' }
    };
    expect(isEmptyDraftPost(empty)).toBe(true);
    expect(isEmptyDraftPost({ ...empty, content: 'Some text' })).toBe(false);
    expect(isEmptyDraftPost({ ...empty, title: 'My post' })).toBe(false);
    expect(isEmptyDraftPost({ ...empty, status: 'published' })).toBe(false);
    expect(isEmptyDraftProject(getDefaultContent().portfolioProjects[0])).toBe(false);
  });
});
