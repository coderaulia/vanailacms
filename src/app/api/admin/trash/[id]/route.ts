import { NextResponse } from 'next/server';

import { assertAdminPermission, logAdminAuditEvent } from '@/features/cms/adminAuth';
import { deleteTrashItem } from '@/features/cms/contentTrash';

import { isTrashId, trashErrorResponse, type TrashRouteContext } from '../trashRequest';

/** Deletes one item forever. */
export async function DELETE(request: Request, { params }: TrashRouteContext) {
  const auth = await assertAdminPermission(request, 'content:delete');
  if ('error' in auth) return auth.error;

  const { id } = await params;
  if (!isTrashId(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  let removed: Awaited<ReturnType<typeof deleteTrashItem>>;
  try {
    removed = await deleteTrashItem(id);
  } catch (error) {
    return trashErrorResponse(error);
  }
  if (!removed) return NextResponse.json({ error: 'This item is no longer in the Trash.' }, { status: 404 });

  try {
    await logAdminAuditEvent(request, {
      action: 'trash.delete',
      entityType: removed.type,
      entityId: removed.entityId,
      userId: auth.session.user.id,
      metadata: { title: removed.title }
    });
  } catch {
    // swallow audit log failures
  }

  return NextResponse.json({ ok: true });
}
