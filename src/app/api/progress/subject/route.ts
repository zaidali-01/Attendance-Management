import { handle, HttpError, parseMonth, readJson } from "@/lib/api";
import { requireStaff } from "@/lib/auth";
import { isSubject } from "@/lib/academics";
import { getSubjectSheet, saveSubjectRatings } from "@/lib/academics-server";
import { getDb } from "@/lib/db";
import { CLASSES, type ClassName } from "@/lib/types";

/** One subject of a class for a month (?class=&subject=&year=&month=): ratings, comments and tests. */
export const GET = handle(async (req: Request) => {
  await requireStaff();
  const params = new URL(req.url).searchParams;
  const { year, month } = parseMonth(params);
  const cls = params.get("class");
  const subject = params.get("subject");
  if (!CLASSES.includes(cls as ClassName) || !isSubject(subject)) throw new HttpError(400, "Choose a class and subject");
  return Response.json(await getSubjectSheet(await getDb(), cls!, subject, year, month));
});

/** Save ratings/comments for one subject: { class_name, subject, year, month, entries: [{ studentId, rating, comment }] }. */
export const PUT = handle(async (req: Request) => {
  await requireStaff();
  const body = await readJson<{ class_name?: unknown; subject?: unknown; year?: unknown; month?: unknown; entries?: unknown }>(req);
  const { year, month } = parseMonth(new URLSearchParams({ year: String(body.year), month: String(body.month) }));
  if (!CLASSES.includes(body.class_name as ClassName) || !isSubject(body.subject)) throw new HttpError(400, "Choose a class and subject");
  return Response.json({ ok: true, ...(await saveSubjectRatings(await getDb(), body.class_name as string, body.subject, year, month, body.entries)) });
});
