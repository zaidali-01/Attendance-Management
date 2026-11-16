// Roles and what each may do. Shared by the server and the browser.

export const ROLES = ["admin", "manager1", "manager2", "student"] as const;
export type Role = (typeof ROLES)[number];

/** Staff roles. */
export const STAFF_ROLES = ["admin", "manager1", "manager2"] as const;
/** Roles that can be chosen when adding a user. New admins cannot be created (student logins are linked to a student). */
export const CREATABLE_ROLES = ["manager1", "manager2", "student"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  manager1: "Manager 1",
  manager2: "Manager 2",
  student: "Student",
};

export const ROLE_ACCESS: Record<Role, string> = {
  admin: "Everything",
  manager1: "Everything, same as admin",
  manager2: "Everything except Settings and users",
  student: "Only their own progress, attendance and fees",
};

/** staff = all student, fee, attendance and academics work; settings = Settings and user accounts. */
export type Permission = "staff" | "settings";

const GRANTS: Record<Role, Permission[]> = {
  admin: ["staff", "settings"],
  manager1: ["staff", "settings"],
  manager2: ["staff"],
  student: [],
};

export function can(role: string | undefined | null, permission: Permission): boolean {
  return !!role && (GRANTS[role as Role]?.includes(permission) ?? false);
}
