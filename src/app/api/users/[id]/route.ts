import { handle, HttpError, parseId } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

/** Delete an account (staff or student login). You can't delete yourself or the last admin. */
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/users/[id]">) => {
  const me = await requireUser("settings");
  const id = parseId((await ctx.params).id);
  if (id === me.id) throw new HttpError(400, "You can't delete your own account");
  const sql = await getDb();
  const [user] = await sql<{ role: string; student_id: number | null }[]>`select role, student_id from users where id = ${id}`;
  if (!user) throw new HttpError(404, "User not found");
  if (user.role === "admin") {
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from users where role = 'admin' and student_id is null`;
    if (n <= 1) throw new HttpError(400, "Keep at least one admin");
  }
  await sql`delete from users where id = ${id}`;
  return Response.json({ ok: true });
});
