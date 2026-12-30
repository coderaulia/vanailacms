import { getTwoFactorStatus } from '@/features/cms/twoFactor';

import { forOwnAccount, reply } from './shared';

export async function GET(request: Request) {
  return forOwnAccount(request, async (user) => reply(await getTwoFactorStatus(user.id)));
}
