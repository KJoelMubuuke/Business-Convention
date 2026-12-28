import type { Role } from "./types";

/** What the rules need to know. No database or framework types. */
export type Registration = {
  actor: { id: string; role: Role };
  /** The saved record when editing, null for a new registration. */
  existing: { created_by: string | null; payment_method: string } | null;
  fees: { fee_resident: number; fee_non_resident: number };
  residency: "Resident" | "Non-Resident";
  paymentMethod: string;
  amountPaid: number;
};

export type Decision = { error: string } | { amountPaid: number };

/** Decides whether a registration may be saved, and the amount to record. */
export function decideRegistration(r: Registration): Decision {
  if (r.existing && r.actor.role === "registerer" && r.existing.created_by !== r.actor.id) {
    return { error: "You can only edit records you registered." };
  }

  if (r.paymentMethod === "Waived") {
    // An existing waiver may be kept by whoever edits the record.
    const mayWaive = r.actor.role === "system_admin" || r.existing?.payment_method === "Waived";
    return mayWaive ? { amountPaid: 0 } : { error: "Only a system admin can waive the fee." };
  }

  const fee = r.residency === "Resident" ? r.fees.fee_resident : r.fees.fee_non_resident;
  if (r.amountPaid > fee) {
    return {
      error: `Amount paid (${r.amountPaid.toLocaleString()}) exceeds the ${
        r.residency
      } fee of UGX ${fee.toLocaleString()}.`,
    };
  }
  return { amountPaid: r.amountPaid };
}
