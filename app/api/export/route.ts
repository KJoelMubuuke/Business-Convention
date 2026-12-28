import { createClient } from "../../../lib/supabase/server";
import { fetchAll } from "../../../lib/supabase/fetch-all";
import { getActiveConvention } from "../../../lib/repositories/convention.repository";
import { MANAGEMENT, authorize } from "../../../lib/services/authorization.service";
import { toCsv } from "../../../lib/domain/csv";
import type { Attendee } from "../../../lib/domain/types";

const HEADERS: (keyof Attendee & string)[] = [
  "full_name", "occupation", "district", "church", "gender", "residency",
  "amount_paid", "payment_method", "phone", "notes", "checked_in_at", "created_at",
];

export async function GET() {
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

  return new Response("\uFEFF" + toCsv(HEADERS, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="convention-${convention.year}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
