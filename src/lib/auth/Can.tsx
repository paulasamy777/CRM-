"use client";

import type { ReactNode } from "react";
import type { PermissionKey } from "./permissions";
import { useSession } from "./SessionProvider";

/** For logic. Hide what a person can never use, and disable with a reason what is only unavailable now. */
export const useCan = (key: PermissionKey) => useSession().permissions.includes(key);

/** For elements. */
export function Can({ permission, children }: { permission: PermissionKey; children: ReactNode }) {
  return useCan(permission) ? children : null;
}
