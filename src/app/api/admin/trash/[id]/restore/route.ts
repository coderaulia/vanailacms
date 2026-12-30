import { NextResponse } from 'next/server';

import { assertAdminPermission, logAdminAuditEvent } from '@/features/cms/adminAuth';
import { restoreTrashItem } from '@/features/cms/contentTrash';
import { revalidatePublicCmsCache } from '@/features/cms/publicCache';

import { isTrashId, trashErrorResponse, type TrashRouteContext } from '../../trashRequest';

export async function POST(request: Request, { params }: TrashRouteContext) {
  const auth = await assertAdminPermission(request, 'content:delete');
  if ('error' in auth) return auth.error;

  const { id } = await params;
  if (!isTrashId(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  let item: Awaited<ReturnType<typeof restoreTrashItem>>;
  try {
    item = await restoreTrashItem(id);
  } catch (error) {
    return trashErrorResponse(error);
  }
  if (!item) return NextResponse.json({ error: 'This item is no longer in the Trash.' }, { status: 404 });

  try {
    await logAdminAuditEvent(request, {
      action: 'trash.restore',
      entityType: item.type,
      entityId: item.entityId,
      userId: auth.session.user.id,
      metadata: { title: item.title, slug: item.slug, previousSlug: item.previousSlug }
    });
  } catch {
    // swallow audit log failures
  }

  revalidatePublicCmsCache();
  return NextResponse.json({ item });
}
