import { handle, HttpError, parseId, readJson } from "@/lib/api";
import { requireStaff } from "@/lib/auth";
import { getTestDetail } from "@/lib/academics-server";
import { getDb } from "@/lib/db";
import { parseTest } from "@/lib/tests";

/** A test with every student of the class who studies that subject, and their marks. */
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/tests/[id]">) => {
  await requireStaff();
  const id = parseId((await ctx.params).id);
  return Response.json(await getTestDetail(await getDb(), id));
});

export const PUT = handle(async (req: Request, ctx: RouteContext<"/api/tests/[id]">) => {
  await requireStaff();
  const id = parseId((await ctx.params).id);
  const t = parseTest(await readJson(req));
  const sql = await getDb();
  const rows = await sql`update tests set ${sql(t)} where id = ${id} returning id`;
  if (rows.length === 0) throw new HttpError(404, "Test not found");
  return Response.json({ ok: true });
});

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/tests/[id]">) => {
  await requireStaff();
  const id = parseId((await ctx.params).id);
  const sql = await getDb();
  const rows = await sql`delete from tests where id = ${id} returning id`;
  if (rows.length === 0) throw new HttpError(404, "Test not found");
  return Response.json({ ok: true });
});
