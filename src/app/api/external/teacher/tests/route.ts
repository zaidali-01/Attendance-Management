import { handle, readJson } from "@/lib/api";
import { parseTest } from "@/lib/tests";
import { assertTeaches, teacherRequest } from "@/lib/teacher-access";

/** Create a test for one of the teacher's class subjects. */
export const POST = handle(async (req: Request) => {
  const body = await readJson<Record<string, unknown>>(req);
  const { sql, teacherId } = await teacherRequest(req);
  const t = parseTest(body);
  await assertTeaches(sql, teacherId, t.class_name, t.subject);
  const [row] = await sql<{ id: number }[]>`insert into tests ${sql(t)} returning id`;
  return Response.json(row, { status: 201 });
});
