import { NextResponse } from 'next/server';

import { assertAdminPermission, logAdminAuditEvent } from '@/features/cms/adminAuth';
import { emptyTrash, listTrash } from '@/features/cms/contentTrash';

import { trashErrorResponse } from './trashRequest';

function positiveInt(value: string | null, fallback: number, max: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
}

export async function GET(request: Request) {
  const auth = await assertAdminPermission(request, 'content:delete');
  if ('error' in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  try {
    return NextResponse.json(
      await listTrash(positiveInt(searchParams.get('page'), 1, 10_000), positiveInt(searchParams.get('pageSize'), 20, 50))
    );
  } catch (error) {
    return trashErrorResponse(error);
  }
}

/** Empties the trash. */
export async function DELETE(request: Request) {
  const auth = await assertAdminPermission(request, 'content:delete');
  if ('error' in auth) return auth.error;

  let removed: number;
  try {
    removed = await emptyTrash();
  } catch (error) {
    return trashErrorResponse(error);
  }

  try {
    await logAdminAuditEvent(request, {
      action: 'trash.empty',
      entityType: 'content_trash',
      userId: auth.session.user.id,
      metadata: { removed }
    });
  } catch {
    // swallow audit log failures
  }

  return NextResponse.json({ removed });
}
