import { clean } from "../domain/format";
import {
  insertConvention,
  activateConvention as activateConventionRepo,
} from "../repositories/convention.repository";
import { ADMIN, authorize } from "./authorization.service";

type ActionState = { error?: string; ok?: string } | null;

/**
 * Application service for convention lifecycle management (admin only).
 */

export async function createConvention(fd: FormData): Promise<ActionState> {
  const { error: authError } = await authorize(ADMIN);
  if (authError) return { error: authError };

  const title = clean(fd.get("title"));
  const year = Number(fd.get("year"));
  const fee_resident = Number(fd.get("fee_resident"));
  const fee_non_resident = Number(fd.get("fee_non_resident"));

  if (!title || !year || !fee_resident || !fee_non_resident) {
    return { error: "All fields are required." };
  }
  if (!Number.isInteger(year) || fee_resident < 0 || fee_non_resident < 0) {
    return { error: "Year must be a whole number and fees cannot be negative." };
  }

  const { error, code } = await insertConvention({
    title,
    year,
    fee_resident,
    fee_non_resident,
    is_active: false,
  });

  if (error) {
    if (code === "23505")
      return { error: `A convention for ${year} already exists.` };
    return { error };
  }

  return { ok: `Convention "${title}" created.` };
}

export async function setActiveConvention(id: string): Promise<void> {
  const { error } = await authorize(ADMIN);
  if (error) return;
  await activateConventionRepo(id);
}
