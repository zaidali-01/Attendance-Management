import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

/** Who made a change (for the activity log). */
export interface AuditActor {
  id: number | null;
  username: string;
  role: string;
}

/** Filled in while a request runs; read by the activity log when it finishes (see handle() in lib/api.ts). */
export interface AuditContext {
  actor?: AuditActor;
  /** Log this request even though it is a GET (e.g. finishing the Google Drive connection). */
  force?: boolean;
  /** Overrides the automatic description / target. */
  action?: string;
  target?: string;
}

export const auditStore = new AsyncLocalStorage<AuditContext>();

export function setAuditActor(actor: AuditActor) {
  const ctx = auditStore.getStore();
  if (ctx) ctx.actor = actor;
}

export function auditNote(note: Omit<AuditContext, "actor">) {
  const ctx = auditStore.getStore();
  if (ctx) Object.assign(ctx, note);
}
