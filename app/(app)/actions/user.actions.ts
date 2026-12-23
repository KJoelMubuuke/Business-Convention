"use server";

import { revalidatePath } from "next/cache";
import { changeUserRole, deleteUserAccount } from "../../../lib/services/user.service";

type ActionState = { error?: string; ok?: string } | null;

/**
 * Thin Next.js Server Action wrappers for staff account management (admin only).
 * The permission checks live in the service layer.
 */

export async function updateUserRole(fd: FormData): Promise<void> {
  await changeUserRole(String(fd.get("id")), String(fd.get("role")));
  revalidatePath("/admin/users");
}

export async function deleteUser(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const result = await deleteUserAccount(String(fd.get("id")));
  if (result.error) return { error: result.error };
  revalidatePath("/admin/users");
  return { ok: "User deleted." };
}
