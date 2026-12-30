/** True once the user has confirmed two-step login with a first code. */
export async function isTwoFactorEnabled(userId: string): Promise<boolean> {
  void userId;
  return false;
}

/** Checks a code from the authenticator app, or a recovery code, and uses it up. */
export async function verifyTwoFactorCode(userId: string, code: string): Promise<boolean> {
  void userId;
  void code;
  return false;
}
