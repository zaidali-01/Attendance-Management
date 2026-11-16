import { handle, HttpError, parseMonth, readJson } from "@/lib/api";
import { requireStaff } from "@/lib/auth";
import { listTests } from "@/lib/academics-server";
import { parseTest } from "@/lib/tests";
import { getDb } from "@/lib/db";
import { CLASSES, type ClassName } from "@/lib/types";

/** Tests in a month (?year=&month=), optionally for one ?class=, with how many marks are entered. */
export const GET = handle(async (req: Request) => {
  await requireStaff();
  const params = new URL(req.url).searchParams;
  const { year, month } = parseMonth(params);
  const cls = params.get("class");
  if (cls && !CLASSES.includes(cls as ClassName)) throw new HttpError(400, "Unknown class");
  const rows = await listTests(await getDb(), { year, month, cls });
  return Response.json(rows);
});

/** Create a test for a class and subject. */
export const POST = handle(async (req: Request) => {
  await requireStaff();
  const t = parseTest(await readJson(req));
  const sql = await getDb();
  const [row] = await sql<{ id: number }[]>`insert into tests ${sql(t)} returning id`;
  return Response.json(row, { status: 201 });
});
