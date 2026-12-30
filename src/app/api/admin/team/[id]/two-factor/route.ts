import { NextResponse } from 'next/server';

import { assertAdminPermission, logAdminAuditEvent } from '@/features/cms/adminAuth';
import { AdminTeamError, resetAdminTeamMemberTwoFactor } from '@/features/cms/adminTeam';

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await assertAdminPermission(request, 'team:manage');
  if ('error' in auth) return auth.error;
  const session = auth.session;

  const { id } = await params;

  try {
    const member = await resetAdminTeamMemberTwoFactor(id, session.user.id);

    try {
      await logAdminAuditEvent(request, {
        action: 'two_factor.admin_reset',
        entityType: 'admin_user',
        entityId: member.id,
        userId: session.user.id,
        metadata: { email: member.email }
      });
    } catch {
      // swallow audit log failures
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AdminTeamError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: 'Failed to reset two-step login.' }, { status: 500 });
  }
}
