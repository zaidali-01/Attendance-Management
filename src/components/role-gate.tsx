"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { can } from "@/lib/permissions";
import { useUser } from "./user-context";

/** Pages a student login may open; everything else is for staff. */
const STUDENT_PATHS = ["/", "/my", "/account", "/login"];
const allowedForStudent = (path: string) => STUDENT_PATHS.some((p) => (p === "/" ? path === "/" : path === p || path.startsWith(`${p}/`)));

/**
 * Keeps each role on its own pages (the API checks access too; this just shows a friendly message).
 * Students only see their own pages; Settings needs the settings permission.
 */
export function RoleGate({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user, loading } = useUser();
  if (loading || !user || path === "/login") return <>{children}</>;
  const isStaff = can(user.role, "staff");
  const blocked = (!isStaff && !allowedForStudent(path)) || (path.startsWith("/settings") && !can(user.role, "settings")) || (isStaff && path.startsWith("/my"));
  if (!blocked) return <>{children}</>;
  return (
    <div className="card mx-auto flex max-w-md flex-col items-center px-6 py-12 text-center">
      <Lock className="h-10 w-10 text-emerald-300" />
      <h1 className="mt-3 text-lg font-semibold text-emerald-950">No access</h1>
      <p className="mt-1 text-sm text-emerald-900/60">Your account can&apos;t open this page.</p>
      <Link href="/" className="btn-primary mt-5">
        Go to home
      </Link>
    </div>
  );
}
