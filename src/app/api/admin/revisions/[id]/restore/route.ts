import { NextResponse } from 'next/server';

import { assertAdminPermission, logAdminAuditEvent } from '@/features/cms/adminAuth';
import { getContentRevision, restoreContentRevision } from '@/features/cms/contentRevisions';
import { revalidatePublicCmsCache } from '@/features/cms/publicCache';
import { hasAdminPermission } from '@/features/cms/adminPermissions';
import { getBlogPostById, getPageById, getPortfolioProjectById } from '@/features/cms/contentStore';
import { publishStateChanged } from '@/features/cms/publicationState';
import type { BlogPost, CmsContentRevision, CmsRevisionEntityType, LandingPage, PageId, PortfolioProject } from '@/features/cms/types';

type RouteContext = {
  params: Promise<{ id: string }>;
};

function requiredPermission(entityType: CmsRevisionEntityType) {
  return entityType === 'site_settings' || entityType === 'full_site' ? 'settings:edit' : 'content:edit';
}

async function changesPublishState(revision: CmsContentRevision) {
  switch (revision.entityType) {
    case 'page':
      return publishStateChanged(await getPageById(revision.entityId as PageId), revision.payload as LandingPage);
    case 'blog_post':
      return publishStateChanged(await getBlogPostById(revision.entityId), revision.payload as BlogPost);
    case 'portfolio_project':
      return publishStateChanged(await getPortfolioProjectById(revision.entityId), revision.payload as PortfolioProject);
    default:
      return false;
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const revision = await getContentRevision(id);
  if (!revision) {
    return NextResponse.json({ error: 'Revision not found.' }, { status: 404 });
  }

  const auth = await assertAdminPermission(request, requiredPermission(revision.entityType));
  if ('error' in auth) return auth.error;
  const session = auth.session;

  if (!hasAdminPermission(session.user.role, 'content:publish') && (await changesPublishState(revision))) {
    return NextResponse.json(
      { error: 'This revision would change whether the content is published. Ask an admin to restore it.' },
      { status: 403 }
    );
  }

  const restored = await restoreContentRevision(id, {
    userId: session.user.id,
    userDisplayName: session?.user.displayName ?? null
  });

  if (!restored) {
    return NextResponse.json({ error: 'Revision not found.' }, { status: 404 });
  }

  try {
    await logAdminAuditEvent(request, {
      action: 'content.restore',
      entityType: restored.entityType,
      entityId: restored.entityId,
      userId: session.user.id,
      metadata: {
        revisionId: id,
        restoredEntityType: restored.entityType
      }
    });
  } catch {
    // swallow audit log failures
  }

  revalidatePublicCmsCache();
  return NextResponse.json(restored);
}
