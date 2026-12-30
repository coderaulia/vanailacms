import { and, asc, desc, eq, inArray, lt, sql } from 'drizzle-orm';

import { getDb } from '@/db/client';
import {
  blogPostsTable,
  categoriesTable,
  cmsContentRevisionsTable,
  contentTrashTable,
  portfolioProjectTagsTable,
  portfolioProjectsTable,
  portfolioTagsTable,
  postCategoriesTable
} from '@/db/schema';
import { env } from '@/services/env';

import { resolveBlogPostAssetUrls, resolvePortfolioProjectAssetUrls } from './assetUrls';
import { nowIso, uniquePortfolioSlug, uniquePostSlug } from './storeShared';
import type { BlogPost, PortfolioProject } from './types';

export const TRASH_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type TrashEntityType = 'blog_post' | 'portfolio_project';

export type TrashListItem = {
  id: string;
  type: TrashEntityType;
  title: string;
  deletedBy: string;
  deletedAt: string;
  daysLeft: number;
};

export type RestoredTrashItem = {
  type: TrashEntityType;
  entityId: string;
  title: string;
  slug: string;
  previousSlug: string;
};

// The payload is the database row as it was, plus the links that live in other tables.
type TrashedPost = typeof blogPostsTable.$inferSelect & {
  trashLinks: Array<{ categoryId: string; slug: string; createdAt: string }>;
};
type TrashedProject = typeof portfolioProjectsTable.$inferSelect & {
  trashLinks: Array<{ name: string; slug: string; createdAt: string }>;
};

export class TrashUnavailableError extends Error {
  constructor() {
    super('The Trash is not set up yet, so nothing was deleted. Run npm run db:migrate, then try again.');
  }
}

export class TrashConflictError extends Error {
  constructor() {
    super('An item with the same id exists again, so this copy cannot be restored.');
  }
}

function extractErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const record = error as { code?: unknown; cause?: unknown };
  if (typeof record.code === 'string') return record.code;
  if (record.cause) return extractErrorCode(record.cause);
  return undefined;
}

async function needsTrashTable<T>(task: () => Promise<T>): Promise<T> {
  try {
    return await task();
  } catch (error) {
    if (extractErrorCode(error) === '42P01') throw new TrashUnavailableError();
    throw error;
  }
}

export async function purgeExpiredTrash() {
  const cutoff = new Date(Date.now() - TRASH_DAYS * DAY_MS).toISOString();
  await getDb().delete(contentTrashTable).where(lt(contentTrashTable.deletedAt, cutoff));
}

function trashValues(
  entityType: TrashEntityType,
  row: { id: string; title: string },
  payload: TrashedPost | TrashedProject,
  deletedBy: string
) {
  return {
    id: crypto.randomUUID(),
    entityType,
    entityId: row.id,
    title: row.title,
    payload: payload as unknown as BlogPost | PortfolioProject,
    deletedBy,
    deletedAt: nowIso()
  };
}

const trashTarget = [contentTrashTable.entityType, contentTrashTable.entityId];

/** Moves a post to the trash in one transaction: it is never lost, and never in both places. */
export async function trashBlogPost(id: string, deletedBy: string): Promise<boolean> {
  const moved = await needsTrashTable(() =>
    getDb().transaction(async (tx) => {
      const [row] = await tx.select().from(blogPostsTable).where(eq(blogPostsTable.id, id)).for('update');
      if (!row) return false;
      const trashLinks = await tx
        .select({
          categoryId: postCategoriesTable.categoryId,
          slug: categoriesTable.slug,
          createdAt: postCategoriesTable.createdAt
        })
        .from(postCategoriesTable)
        .innerJoin(categoriesTable, eq(categoriesTable.id, postCategoriesTable.categoryId))
        .where(eq(postCategoriesTable.postId, id));
      const values = trashValues('blog_post', row, { ...row, trashLinks }, deletedBy);
      await tx.insert(contentTrashTable).values(values).onConflictDoUpdate({ target: trashTarget, set: values });
      await tx.delete(postCategoriesTable).where(eq(postCategoriesTable.postId, id));
      await tx.delete(blogPostsTable).where(eq(blogPostsTable.id, id));
      return true;
    })
  );
  if (moved) await purgeExpiredTrash().catch(() => undefined);
  return moved;
}

