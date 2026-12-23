export function money(n: number | string) {
  return "UGX " + Number(n).toLocaleString("en-UG");
}

export function clean(v: FormDataEntryValue | string | null | undefined): string {
  return String(v ?? "").trim().replace(/\s+/g, " ");
}

export function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/(^|[\s\-'])(\w)/g, (_m, a, b) => a + b.toUpperCase());
}

/**
 * Makes free text safe to put inside a Supabase `.or("col.ilike.%…%")` filter.
 * Commas, brackets and quotes are filter syntax there, and % / * are
 * wildcards, so a search for "Kampala, Central" would otherwise break the query.
 */
export function searchTerm(s: string): string {
  return clean(s).replace(/[,()"\\%*]/g, " ").replace(/\s+/g, " ").trim();
}

export function normalise(s: string): string {
  return titleCase(clean(s));
}

export function formatDate(ts: string): string {
  return new Date(ts).toLocaleDateString("en-UG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
