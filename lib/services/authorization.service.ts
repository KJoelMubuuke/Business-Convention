import { getProfile } from "../repositories/profile.repository";
import type { Profile, Role } from "../domain/types";

/**
 * Server-side permission checks.
 *
 * Server Actions and route handlers are public HTTP endpoints: hiding a button
 * in the UI does not stop anyone calling them. Every action that reads or
 * changes data must check the caller's role here first.
 */

export const MANAGEMENT: Role[] = ["system_admin", "supervisor"];
export const ADMIN: Role[] = ["system_admin"];

type Authorized = { profile: Profile; error?: undefined };
type Denied = { profile?: undefined; error: string };

/**
 * Returns the signed-in user's profile when their role is one of `allowed`
 * (any role when `allowed` is omitted), otherwise an error message.
 */
export async function authorize(allowed?: Role[]): Promise<Authorized | Denied> {
  const profile = await getProfile();
  if (!profile) return { error: "Not authenticated." };
  if (allowed && !allowed.includes(profile.role)) {
    return { error: "You do not have permission to do that." };
  }
  return { profile };
}

export function isManagement(role: Role | undefined): boolean {
  return role !== undefined && MANAGEMENT.includes(role);
}
