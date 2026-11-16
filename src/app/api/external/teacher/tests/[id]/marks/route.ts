import { handle, parseId, readJson } from "@/lib/api";
import { saveTestMarks } from "@/lib/academics-server";
import { assertTeachesTest, teacherRequest } from "@/lib/teacher-access";

/** Save marks for one of the teacher's tests: { marks: [...] }. */
export const PUT = handle(async (req: Request, ctx: RouteContext<"/api/external/teacher/tests/[id]/marks">) => {
  const body = await readJson<{ marks?: unknown }>(req);
  const { sql, teacherId } = await teacherRequest(req);
  const id = parseId((await ctx.params).id);
  await assertTeachesTest(sql, teacherId, id);
  return Response.json({ ok: true, ...(await saveTestMarks(sql, id, body.marks)) });
});
