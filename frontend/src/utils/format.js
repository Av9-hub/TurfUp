export const money = (p) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: p % 100 ? 2 : 0,
  }).format(p / 100);
export const day = (n = 0) =>
  new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
export const dateTime = (t) =>
  new Date(t).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const interval = (s) =>
  dateTime(s.startTime) +
  " – " +
  (dateTime(s.endTime).split(",")[0] === dateTime(s.startTime).split(",")[0]
    ? dateTime(s.endTime).split(",").at(-1)
    : dateTime(s.endTime));
