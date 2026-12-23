import { attendeeSchema } from "../schema";
import { normalise, clean } from "../format";
import { getActiveConvention } from "../repositories/convention.repository";
import {
  getAttendeeById,
  insertAttendee,
  updateAttendee,
  deleteAttendee,
  checkDuplicateAttendee,
  checkInAttendee as checkInAttendeeRepo,
} from "../repositories/attendee.repository";
import { ADMIN, MANAGEMENT, authorize } from "./authorization.service";

type ActionState = { error?: string; ok?: string } | null;

/**
 * Validates, enforces business rules, and persists a new or updated attendee.
 */
export async function registerAttendee(
  fd: FormData
): Promise<ActionState> {
  const { profile, error: authError } = await authorize();
  if (!profile) return { error: authError };

  const convention = await getActiveConvention();
  if (!convention) return { error: "No active convention found." };

  const raw = {
    id: clean(fd.get("id")) || undefined,
    convention_id: convention.id,
    full_name: normalise(fd.get("full_name") as string),
    occupation: normalise(fd.get("occupation") as string),
    district: normalise(fd.get("district") as string),
    church: normalise(fd.get("church") as string),
    gender: clean(fd.get("gender")),
    residency: clean(fd.get("residency")),
    amount_paid: fd.get("amount_paid"),
    payment_method: clean(fd.get("payment_method")),
    phone: clean(fd.get("phone")),
    notes: clean(fd.get("notes")),
    allow_duplicate: clean(fd.get("allow_duplicate")),
  };

  const parsed = attendeeSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const data = parsed.data;
  const { id, allow_duplicate, ...row } = data;

  // Business rule: registerers may only edit records they captured.
  const existing = id ? await getAttendeeById(id) : null;
  if (id) {
    if (!existing) return { error: "Record not found." };
    if (profile.role === "registerer" && existing.created_by !== profile.id) {
      return { error: "You can only edit records you registered." };
    }
  }

  // Business rule: only a system admin can waive the fee (an existing waiver
  // may be kept by whoever edits the record), and a waived fee is UGX 0.
  if (data.payment_method === "Waived") {
    if (!ADMIN.includes(profile.role) && existing?.payment_method !== "Waived") {
      return { error: "Only a system admin can waive the fee." };
    }
    row.amount_paid = 0;
  }

  // Business rule: fee cap enforcement
  const expectedFee =
    data.residency === "Resident"
      ? convention.fee_resident
      : convention.fee_non_resident;
  if (data.amount_paid > expectedFee && data.payment_method !== "Waived") {
    return {
      error: `Amount paid (${data.amount_paid.toLocaleString()}) exceeds the ${
        data.residency
      } fee of UGX ${expectedFee.toLocaleString()}.`,
    };
  }

  // Business rule: duplicate prevention on new registrations
  if (!id && allow_duplicate !== "yes") {
    const isDuplicate = await checkDuplicateAttendee(
      data.full_name,
      data.church,
      convention.id
    );
    if (isDuplicate) {
      return {
        error: `${data.full_name} from ${data.church} is already registered. Tick "Allow duplicate" if this is a different person.`,
      };
    }
  }

  if (id && existing) {
    // Keep the record in the convention it was registered for.
    const { error } = await updateAttendee(id, { ...row, convention_id: existing.convention_id });
    if (error) return { error };
    return { ok: "updated" }; // caller handles redirect
  }

  const { error } = await insertAttendee({ ...row, created_by: profile.id });
  if (error) return { error };

  return { ok: `✓ ${data.full_name} registered successfully.` };
}

export async function removeAttendee(id: string): Promise<ActionState> {
  const { error } = await authorize(ADMIN);
  if (error) return { error };
  return deleteAttendee(id);
}

export async function performCheckIn(id: string): Promise<ActionState> {
  const { error: authError } = await authorize(MANAGEMENT);
  if (authError) return { error: authError };

  const { error, alreadyCheckedIn } = await checkInAttendeeRepo(id);
  if (error) return { error };
  if (alreadyCheckedIn) return { error: "Already checked in." };
  return { ok: "Checked in!" };
}
