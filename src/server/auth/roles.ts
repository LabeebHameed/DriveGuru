export const ROLES = ["admin", "instructor", "student"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Landing path for each role. */
export function homeForRole(role: Role): string {
  return `/${role}`;
}

/** Whether `role` may view `pathname`. Each role owns its own `/<role>` area; everything else is shared. */
export function canAccess(role: Role, pathname: string): boolean {
  for (const other of ROLES) {
    if (other === role) continue;
    const area = `/${other}`;
    if (pathname === area || pathname.startsWith(`${area}/`)) return false;
  }
  return true;
}
