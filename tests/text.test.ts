import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "../lib/domain/csv";
import { normalise, searchTerm } from "../lib/domain/format";
import { attendeeSchema } from "../lib/domain/schema";

describe("CSV export", () => {
  it("stops spreadsheet formulas but keeps phone numbers", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("+256 700 000000")).toBe("+256 700 000000");
  });

  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell('Kampala, "Central"')).toBe('"Kampala, ""Central"""');
  });

  it("writes a header and one line per row, with empty cells for null", () => {
    expect(toCsv(["name", "phone"], [{ name: "Sarah", phone: null }])).toBe("name,phone\nSarah,");
  });
});

describe("text", () => {
  it("tidies names so that duplicates are recognised", () => {
    expect(normalise("  sarah   NAMULI-o'neil ")).toBe("Sarah Namuli-O'Neil");
  });

  it("removes characters that would change a database filter", () => {
    expect(searchTerm("Kampala, (Central)%")).toBe("Kampala Central");
  });
});

describe("attendee form", () => {
  const form = {
    convention_id: "7b1f3c52-9d0e-4a3b-8f6a-0d9f2b8c1e11",
    full_name: "Sarah Namuli", district: "Kampala", church: "Central",
    gender: "Female", residency: "Resident", amount_paid: "20000",
  };

  it("converts the amount to a number and defaults to cash", () => {
    expect(attendeeSchema.parse(form)).toMatchObject({ amount_paid: 20000, payment_method: "Cash" });
  });

  it("refuses negative amounts and unknown options", () => {
    expect(attendeeSchema.safeParse({ ...form, amount_paid: "-1" }).success).toBe(false);
    expect(attendeeSchema.safeParse({ ...form, residency: "Visitor" }).success).toBe(false);
  });
});
