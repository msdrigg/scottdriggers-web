// The site's dated folders are canonical. A draft may also carry a planned
// date in its YAML before it has a dated folder.
export function draftDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value))
    return null;
  const time = Date.parse(value);
  return Number.isFinite(time) &&
    new Date(time).toISOString().slice(0, 10) === value
    ? value
    : null;
}

const format = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
export function dateLabel(day) {
  return format.format(new Date(day));
}
export function newestFirst(a, b) {
  return (
    (b.date || "").localeCompare(a.date || "") ||
    (a.title || "").localeCompare(b.title || "")
  );
}
