import { handle, HttpError, parseId, readJson } from "@/lib/api";
import { getTestDetail } from "@/lib/academics-server";
import { parseTest } from "@/lib/tests";
import { assertTeaches, assertTeachesTest, teacherRequest } from "@/lib/teacher-access";

export const GET = handle(async (req: Request, ctx: RouteContext<"/api/external/teacher/tests/[id]">) => {
  const { sql, teacherId } = await teacherRequest(req);
  const id = parseId((await ctx.params).id);
  await assertTeachesTest(sql, teacherId, id);
  return Response.json(await getTestDetail(sql, id));
});

export const PUT = handle(async (req: Request, ctx: RouteContext<"/api/external/teacher/tests/[id]">) => {
  const body = await readJson<Record<string, unknown>>(req);
  const { sql, teacherId } = await teacherRequest(req);
  const id = parseId((await ctx.params).id);
  await assertTeachesTest(sql, teacherId, id);
  const t = parseTest(body);
  await assertTeaches(sql, teacherId, t.class_name, t.subject);
  const rows = await sql`update tests set ${sql(t)} where id = ${id} returning id`;
  if (rows.length === 0) throw new HttpError(404, "Test not found");
  return Response.json({ ok: true });
});

export const DELETE = handle(async (req: Request, ctx: RouteContext<"/api/external/teacher/tests/[id]">) => {
  const { sql, teacherId } = await teacherRequest(req);
  const id = parseId((await ctx.params).id);
  await assertTeachesTest(sql, teacherId, id);
  await sql`delete from tests where id = ${id}`;
  return Response.json({ ok: true });
});
