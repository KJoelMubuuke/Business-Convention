/**
 * Supabase returns at most 1,000 rows per request (the project's "Max rows"
 * setting) and silently drops the rest. Totals, dashboards and exports built
 * from one request are therefore wrong once a convention passes that size.
 *
 * Pass a function that builds the query for one page — it must have a stable
 * order — and this keeps requesting pages until one comes back empty.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
  pageSize = 1000
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + pageSize - 1);
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return rows;
    rows.push(...data);
  }
}
