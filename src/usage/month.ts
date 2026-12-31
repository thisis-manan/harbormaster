/** The start and end of a "YYYY-MM" month in UTC. Defaults to the current month. */
export function monthRange(month = new Date().toISOString().slice(0, 7)) {
  const start = new Date(`${month}-01T00:00:00Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { month, start, end };
}
