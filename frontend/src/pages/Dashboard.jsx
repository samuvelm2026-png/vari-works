import {useLanguage} from "../locale/Language";
import { Trends } from "../business/InvoiceTrend";
import { api } from "../api/client";
import { Metrics } from "../business/shared";
import Skeleton from "../components/ui/Skeleton";
import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  TrendingUp,
  Wallet,
  Clock3,
  AlarmClock,
  Receipt,
  Files,
  Landmark,
  Percent,
  ArrowRight,
} from "lucide-react";
import { Preferences } from "../components/WorkspaceTools";
import { useCompany } from "../context/CompanyContext";
import { reportsApi, complianceApi } from "../api/modules";

import { useBook, Alert, Grid, sum } from "../business/shared";
import "./dashboard.css";

const fmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const amount = (n) => (n == null ? "—" : "₹" + fmt.format(n));
function Overview({ b, summary }) {
  const {t}=useLanguage();
  const live = b.invoices.filter((i) => i.status !== "cancelled");
  const sales = live.filter((i) => i.direction === "sales");
  const cards = [
    [
      "Total sales",
      amount(sum(sales, (i) => i.grand_total)),
      TrendingUp,
      "/invoices?direction=sales",
    ],
    [
      "Received, net",
      amount(sum(sales, (i) => i.paid)),
      Wallet,
      "/collections",
    ],
    [
      "Receivables",
      amount(sum(sales, (i) => i.open)),
      Clock3,
      "/collections?view=Open",
    ],
    [
      "Overdue",
      amount(
        sum(
          sales.filter((i) => i.late),
          (i) => i.open,
        ),
      ),
      AlarmClock,
      "/collections?view=Overdue",
    ],
    [
      "Total expenses",
      amount(
        sum(
          b.list("expenses"),
          (r) => Number(r.data.amount) + Number(r.data.tax),
        ),
      ),
      Receipt,
      "/expenses",
    ],
    [
      "Total invoices",
      fmt.format(summary?.total_invoices ?? live.length),
      Files,
      "/invoices",
    ],
    [
      "CGST collected",
      amount(summary?.tax_distribution?.cgst),
      Landmark,
      "/reports",
    ],
    [
      "IGST collected",
      amount(summary?.tax_distribution?.igst),
      Percent,
      "/reports",
    ],
  ];
  return (
    <section className="dash-kpis" aria-label="Company totals">
      {cards.map(([label, value, Glyph, path]) => (
        <Link key={label} to={path} title={t(label) + " · " + value}>
          <div className="metric-heading">
            <span>{t(label)}</span>
            <Glyph size={16} aria-hidden="true" />
          </div>
          <strong
            style={{ fontSize: value.length > 10 ? "0.93rem" : undefined }}
          >
            {value}
          </strong>
        </Link>
      ))}
    </section>
  );
}
function Comparison({ b, months, change }) {
  const now = new Date();
  const periods = Array.from({ length: months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - months + i + 1, 1);
    return {
      key: d.toLocaleDateString("sv-SE").slice(0, 7),
      label: d.toLocaleString("en-IN", { month: "short" }),
      values: [0, 0],
    };
  });
  const lookup = new Map(periods.map((m) => [m.key, m.values]));
  function add(date, k, n) {
    const a = lookup.get(date?.slice(0, 7));
    if (a) a[k] += Math.round(Number(n) * 100) / 100;
  }
  for (const e of b.list("expenses"))
    add(e.data.day, 0, +e.data.amount + +e.data.tax);
  for (const i of b.invoices)
    if (i.direction === "purchase" && i.status !== "cancelled")
      add(i.invoice_date, 1, i.grand_total);
  const peak = Math.max(...periods.flatMap((m) => m.values));
  const base = 10 ** Math.floor(Math.log10(peak / 4 || 1));
  const step =
    ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => 4 * x * base >= peak) ||
      10) * base;
  return (
    <section className="dash-box">
      <div className="dash-head">
        <h2>Expenses vs purchases</h2>
        <select
          aria-label="Chart period"
          value={months}
          onChange={(e) => change({ months: +e.target.value })}
        >
          {[3, 6, 12].map((n) => (
            <option key={n} value={n}>
              Last {n} months
            </option>
          ))}
        </select>
      </div>
      <div className="dash-legend">
        {["Expenses", "Purchases"].map((t, k) => (
          <Link key={t} to={k ? "/invoices?direction=purchase" : "/expenses"}>
            <i />
            {t} <b>{amount(sum(periods, (m) => m.values[k]))}</b>
          </Link>
        ))}
      </div>
      {peak ? (
        <div className="dash-scroll">
          <div className="dash-plot" style={{ minWidth: months * 48 + 76 }}>
            <div className="dash-axis">
              {[4, 3, 2, 1, 0].map((y) => (
                <span key={y}>{amount(y * step)}</span>
              ))}
            </div>
            <div className="dash-bars">
              {periods.map(({ key, label, values }, j) => (
                <div
                  key={key}
                  tabIndex={0}
                  aria-label={
                    key +
                    " Expenses " +
                    amount(values[0]) +
                    " Purchases " +
                    amount(values[1])
                  }
                >
                  {values.map((v, k) => (
                    <i
                      key={k}
                      style={{
                        height: v
                          ? "max(2px," + (v / (step * 4)) * 100 + "%)"
                          : 0,
                      }}
                    />
                  ))}
                  <span>
                    {label}
                    {!j || label === "Jan" ? " ’" + key.slice(2, 4) : ""}
                  </span>
                  <small>
                    {label} {key.slice(0, 4)}
                    <br />
                    Expenses {amount(values[0])}
                    <br />
                    Purchases {amount(values[1])}
                  </small>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <p className="dash-empty">
          No expenses or purchases recorded for these months.
        </p>
      )}
    </section>
  );
}
export default function Dashboard() {
  const {t}=useLanguage();
  const { activeCompanyId, loading } = useCompany();
  const { prefs, change } = useContext(Preferences);
  const b = useBook();
  const [chart, choose] = useState(0);
  const [books, bookInfo] = useState(null);
  const [summary, report] = useState(null),
    [deadlines, calendar] = useState(null),
    [error, fail] = useState("");
  useEffect(() => {
    if (!activeCompanyId || loading) return;
    let ok = true;
    bookInfo(null);
    api
      .get("/books/overview")
      .then((r) => {
        if (ok) bookInfo({ ...r, cid: activeCompanyId });
      })
      .catch(() => {
        if (ok) bookInfo(null);
      });
    reportsApi
      .summary()
      .then((s) => ok && report(s))
      .catch(() => ok && fail("Could not load tax totals."));
    complianceApi
      .calendar()
      .then((d) => ok && calendar(d.deadlines || []))
      .catch(() => ok && calendar(false));
    return () => {
      ok = false;
    };
  }, [activeCompanyId, loading]);
  if (loading) return <Skeleton variant="dashboard" />;
  if (!activeCompanyId)
    return (
      <section className="dash-box">
        <h2>Select a company to see its dashboard</h2>
        <Link className="btn-primary mt-4" to="/companies">
          Open companies
        </Link>
      </section>
    );
  if (!b.ready)
    return b.error ? (
      <Alert text={b.error} />
    ) : (
      <Skeleton variant="dashboard" />
    );
  return (
    <div className="dash-home">
      <Overview b={b} summary={summary} />
      <Alert text={error} />
      <div className="dashMiddle">
        <section className="dash-box chartBox">
          <div className="rangeTabs chartSwitch">
            {["Invoice comparison", "Expenses vs purchases"].map((name, i) => (
              <button
                key={name}
                aria-pressed={chart === i}
                onClick={() => choose(i)}
              >
                {t(name)}
              </button>
            ))}
          </div>
          <div hidden={chart !== 0}>
            <Trends b={b} />
          </div>
          {chart === 1 && (
            <Comparison b={b} months={prefs.months} change={change} />
          )}
        </section>
        <section className="dash-box snapshot">
          <h2>{t("Business snapshot")}</h2>
          {books?.cid === activeCompanyId && (
            <Metrics
              values={[
                [t("Net profit · FY to date"), amount(books.net), "/financials"],
                [t("Stock value"), amount(books.stock), "/inventory"],
                [t("Batches to reorder"), books.low, "/inventory"],
                [
                  t("Unmatched statement rows"),
                  books.pending,
                  "/bank-reconciliation",
                ],
              ]}
            />
          )}
          {!books && <Link to="/financials">Open financial reports →</Link>}
        </section>
      </div>
      <div className={"dash-lower " + (prefs.deadlines ? "" : "dash-wide")}>
        <section className="dash-box">
          <div className="dash-head">
            <h2>{t("Recent invoices")}</h2>
            <Link to="/invoices">
              {t("View all")} <ArrowRight size={15} />
            </Link>
          </div>
          <Grid
            labels={["Invoice", "Party", "Date", "Total", "Status"].map(t)}
            rows={b.invoices.slice(0, prefs.count).map((i) => [
              <Link to={"/invoices/" + i.id}>{i.invoice_number}</Link>,
              i.party_name,
              i.invoice_date,
              amount(i.grand_total),
              b.write && i.open>0 && !["draft","cancelled"].includes(i.status)
              ? <Link to={"/invoices/"+i.id+"?record=1"}>{i.stage} · {i.direction==="purchase"?"Pay":"Collect"} ↗</Link>
              : <span className="dash-status" data-stage={i.stage}>
                {i.stage}
              </span>,
            ])}
            empty="No invoices yet."
          />
        </section>
        {prefs.deadlines && (
          <section className="dash-box">
            <div className="dash-head">
              <h2>{t("GST deadlines")}</h2>
              <Link to="/compliance">
                {t("Calendar")} <ArrowRight size={15} />
              </Link>
            </div>
            {deadlines?.length ? (
              deadlines.slice(0, 4).map((d, i) => (
                <Link className="dash-due" key={i} to="/compliance">
                  <strong>{d.return_type}</strong>
                  <span>{d.due_date}</span>
                </Link>
              ))
            ) : (
              <p className="dash-empty">
                {deadlines === false
                  ? "Could not load dates."
                  : deadlines
                    ? "No upcoming deadlines."
                    : "Loading…"}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
