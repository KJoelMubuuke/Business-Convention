import { lookupSchema } from "../domain/schema";
import { normalise, clean } from "../domain/format";
import {
  insertLookup as insertLookupRow,
  deleteLookup as deleteLookupRow,
} from "../repositories/lookup.repository";
import { ADMIN, authorize } from "./authorization.service";

type ActionState = { error?: string; ok?: string } | null;

/**
 * Application service for managing lookup values (admin only).
 */

export async function addLookupValue(fd: FormData): Promise<ActionState> {
  const { error: authError } = await authorize(ADMIN);
  if (authError) return { error: authError };

  const parsed = lookupSchema.safeParse({
    category: clean(fd.get("category")),
    value: normalise(fd.get("value") as string),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const { error, code } = await insertLookupRow(parsed.data);

  if (error) {
    if (code === "23505") return { error: "This value already exists." };
    return { error };
  }

  return { ok: `Added "${parsed.data.value}" to ${parsed.data.category}.` };
}

export async function removeLookupValue(id: string): Promise<void> {
  const { error } = await authorize(ADMIN);
  if (error) return;
  await deleteLookupRow(id);
}
