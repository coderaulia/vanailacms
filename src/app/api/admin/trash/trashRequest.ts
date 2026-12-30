import { NextResponse } from 'next/server';

import { TrashConflictError, TrashUnavailableError } from '@/features/cms/contentTrash';

export type TrashRouteContext = {
  params: Promise<{ id: string }>;
};

export function isTrashId(value: string) {
  return /^[a-zA-Z0-9-]{1,100}$/.test(value);
}

export function trashErrorResponse(error: unknown) {
  if (error instanceof TrashUnavailableError) {
    return NextResponse.json({ error: error.message }, { status: 503 });
  }
  if (error instanceof TrashConflictError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  throw error;
}