export async function trashPortfolioProject(id: string, deletedBy: string): Promise<boolean> {
  const moved = await needsTrashTable(() =>
    getDb().transaction(async (tx) => {
      const [row] = await tx.select().from(portfolioProjectsTable).where(eq(portfolioProjectsTable.id, id)).for('update');
      if (!row) return false;
      const trashLinks = await tx
        .select({
          name: portfolioTagsTable.name,
          slug: portfolioTagsTable.slug,
          createdAt: portfolioProjectTagsTable.createdAt
        })
        .from(portfolioProjectTagsTable)
        .innerJoin(portfolioTagsTable, eq(portfolioTagsTable.id, portfolioProjectTagsTable.tagId))
        .where(eq(portfolioProjectTagsTable.projectId, id));
      const values = trashValues('portfolio_project', row, { ...row, trashLinks }, deletedBy);
      await tx.insert(contentTrashTable).values(values).onConflictDoUpdate({ target: trashTarget, set: values });
      await tx.delete(portfolioProjectTagsTable).where(eq(portfolioProjectTagsTable.projectId, id));
      await tx.delete(portfolioProjectsTable).where(eq(portfolioProjectsTable.id, id));
      return true;
    })
  );
  if (moved) await purgeExpiredTrash().catch(() => undefined);
  return moved;
}

