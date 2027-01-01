// Compare calendar dates, independent of the viewer's local clock and time zone.
export function daysUntilWedding(
  date: string,
  timeZone: string,
  now = new Date(),
) {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return (Date.parse(date) - Date.parse(today)) / 86400000;
}
