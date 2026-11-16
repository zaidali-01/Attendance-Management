import { handle, parseId, readJson } from "@/lib/api";
import { requireStaff } from "@/lib/auth";
import { saveTestMarks } from "@/lib/academics-server";
import { getDb } from "@/lib/db";

/** Save marks: { marks: [{ studentId, marks: number | null, absent }] }. Empty and not absent clears the entry. */
export const PUT = handle(async (req: Request, ctx: RouteContext<"/api/tests/[id]/marks">) => {
  await requireStaff();
  const id = parseId((await ctx.params).id);
  const { marks } = await readJson<{ marks?: unknown }>(req);
  return Response.json({ ok: true, ...(await saveTestMarks(await getDb(), id, marks)) });
});
