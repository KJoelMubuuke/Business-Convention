import { NextRequest } from "next/server";
import { createClient } from "../../../lib/supabase/server";
import { fetchAll } from "../../../lib/supabase/fetch-all";
import { getActiveConvention } from "../../../lib/repositories/convention.repository";
import { MANAGEMENT, authorize } from "../../../lib/services/authorization.service";
import type { Attendee } from "../../../lib/types";

const HEADERS: (keyof Attendee)[] = [
  "full_name", "occupation", "district", "church", "gender", "residency",
  "amount_paid", "payment_method", "phone", "notes", "checked_in_at", "created_at",
];

function esc(v: unknown): string {
  let s = String(v ?? "");
  // A cell starting with = + - @ is run as a formula by Excel and Sheets.
  // Plain numbers and phone numbers such as +256 700 000000 are left alone.
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s()-]+$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(_req: NextRequest) {
  const { error: authError } = await authorize(MANAGEMENT);
  if (authError) return new Response(authError, { status: 403 });

  const convention = await getActiveConvention();
  if (!convention) return new Response("No active convention", { status: 404 });

  const supabase = await createClient();
  const rows = await fetchAll<Attendee>((from, to) =>
    supabase
      .from("attendees")
      .select("*")
      .eq("convention_id", convention.id)
      .order("full_name")
      .order("id")
      .range(from, to)
  );

  const csv = [
    HEADERS.join(","),
    ...rows.map((r) => HEADERS.map((h) => esc(r[h])).join(",")),
  ].join("\n");

  return new Response("\uFEFF" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="convention-${convention.year}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
