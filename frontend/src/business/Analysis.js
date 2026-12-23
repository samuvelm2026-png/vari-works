export const cents = (n) => Math.round(Number(n || 0) * 100);
export const sumBy = (xs, fn) => xs.reduce((n, x) => n + cents(fn(x)), 0) / 100;
export const active = (i) => !["cancelled", "draft"].includes(i.status);
export function period(mode, offset = 0, day = new Date()) {
  const step = { Month: 1, Quarter: 3, Year: 12 }[mode];
  const start = Date.UTC(
    day.getFullYear(),
    Math.floor(day.getMonth() / step) * step + step * offset,
    1,
  );
  const iso = (n) => new Date(n).toISOString().slice(0, 10);
  return [
    iso(start),
    iso(
      Date.UTC(
        day.getFullYear(),
        Math.floor(day.getMonth() / step) * step + step * (offset + 1),
        0,
      ),
    ),
  ];
}
export function previous(start, end) {
  const len = Date.parse(end) - Date.parse(start) + 86400000;
  return [Date.parse(start) - len, Date.parse(start) - 86400000].map((t) =>
    new Date(t).toISOString().slice(0, 10),
  );
}
export const within = (x, a, b) => !!x && (!a || x >= a) && (!b || x <= b);
export function checks(invoices) {
  const counts = new Map();
  const key = (i) =>
    [
      i.party_gstin || i.party_name,
      i.supplier_invoice_number?.trim().toUpperCase(),
      Number(i.invoice_date.slice(0, 4)) -
        (i.invoice_date.slice(5, 7) < "04" ? 1 : 0),
    ].join("|");
  for (const i of invoices)
    if (i.direction === "purchase" && i.supplier_invoice_number)
      counts.set(key(i), (counts.get(key(i)) || 0) + 1);
  return invoices.flatMap((i) => {
    const issues = [];
    if (i.party_gstin) {
      if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(i.party_gstin))
        issues.push("Check GSTIN format");
      if (
        i.party_state_code &&
        i.party_state_code !== i.party_gstin.slice(0, 2)
      )
        issues.push("State differs from GSTIN");
    }
    if (i.direction === "purchase") {
      if (!i.party_gstin) issues.push("Review supplier registration");
      if (!i.supplier_invoice_number) issues.push("Supplier reference missing");
      else if (counts.get(key(i)) > 1)
        issues.push("Possible duplicate purchase");
    }
    if (cents(i.igst_amount) && (cents(i.cgst_amount) || cents(i.sgst_amount)))
      issues.push("Mixed IGST and local tax");
    if (
      [
        i.taxable_value,
        i.igst_amount,
        i.cgst_amount,
        i.sgst_amount,
        i.round_off,
      ].reduce((s, n) => s + cents(n), 0) !== cents(i.grand_total)
    )
      issues.push("Total differs from tax breakdown");
    return issues.map((issue) => ({ i, issue }));
  });
}
