import { handle } from "@/lib/api";
import { requireStaff } from "@/lib/auth";
import { fetchEmployees } from "@/lib/link";

/** Employees from the Employee Attendance Portal, to choose subject teachers. */
export const GET = handle(async () => {
  await requireStaff();
  return Response.json(await fetchEmployees());
});