export async function listTrash(page = 1, pageSize = 20) {
  if (!env.databaseUrl) return { items: [] as TrashListItem[], meta: { total: 0, page: 1, pageSize } };

  return needsTrashTable(async () => {
    await purgeExpiredTrash();
    const [countRows, rows] = await Promise.all([
      getDb().select({ total: sql<number>`count(*)` }).from(contentTrashTable),
      getDb()
        .select({
          id: contentTrashTable.id,
          type: contentTrashTable.entityType,
          title: contentTrashTable.title,
          deletedBy: contentTrashTable.deletedBy,
          deletedAt: contentTrashTable.deletedAt
        })
        .from(contentTrashTable)
        .orderBy(desc(contentTrashTable.deletedAt), asc(contentTrashTable.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize)
    ]);

    const items: TrashListItem[] = rows.map((row) => ({
      ...row,
      daysLeft: Math.max(0, Math.ceil((Date.parse(row.deletedAt) + TRASH_DAYS * DAY_MS - Date.now()) / DAY_MS))
    }));
    return { items, meta: { total: Number(countRows[0]?.total ?? 0), page, pageSize } };
  });
}

/** Creates the item again with the same id, always as a draft without a schedule. */
export async function restoreTrashItem(trashId: string): Promise<RestoredTrashItem | null> {
  return needsTrashTable(() =>
    getDb().transaction(async (tx) => {
      const [item] = await tx.select().from(contentTrashTable).where(eq(contentTrashTable.id, trashId)).for('update');
      if (!item) return null;

      const draft = {
        status: 'draft' as const,
        scheduledPublishAt: null,
        scheduledUnpublishAt: null,
        updatedAt: nowIso()
      };
      let slug: string;
      let previousSlug: string;

      if (item.entityType === 'blog_post') {
        const { trashLinks, ...row } = item.payload as unknown as TrashedPost;
        const others = await tx.select({ id: blogPostsTable.id, slug: blogPostsTable.slug }).from(blogPostsTable);
        if (others.some((other) => other.id === row.id)) throw new TrashConflictError();
        previousSlug = row.slug;
        slug = others.some((other) => other.slug === row.slug)
          ? uniquePostSlug(others.map((other) => ({ id: other.id, seo: { slug: other.slug } }) as BlogPost), row.title, row.slug)
          : row.slug;

        // A category can have been renamed or deleted while the post was in the trash.
        const categoryIds = trashLinks.map((link) => link.categoryId);
        const categories = categoryIds.length
          ? await tx.select().from(categoriesTable).where(inArray(categoriesTable.id, categoryIds))
          : [];
        const slugById = new Map(categories.map((category) => [category.id, category.slug]));
        const tags = row.tags.flatMap((tag) => {
          const link = trashLinks.find((entry) => entry.slug === tag.trim().toLowerCase());
          if (!link) return [tag];
          const current = slugById.get(link.categoryId);
          if (!current) return [];
          return [current === link.slug ? tag : current];
        });

        await tx.insert(blogPostsTable).values({ ...row, ...draft, tags, slug, seo: { ...row.seo, slug } });
        const links = trashLinks
          .filter((link) => slugById.has(link.categoryId))
          .map((link) => ({ postId: row.id, categoryId: link.categoryId, createdAt: link.createdAt }));
        if (links.length) await tx.insert(postCategoriesTable).values(links).onConflictDoNothing();
      } else {
        const { trashLinks, ...row } = item.payload as unknown as TrashedProject;
        const others = await tx
          .select({ id: portfolioProjectsTable.id, slug: portfolioProjectsTable.slug })
          .from(portfolioProjectsTable);
        if (others.some((other) => other.id === row.id)) throw new TrashConflictError();
        previousSlug = row.slug;
        slug = others.some((other) => other.slug === row.slug)
          ? uniquePortfolioSlug(
              others.map((other) => ({ id: other.id, seo: { slug: other.slug } }) as PortfolioProject),
              row.title,
              row.slug
            )
          : row.slug;

        await tx.insert(portfolioProjectsTable).values({ ...row, ...draft, slug, seo: { ...row.seo, slug } });
        if (trashLinks.length) {
          const stamp = nowIso();
          await tx
            .insert(portfolioTagsTable)
            .values(
              trashLinks.map((link) => ({
                id: `portfolio-tag-${link.slug}`,
                name: link.name,
                slug: link.slug,
                createdAt: stamp,
                updatedAt: stamp
              }))
            )
            .onConflictDoNothing();
          const tagRows = await tx
            .select({ id: portfolioTagsTable.id, slug: portfolioTagsTable.slug })
            .from(portfolioTagsTable)
            .where(inArray(portfolioTagsTable.slug, trashLinks.map((link) => link.slug)));
          const idBySlug = new Map(tagRows.map((tag) => [tag.slug, tag.id]));
          await tx
            .insert(portfolioProjectTagsTable)
            .values(trashLinks.map((link) => ({ projectId: row.id, tagId: idBySlug.get(link.slug)!, createdAt: link.createdAt })))
            .onConflictDoNothing();
        }
      }

      // Older versions carry the old address. Without this, restoring one would clash with the item that has it now.
      if (slug !== previousSlug) {
        await tx
          .update(cmsContentRevisionsTable)
          .set({ payload: sql`jsonb_set(${cmsContentRevisionsTable.payload}, '{seo,slug}', to_jsonb(${slug}::text))` })
          .where(
            and(
              eq(cmsContentRevisionsTable.entityType, item.entityType),
              eq(cmsContentRevisionsTable.entityId, item.entityId),
              sql`${cmsContentRevisionsTable.payload}->'seo'->>'slug' = ${previousSlug}`
            )
          );
      }

      await tx.delete(contentTrashTable).where(eq(contentTrashTable.id, trashId));
      return { type: item.entityType, entityId: item.entityId, title: item.title, slug, previousSlug };
    })
  );
}

export async function deleteTrashItem(trashId: string) {
  return needsTrashTable(async () => {
    const [removed] = await getDb()
      .delete(contentTrashTable)
      .where(eq(contentTrashTable.id, trashId))
      .returning({ type: contentTrashTable.entityType, entityId: contentTrashTable.entityId, title: contentTrashTable.title });
    return removed ?? null;
  });
}

export async function emptyTrash(): Promise<number> {
  return needsTrashTable(async () => {
    const removed = await getDb().delete(contentTrashTable).returning({ id: contentTrashTable.id });
    return removed.length;
  });
}

/** The trashed posts and projects, for checks that must count them, such as whether a picture is in use. */
export async function getTrashedContent() {
  const posts: BlogPost[] = [];
  const projects: PortfolioProject[] = [];
  if (!env.databaseUrl) return { posts, projects };

  let rows: Array<typeof contentTrashTable.$inferSelect>;
  try {
    rows = await getDb().select().from(contentTrashTable);
  } catch (error) {
    if (extractErrorCode(error) === '42P01') return { posts, projects };
    throw error;
  }

  for (const row of rows) {
    if (row.entityType === 'blog_post') posts.push(resolveBlogPostAssetUrls(row.payload as BlogPost));
    else projects.push(resolvePortfolioProjectAssetUrls(row.payload as PortfolioProject));
  }
  return { posts, projects };
}
