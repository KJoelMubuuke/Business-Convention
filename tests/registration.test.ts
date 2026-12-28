import { describe, expect, it } from "vitest";
import { decideRegistration, type Registration } from "../lib/domain/registration";

const registration = (changes: Partial<Registration> = {}): Registration => ({
  actor: { id: "me", role: "registerer" },
  existing: null,
  fees: { fee_resident: 40000, fee_non_resident: 30000 },
  residency: "Resident",
  paymentMethod: "Cash",
  amountPaid: 40000,
  ...changes,
});

describe("fees", () => {
  it("accepts part payments up to the fee", () => {
    expect(decideRegistration(registration({ amountPaid: 0 }))).toEqual({ amountPaid: 0 });
    expect(decideRegistration(registration())).toEqual({ amountPaid: 40000 });
  });

  it("refuses more than the fee for the attendee's residency", () => {
    expect(decideRegistration(registration({ amountPaid: 40001 }))).toHaveProperty("error");
    expect(decideRegistration(registration({ residency: "Non-Resident", amountPaid: 30001 }))).toHaveProperty("error");
  });
});

describe("waivers", () => {
  it("only a system admin can waive the fee, and nothing is recorded as paid", () => {
    const waived = { paymentMethod: "Waived", amountPaid: 40000 };
    expect(decideRegistration(registration(waived))).toHaveProperty("error");
    expect(
      decideRegistration(registration({ ...waived, actor: { id: "boss", role: "system_admin" } }))
    ).toEqual({ amountPaid: 0 });
  });

  it("an existing waiver survives an edit", () => {
    const existing = { created_by: "me", payment_method: "Waived" };
    expect(decideRegistration(registration({ paymentMethod: "Waived", existing }))).toEqual({ amountPaid: 0 });
  });
});

describe("ownership", () => {
  const existing = { created_by: "someone else", payment_method: "Cash" };

  it("a registerer cannot edit another person's record", () => {
    expect(decideRegistration(registration({ existing }))).toHaveProperty("error");
  });

  it("a supervisor can", () => {
    expect(
      decideRegistration(registration({ existing, actor: { id: "s", role: "supervisor" } }))
    ).toEqual({ amountPaid: 40000 });
  });
});
