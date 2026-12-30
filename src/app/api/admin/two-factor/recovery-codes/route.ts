import { NextResponse } from 'next/server';

import { replaceRecoveryCodes, verifyTwoFactorCode } from '@/features/cms/twoFactor';

import { audit, forOwnAccount, readProof, reply, WRONG_CODE } from '../shared';

export async function POST(request: Request) {
  return forOwnAccount(request, async (user) => {
    const code = await readProof(request, user.id);
    if (code instanceof NextResponse) return code;

    if (!(await verifyTwoFactorCode(user.id, code))) return reply({ error: WRONG_CODE }, 400);

    const recoveryCodes = await replaceRecoveryCodes(user.id);
    if (!recoveryCodes) return reply({ error: 'Two-step login is off.' }, 409);

    await audit(request, 'two_factor.recovery_codes', user.id);
    return reply({ recoveryCodes });
  });
}
