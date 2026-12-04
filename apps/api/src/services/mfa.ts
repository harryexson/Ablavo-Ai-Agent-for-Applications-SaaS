import { useRecoveryCode, verifyTotp } from "@ablavo/auth";
import { and, eq, isNull, lt, or, sql, users } from "@ablavo/database";
import type { Ctx } from "./context";

/**
 * Verifies an authenticator or recovery code and marks it used in the same statement that checks it
 * is still unused, so two simultaneous requests can't both spend one code.
 */
export async function consumeSecondFactor(ctx: Ctx, user: typeof users.$inferSelect, code: string): Promise<boolean> {
  if (!user.totpSecretEnc) return false;
  const step = verifyTotp(ctx.box.decrypt(user.totpSecretEnc), code, user.totpLastStep);
  if (step !== null) {
    const claimed = await ctx.db
      .update(users)
      .set({ totpLastStep: step })
      .where(and(eq(users.id, user.id), or(isNull(users.totpLastStep), lt(users.totpLastStep, step))))
      .returning({ id: users.id });
    return claimed.length === 1;
  }
  const remaining = useRecoveryCode(code, user.recoveryCodeHashes ?? []);
  if (!remaining) return false;
  const claimed = await ctx.db
    .update(users)
    .set({ recoveryCodeHashes: remaining })
    .where(and(eq(users.id, user.id), sql`${users.recoveryCodeHashes} = ${JSON.stringify(user.recoveryCodeHashes)}::jsonb`))
    .returning({ id: users.id });
  return claimed.length === 1;
}
