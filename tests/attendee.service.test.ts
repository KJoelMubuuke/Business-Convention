import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/repositories/profile.repository", () => ({ getProfile: vi.fn() }));
vi.mock("../lib/repositories/convention.repository", () => ({ getActiveConvention: vi.fn() }));
vi.mock("../lib/repositories/attendee.repository", () => ({
  getAttendeeById: vi.fn(),
  insertAttendee: vi.fn(async () => ({ error: null })),
  updateAttendee: vi.fn(async () => ({ error: null })),
  deleteAttendee: vi.fn(async () => ({})),
  checkDuplicateAttendee: vi.fn(async () => false),
  checkInAttendee: vi.fn(async () => ({ error: null, alreadyCheckedIn: true })),
}));

import * as attendees from "../lib/repositories/attendee.repository";
import { getActiveConvention } from "../lib/repositories/convention.repository";
import { getProfile } from "../lib/repositories/profile.repository";
import { performCheckIn, registerAttendee, removeAttendee } from "../lib/services/attendee.service";
import type { Role } from "../lib/domain/types";

const signIn = (role: Role) =>
  vi.mocked(getProfile).mockResolvedValue({ id: "me", full_name: "Me", role });

function form(changes: Record<string, string> = {}) {
  const fd = new FormData();
  const values = {
    full_name: "sarah namuli", district: "Kampala", church: "Central", occupation: "Trader",
    gender: "Female", residency: "Resident", amount_paid: "20000", payment_method: "Cash", ...changes,
  };
  for (const [name, value] of Object.entries(values)) fd.set(name, value);
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  signIn("registerer");
  vi.mocked(getActiveConvention).mockResolvedValue({
    id: "7b1f3c52-9d0e-4a3b-8f6a-0d9f2b8c1e11", year: 2026, title: "12th",
    fee_resident: 40000, fee_non_resident: 30000, is_active: true,
  });
});

describe("registering", () => {
  it("saves a tidy record under the signed-in user", async () => {
    expect(await registerAttendee(form())).toHaveProperty("ok");
    expect(attendees.insertAttendee).toHaveBeenCalledWith(
      expect.objectContaining({ full_name: "Sarah Namuli", amount_paid: 20000, created_by: "me" })
    );
  });

  it("asks before registering the same person twice", async () => {
    vi.mocked(attendees.checkDuplicateAttendee).mockResolvedValueOnce(true);
    expect(await registerAttendee(form())).toHaveProperty("error");
    expect(attendees.insertAttendee).not.toHaveBeenCalled();
  });

  it("refuses visitors who are not signed in", async () => {
    vi.mocked(getProfile).mockResolvedValue(null);
    expect(await registerAttendee(form())).toHaveProperty("error");
  });
});

describe("permissions", () => {
  it("only a system admin can delete a record", async () => {
    signIn("supervisor");
    expect(await removeAttendee("1")).toHaveProperty("error");
    expect(attendees.deleteAttendee).not.toHaveBeenCalled();
  });

  it("a registerer cannot check people in", async () => {
    expect(await performCheckIn("1")).toHaveProperty("error");
    expect(attendees.checkInAttendee).not.toHaveBeenCalled();
  });

  it("a second check-in is reported", async () => {
    signIn("supervisor");
    expect(await performCheckIn("1")).toEqual({ error: "Already checked in." });
  });
});
