import { handle, HttpError, readJson } from "@/lib/api";
import { requireStaff } from "@/lib/auth";
import { saveSettings } from "@/lib/settings";

/** Make next month's challan available to students now ({ month: "YYYY-MM" }), or hide it again ({ month: null }). */
export const PUT = handle(async (req: Request) => {
  await requireStaff();
  const { month } = await readJson<{ month?: unknown }>(req);
  if (month !== null && (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))) throw new HttpError(400, "Choose a month");
  return Response.json(await saveSettings({ challanEarlyMonth: month as string | null }));
});
