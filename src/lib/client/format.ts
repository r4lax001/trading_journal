export function money(value: string | number, currency: string, signed = false) {
  const cents = BigInt(value);
  const negative = cents < BigInt(0);
  const absolute = negative ? -cents : cents;
  const symbols: Record<string, string> = { USD: "$", THB: "฿", EUR: "€", GBP: "£" };
  return `${negative ? "−" : signed && cents > BigInt(0) ? "+" : ""}${symbols[currency] ?? currency}${(absolute / BigInt(100)).toLocaleString("en-US")}.${String(absolute % BigInt(100)).padStart(2, "0")}`;
}
export function monthNow() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7); }
export function monthRange(month: string) {
  const [year, m] = month.split("-").map(Number);
  return { from: `${month}-01`, to: `${month}-${new Date(Date.UTC(year, m, 0)).getUTCDate()}` };
}
export function monthLabel(month: string) { return new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }); }
export function shiftMonth(month: string, delta: number) {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1 + delta, 1)).toISOString().slice(0, 7);
}
export function dateLabel(value: string) { return new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }); }
export function toCents(value: string) {
  if (!/^-?\d+(\.\d{1,2})?$/.test(value)) throw new Error("จำนวนเงินต้องมีทศนิยมไม่เกิน 2 ตำแหน่ง");
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = value.replace("-", "").split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(amount) || amount > 1_000_000_000) throw new Error("จำนวนเงินเกินขอบเขตที่รองรับ");
  return negative ? -amount : amount;
}

