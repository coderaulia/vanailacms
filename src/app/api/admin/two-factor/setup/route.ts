import { NextResponse } from 'next/server';
import { renderSVG } from 'uqr';

import { siteProfile } from '@/config/site-profile';
import { isOwnPassword } from '@/features/cms/adminAuth';
import { startTwoFactorSetup } from '@/features/cms/twoFactor';

import { forOwnAccount, readProof, reply } from '../shared';

export async function POST(request: Request) {
  return forOwnAccount(request, async (user) => {
    // A session alone is not enough: whoever turns this on can lock the owner out.
    const password = await readProof(request, user.id, 'password');
    if (password instanceof NextResponse) return password;
    if (!(await isOwnPassword(user.id, password))) return reply({ error: 'That is not your password.' }, 400);

    const secret = await startTwoFactorSetup(user.id);
    if (!secret) return reply({ error: 'Two-step login is already on.' }, 409);

    const issuer = siteProfile.brand.wordmark;
    const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(user.email)}`;
    const otpauthUrl = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;

    return reply({ secret, otpauthUrl, qrSvg: renderSVG(otpauthUrl, { border: 4 }) });
  });
}
