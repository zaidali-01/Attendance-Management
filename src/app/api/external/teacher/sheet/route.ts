import { handle, parseMonth, readJson } from "@/lib/api";
import { getSubjectSheet, saveSubjectRatings } from "@/lib/academics-server";
import { assertTeaches, teacherRequest } from "@/lib/teacher-access";

/** One of the teacher's class subjects for a month: students, ratings, comments, tests. */
export const GET = handle(async (req: Request) => {
  const params = new URL(req.url).searchParams;
  const { sql, teacherId } = await teacherRequest(req);
  const { year, month } = parseMonth(params);
  const cls = params.get("class");
  const subject = params.get("subject");
  await assertTeaches(sql, teacherId, cls, subject);
  return Response.json(await getSubjectSheet(sql, cls!, subject!, year, month));
});

/** Save the month's ratings and comments: { class_name, subject, year, month, entries }. */
export const PUT = handle(async (req: Request) => {
  const body = await readJson<{ class_name?: unknown; subject?: unknown; year?: unknown; month?: unknown; entries?: unknown }>(req);
  const { sql, teacherId } = await teacherRequest(req);
  const { year, month } = parseMonth(new URLSearchParams({ year: String(body.year), month: String(body.month) }));
  await assertTeaches(sql, teacherId, body.class_name, body.subject);
  return Response.json({ ok: true, ...(await saveSubjectRatings(sql, String(body.class_name), String(body.subject), year, month, body.entries)) });
});
