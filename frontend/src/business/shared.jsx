import { money } from "./amount";
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useCompany } from "../context/CompanyContext";
import {
  Plus,
  Search,
  ArrowUpRight,
  Users,
  Package,
  ClipboardList,
  FileClock,
  Receipt,
  Wallet,
  NotebookPen,
  Clock,
  Repeat,
  Truck,
  ChartColumn,
  Building2,
  Palette,
  ShoppingBag,
  MessagesSquare,
  FileText,
  Globe,
} from "lucide-react";

export const groups = [
  [
    "Sales",
    [
      ["customers", "Customers", Users],
      ["items", "Items & services", Package],
      ["quotes", "Quotes", ClipboardList],
      ["proformas", "Proforma Invoices", FileClock],
      ["invoices", "Invoices", FileText],
      ["collections", "Payments & credits", Wallet],
      ["recurring", "Recurring invoices", Repeat],
      ["challans", "Delivery challans", Truck],
    ],
  ],
  [
    "Purchases & work",
    [
      ["vendors", "Vendors", Building2],
      ["orders", "Purchase orders", ShoppingBag],
      ["expenses", "Expenses", Receipt],
      ["projects", "Projects", ClipboardList],
      ["time", "Timesheets", Clock],
    ],
  ],
  [
    "Business tools",
    [
      ["analytics", "Business reports", ChartColumn],
      ["messages", "Client messages", MessagesSquare],
      ["branding", "Invoice design", Palette],
      ["portal", "Customer portal", Globe],
    ],
  ],
].map(([label, list]) => ({
  label,
  items: list.map(([id, label, symbol]) => ({
    to: "/" + id,
    icon: id,
    symbol,
    label,
  })),
}));
export const names = Object.fromEntries(
  groups.flatMap((g) => g.items.map((x) => [x.icon, x.label])),
);
names.drafts = "Drafts";
export const today = () => new Date().toLocaleDateString("sv-SE");
export { money };
export const sum = (arr, f) => arr.reduce((a, r) => a + Number(f(r) || 0), 0);
export function csv(name, rows) {
  const field = (v) => {
    let s = String(v ?? "");
    if (/^[\s]*[+\-=@]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      ["\ufeff" + rows.map((r) => r.map(field).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export const errorText = (e) =>
  Array.isArray(e.detail)
    ? e.detail.map((x) => x.loc.slice(1).join(" ") + " " + x.msg).join(", ")
    : e.message;
export function balances(invoices, ledger) {
  const totals = new Map();
  for (const e of ledger) {
    const v = totals.get(e.invoice_id) || { paid: 0, credit: 0 };
    const n = Math.round(Number(e.amount) * 100);
    if (e.kind.includes("Credit")) v.credit += n;
    if (e.kind !== "Credit") v.paid += e.kind === "Payment" ? n : -n;
    totals.set(e.invoice_id, v);
  }
  return invoices.map((i) => {
    const v = totals.get(i.id) || { paid: 0, credit: 0 };
    const open = (Math.round(i.grand_total * 100) - v.paid - v.credit) / 100;
    const due = i.billing?.due;
    const late = due && open > 0 && due < today() && i.status !== "cancelled";
    return {
      ...i,
      open: i.status === "cancelled" ? 0 : open,
      paid: v.paid / 100,
      credit: v.credit / 100,
      late,
      due,
      stage:
        i.status === "cancelled"
          ? "Cancelled"
          : late
            ? "Overdue"
            : i.payment_status !== "unpaid"
              ? i.payment_status
              : i.billing?.viewed
                ? "Viewed"
                : i.billing?.sent
                  ? "Sent"
                  : "Issued",
    };
  });
}
export function useBook(refreshToken = false) {
  const { activeCompanyId, activeCompany } = useCompany();
  const [book, set] = useState(null),
    [error, err] = useState(""),
    [version, refresh] = useState(0),
    [busy, lock] = useState(false);
  useEffect(() => {
    let alive = true;
    err("");
    if (activeCompanyId)
      api
        .get("/business")
        .then((b) => {
          if (alive)
            set({
              ...b,
              invoices: balances(b.invoices, b.ledger),
              cid: activeCompanyId,
            });
        })
        .catch((e) => alive && err(errorText(e)));
    return () => (alive = false);
  }, [activeCompanyId, version, refreshToken]);
  const data = book?.cid === activeCompanyId ? book : null;
  async function run(fn, then) {
    if (busy) return;
    lock(true);
    err("");
    try {
      const value = await fn();
      refresh((v) => v + 1);
      window.dispatchEvent(new Event("vw:book-change"));
      then?.(value);
    } catch (e) {
      err(errorText(e));
    } finally {
      lock(false);
    }
  }
  const raw = Array.isArray(data?.records) ? data.records : [];
  const records = raw.filter(
      (r) => r?.data && typeof r.data === "object" && !Array.isArray(r.data),
    ),
    list = (k) => records.filter((x) => x.kind === k);
  return {
    legalName: activeCompany?.legal_name,
    ready: !!data,
    owner: data?.role === "owner",
    write: ["accountant", "owner"].includes(data?.role),
    invalidRecords: raw.filter(
      (r) => !r?.data || typeof r.data !== "object" || Array.isArray(r.data),
    ),
    records,
    list,
    find: (id) => records.find((x) => x.id === id),
    invoices: data?.invoices || [],
    ledger: data?.ledger || [],
    run,
    busy,
    error,
    err,
    cid: activeCompanyId,
    brand: list("branding")[0]?.data,
  };
}
export function Alert({ text }) {
  return text ? (
    <p role="alert" className="vw-alert">
      {text}
    </p>
  ) : null;
}
export function Metrics({ values }) {
  return (
    <div className="vw-metrics">
      {values.map(([k, v, path]) => (
        <Link to={path || "/analytics"} key={k}>
          <span>
            {k} <ArrowUpRight size={14} />
          </span>
          <strong>{v}</strong>
        </Link>
      ))}
    </div>
  );
}
export function Summary({ b, full = false }) {
  const live = b.invoices.filter((i) => i.status !== "cancelled"),
    sales = live.filter((i) => i.direction === "sales"),
    purchases = live.filter((i) => i.direction === "purchase");
  const expenses = sum(
    b.list("expenses"),
    (r) => Number(r.data.amount) + Number(r.data.tax),
  );
  const m = (arr, key) => money(sum(arr, (x) => x[key]));
  return (
    <Metrics
      values={[
        ["Total sales", m(sales, "grand_total"), "/invoices"],
        ["Received, net", m(sales, "paid"), "/collections"],
        ["Receivables", m(sales, "open"), "/collections?view=Open"],
        [
          "Overdue",
          m(
            sales.filter((i) => i.late),
            "open",
          ),
          "/collections?view=Overdue",
        ],
        ["Expenses", money(expenses), "/expenses"],
        ...(full
          ? [
              ["Purchases", m(purchases, "grand_total")],
              ["Payables", m(purchases, "open"), "/collections?view=Payable"],
              ["Sales credits", m(sales, "credit")],
            ]
          : []),
      ]}
    />
  );
}
export function Finder({ value, set }) {
  return (
    <label className="vw-find">
      <Search size={17} />
      <input
        type="search"
        placeholder="Search records"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Grid({ labels, rows, empty = "No matching records." }) {
  return (
    <div className="vw-table">
      <table>
        <thead>
          <tr>
            {labels.map((x) => (
              <th data-heading={x} key={x}>
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td data-heading={labels[j]} key={j}>
                  {v ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <p className="p-8 text-center text-slate-500">{empty}</p>
      )}
    </div>
  );
}
export function Quick() {
  const b = useBook();
  return (
    <div className="mb-5">
      <Alert text={b.error} />
      {b.ready && b.write && !b.invoices.length && (
        <div className="vw-panel">
          <h2>Create your first sale</h2>
          <div className="vw-links">
            <Link to="/customers?new=1">1 · Add customer</Link>
            <Link to="/items?new=1">2 · Add item</Link>
            <Link to="/invoices/new">3 · Create invoice</Link>
          </div>
          <p>
            You can also type the customer and item directly on the invoice.
          </p>
        </div>
      )}
      <div className="vw-links">
        {b.write &&
          [
            ["customers", "Customer"],
            ["items", "Item"],
            ["quotes", "Quote"],
            ["expenses", "Expense"],
            ["time", "Time entry"],
          ].map(([p, t]) => (
            <Link key={p} to={"/" + p + "?new=1"}>
              <Plus size={15} />
              {t}
            </Link>
          ))}
        <Link to="/analytics">
          Business reports <ArrowUpRight size={15} />
        </Link>
      </div>
      {b.ready && (
        <>
          <Summary b={b} />
          <Trends b={b} />
        </>
      )}
    </div>
  );
}
export function printPanel(el) {
  el.classList.add("vw-printing");
  try {
    window.print();
  } finally {
    el.classList.remove("vw-printing");
  }
}
export function Trends({ b }) {
  const now = new Date();
  const data = Array.from({ length: 6 }, (_, n) => {
    const dt = new Date(now.getFullYear(), now.getMonth() - 5 + n, 1);
    const month = dt.toLocaleDateString("sv-SE").slice(0, 7);
    return [
      dt.toLocaleString("en-IN", { month: "short", year: "2-digit" }),
      sum(
        b.invoices.filter(
          (x) =>
            x.direction === "sales" &&
            x.invoice_date.startsWith(month) &&
            x.status !== "cancelled",
        ),
        (i) => i.grand_total,
      ),
    ];
  });
  const max = Math.max(1, ...data.map((row) => row[1]));
  const late = b.invoices.filter((i) => i.late && i.direction === "sales");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="vw-panel">
        <h2>Sales over six months</h2>
        {data.map(([label, n]) => (
          <div key={label} className="flex gap-3 items-center mt-3 text-sm">
            <span className="w-14">{label}</span>
            <div
              className="h-2 rounded-full flex-1"
              style={{ background: "var(--canvas)" }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  background: "var(--plum)",
                  width: (100 * n) / max + "%",
                }}
              />
            </div>
            <span>{money(n)}</span>
          </div>
        ))}
      </section>
      <section className="vw-panel">
        <div className="vw-bar">
          <h2>Overdue sales</h2>
          <Link className="btn-secondary" to="/collections?view=Overdue">
            Review
          </Link>
        </div>
        {[
          [1, 30],
          [31, 60],
          [61, 90],
          [91, Infinity],
        ].map(([low, high]) => (
          <div className="vw-bar border-t pt-2" key={low}>
            <span>{low === 91 ? "Over 90" : low + "–" + high} days</span>
            <strong>
              {money(
                sum(
                  late.filter((x) => {
                    const days =
                      (Date.parse(today()) - Date.parse(x.due)) / 86400000;
                    return days >= low && days <= high;
                  }),
                  (x) => x.open,
                ),
              )}
            </strong>
          </div>
        ))}
      </section>
    </div>
  );
}
