import { NextResponse } from 'next/server';

import { confirmTwoFactorSetup } from '@/features/cms/twoFactor';

import { audit, endOtherSessions, forOwnAccount, readProof, reply, WRONG_CODE } from '../shared';

export async function POST(request: Request) {
  return forOwnAccount(request, async (user) => {
    const code = await readProof(request, user.id);
    if (code instanceof NextResponse) return code;

    const recoveryCodes = await confirmTwoFactorSetup(user.id, code);
    if (!recoveryCodes) return reply({ error: WRONG_CODE }, 400);

    await audit(request, 'two_factor.enable', user.id);

    // It is on by now, so a failure here must not hide the recovery codes.
    let otherSessionsEnded = true;
    try {
      await endOtherSessions(request, user.id);
    } catch {
      otherSessionsEnded = false;
    }

    return reply({ recoveryCodes, otherSessionsEnded });
  });
}
