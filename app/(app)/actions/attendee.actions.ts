"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { registerAttendee, removeAttendee, performCheckIn } from "../../../lib/services/attendee.service";
import { clean } from "../../../lib/domain/format";

type ActionState = { error?: string; ok?: string } | null;

/**
 * Thin Next.js Server Action wrappers for attendee operations.
 * These functions parse FormData, delegate to the service layer (which also
 * checks the caller's role), and handle revalidation and redirects.
 */

export async function saveAttendee(
  _prev: ActionState,
  fd: FormData
): Promise<ActionState> {
  const isEdit = Boolean(clean(fd.get("id")));
  const result = await registerAttendee(fd);

  if (result?.error) return result;

  if (isEdit) {
    revalidatePath("/records");
    redirect("/records");
  }

  revalidatePath("/");
  revalidatePath("/records");
  return result;
}

export async function deleteAttendee(fd: FormData): Promise<void> {
  await removeAttendee(String(fd.get("id")));
  revalidatePath("/records");
}

export async function checkInAttendee(
  _prev: ActionState,
  fd: FormData
): Promise<ActionState> {
  const result = await performCheckIn(String(fd.get("id")));
  if (result?.error) return result;
  revalidatePath("/checkin");
  return result;
}
