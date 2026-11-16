import { handle, HttpError, parseId, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashPassword, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/password";

/** Set a new password for any account (signs it out everywhere). */
export const PUT = handle(async (req: Request, ctx: RouteContext<"/api/users/[id]/password">) => {
  await requireUser("settings");
  const id = parseId((await ctx.params).id);
  const { password } = await readJson<{ password?: unknown }>(req);
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new HttpError(400, `Password must be ${MIN_PASSWORD_LENGTH}–${MAX_PASSWORD_LENGTH} characters`);
  }
  const sql = await getDb();
  const rows = await sql`update users set password_hash = ${hashPassword(password)}, password_changed = false where id = ${id} returning id`;
  if (rows.length === 0) throw new HttpError(404, "User not found");
  await sql`delete from sessions where user_id = ${id}`;
  return Response.json({ ok: true });
});
