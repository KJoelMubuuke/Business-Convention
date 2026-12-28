import { createAdminClient } from "../supabase/admin";
import { updateProfileRole } from "../repositories/profile.repository";
import { ADMIN, authorize } from "./authorization.service";
import type { Role } from "../domain/types";

const ROLES: Role[] = ["system_admin", "supervisor", "registerer"];

/**
 * Staff account management. Both operations use the service-role key, which
 * bypasses RLS, so the admin check here is the only thing protecting them.
 */

export async function changeUserRole(targetId: string, role: string): Promise<{ error?: string }> {
  const { profile, error } = await authorize(ADMIN);
  if (!profile) return { error };
  if (!ROLES.includes(role as Role)) return { error: "Unknown role." };
  // Admins cannot demote themselves, so the system always keeps an admin.
  if (targetId === profile.id) return { error: "You cannot change your own role." };

  await updateProfileRole(targetId, role as Role);
  return {};
}

export async function deleteUserAccount(targetId: string): Promise<{ error?: string }> {
  const { profile, error } = await authorize(ADMIN);
  if (!profile) return { error };
  if (targetId === profile.id) return { error: "You cannot delete your own account." };

  // Deleting the auth user cascades to their profile row.
  const { error: deleteError } = await createAdminClient().auth.admin.deleteUser(targetId);
  if (deleteError) return { error: deleteError.message };
  return {};
}
