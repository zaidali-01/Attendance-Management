import "server-only";
import { isSubject } from "./academics";
import { HttpError } from "./api";
import { isValidYmd } from "./format";
import { CLASSES, type ClassName } from "./types";

/** Validates a test's class, subject, name, date and total marks. */
export function parseTest(body: Record<string, unknown>) {
  const class_name = String(body.class_name ?? "");
  if (!CLASSES.includes(class_name as ClassName)) throw new HttpError(400, "Choose a class");
  if (!isSubject(body.subject)) throw new HttpError(400, "Choose a subject");
  const title = String(body.title ?? "").trim();
  if (!title || title.length > 80) throw new HttpError(400, "Enter a test name (up to 80 characters)");
  if (!isValidYmd(body.test_date)) throw new HttpError(400, "Choose the test date");
  const total = Number(body.total_marks);
  if (!Number.isFinite(total) || total <= 0 || total > 1000) throw new HttpError(400, "Total marks must be between 1 and 1000");
  return { class_name, subject: body.subject, title, test_date: body.test_date, total_marks: Math.round(total * 100) / 100 };
}

