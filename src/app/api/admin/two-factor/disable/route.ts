import { NextResponse } from 'next/server';

import { removeTwoFactor, verifyTwoFactorCode } from '@/features/cms/twoFactor';

import { audit, forOwnAccount, readProof, reply, WRONG_CODE } from '../shared';

export async function POST(request: Request) {
  return forOwnAccount(request, async (user) => {
    const code = await readProof(request, user.id);
    if (code instanceof NextResponse) return code;

    if (!(await verifyTwoFactorCode(user.id, code))) return reply({ error: WRONG_CODE }, 400);

    await removeTwoFactor(user.id);
    await audit(request, 'two_factor.disable', user.id);
    return reply({ ok: true });
  });
}
