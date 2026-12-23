import { api } from "../api/client";
import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useBook, Grid, Alert, money, today } from "./shared";
import Exports from "./Exports";
import { active, period, previous, within, sumBy, checks } from "./Analysis";
const tabs = [
  "Invoices",
  "Customers",
  "Vendors",
  "Quotes",
  "Payments",
  "GST checks",
];
export function Trends({ b }) {
  const [mode, change] = useState("Month"),
    [dates, set] = useState(period("Month"));
  const [a, z] = dates,
    valid = a && z && a <= z;
  const prior = valid
    ? mode === "Custom"
      ? previous(a, z)
      : period(mode, -1)
    : null;
  const invoices = b.invoices.filter(active);
  const values = ["sales", "purchase"].map((side) => [
    side,
    ...[dates, prior].map((range) =>
      range
        ? sumBy(
            invoices.filter(
              (i) => i.direction === side && within(i.invoice_date, ...range),
            ),
            (i) => i.grand_total,
          )
        : 0,
    ),
  ]);
  const max = Math.max(1, ...values.flatMap((v) => v.slice(1)));
  return (
    <section className="vw-panel">
      <div className="vw-bar">
        <h2>Invoice comparison</h2>
        <Link className="btn-secondary" to="/insights">
          Explore reports →
        </Link>
      </div>
      <div className="vw-links">
        {["Month", "Quarter", "Year"].map((x) => (
          <button
            key={x}
            aria-pressed={mode === x}
            style={{ textDecoration: mode === x ? "underline" : "none" }}
            onClick={() => {
              change(x);
              set(period(x));
            }}
          >
            {x}
          </button>
        ))}
        {dates.map((v, j) => (
          <label key={j}>
            {j ? "Through" : "From"}{" "}
            <input
              aria-label={j ? "Comparison end" : "Comparison start"}
              className="input"
              type="date"
              value={v}
              onChange={(e) => {
                change("Custom");
                set(dates.map((x, i) => (i === j ? e.target.value : x)));
              }}
            />
          </label>
        ))}
      </div>
      {valid ? (
        <>
          <p>
            Gross invoices including tax · Select a bar to view the
            transactions. Year uses January–December.
          </p>
          <div className="vw-form">
            {values.map(([side, n, m]) => (
              <div key={side}>
                <strong>
                  {side === "sales" ? "Sales" : "Purchases"} · {money(n - m)}{" "}
                  change
                </strong>
                {[dates, prior].map(([from, to], i) => (
                  <Link
                    key={from}
                    className="block mt-3"
                    to={
                      "/insights?side=" + side + "&start=" + from + "&end=" + to
                    }
                  >
                    <div className="flex justify-between flex-wrap text-sm">
                      <span>
                        {from} – {to}
                      </span>
                      <b>{money(i ? m : n)}</b>
                    </div>
                    <div className="mt-2 h-3 rounded bg-purple-50">
                      <div
                        style={{
                          width: (100 * (i ? m : n)) / max + "%",
                          background: i ? "#b498d3" : "#572575",
                        }}
                        className="h-3 rounded"
                      />
                    </div>
                  </Link>
                ))}
              </div>
            ))}
          </div>
          <Exports
            title="Comparison"
            columns={[
              "Direction",
              a + " to " + z,
              prior.join(" to "),
              "Change",
            ]}
            rows={values.map(([k, x, y]) => [k, x, y, +(x - y).toFixed(2)])}
          />
        </>
      ) : (
        <Alert text="Choose a valid date range." />
      )}
    </section>
  );
}
export default function Insights() {
  const b = useBook(),
    [params] = useSearchParams();
  if (!b.cid) return <Link to="/companies">Choose a company</Link>;
  if (!b.ready) return <p>{b.error || "Loading reports…"}</p>;
  const tab = tabs.includes(params.get("tab")) ? params.get("tab") : tabs[0];
  return (
    <div>
      <div className="vw-bar">
        <h1>Business insights</h1>
        <Link to="/financials">Financial statements →</Link>
      </div>
      <nav className="vw-links">
        {tabs.map((x) => (
          <Link
            key={x}
            style={{ textDecoration: tab === x ? "underline" : "none" }}
            to={"/insights?tab=" + encodeURIComponent(x)}
          >
            {x}
          </Link>
        ))}
      </nav>
      <Report key={b.cid + params.toString()} b={b} tab={tab} params={params} />
    </div>
  );
}
function Report({ b, tab, params }) {
  const [start, from] = useState(params.get("start") || ""),
    [end, to] = useState(params.get("end") || ""),
    [side, direction] = useState(params.get("side") || ""),
    [q, search] = useState(""),
    [status, filter] = useState(""),
    [method, pick] = useState("");
  const valid = !start || !end || start <= end;
  const all = b.invoices.filter(active),
    lookup = new Map(all.map((i) => [i.id, i]));
  const dated = all.filter(
    (i) =>
      within(i.invoice_date, start, end) && (!side || i.direction === side),
  );
  let columns,
    records = [],
    hint = "";
  const invoice = (i) => "/invoices/" + i.id;
  if (tab === "Invoices") {
    columns = [
      "Date",
      "Invoice",
      "Party",
      "Direction",
      "Gross ₹",
      "Open now ₹",
      "Status",
    ];
    records = dated.map((i) => ({
      row: [
        i.invoice_date,
        i.invoice_number,
        i.party_name,
        i.direction,
        +i.grand_total,
        i.open,
        i.stage,
      ],
      link: invoice(i),
      status: i.stage,
    }));
  } else if (["Customers", "Vendors"].includes(tab)) {
    const vendor = tab === "Vendors",
      type = vendor ? "purchase" : "sales";
    columns = [
      "Name",
      "ID",
      "Tags",
      "Invoices",
      "Gross ₹",
      "Open now ₹",
      "Overdue now ₹",
    ];
    const grouped = new Map(
      b
        .list(tab.toLowerCase())
        .map((x) => [
          x.id,
          { name: x.data.name, tags: x.data.tags, items: [] },
        ]),
    );
    for (const i of dated.filter((i) => i.direction === type)) {
      const id = grouped.has(i.billing?.contact) ? i.billing.contact : i.id;
      if (!grouped.has(id))
        grouped.set(id, { name: i.party_name, tags: "Unlinked", items: [] });
      grouped.get(id).items.push(i);
    }
    records = [...grouped]
      .map(([id, { name, tags, items }]) => ({
        row: [
          name,
          id.slice(0, 8),
          tags || "",
          items.length,
          sumBy(items, (x) => x.grand_total),
          sumBy(items, (x) => x.open),
          sumBy(
            items.filter((i) => i.late),
            (x) => x.open,
          ),
        ],
        items,
      }))
      .sort((x, y) => y.row[4] - x.row[4]);
    hint =
      "Ranked by invoice value. Unlinked invoices appear individually. Search tags to compare a group.";
  } else if (tab === "Quotes") {
    columns = [
      "Quote date",
      "Party",
      "Reference",
      "Valid through",
      "Gross ₹",
      "Status",
    ];
    records = b
      .list("quotes")
      .filter((r) => within(r.data.invoice.invoice_date, start, end))
      .map(({ data: d, state }) => ({
        row: [
          d.invoice.invoice_date,
          d.invoice.party_name,
          d.details.reference || "",
          d.details.due || "",
          +d.total,
          state,
        ],
        status: state,
        link: d.invoice_id ? "/invoices/" + d.invoice_id : null,
      }));
  } else if (tab === "Payments") {
    columns = [
      "Posted",
      "Invoice",
      "Party",
      "Direction",
      "Kind",
      "Method",
      "Reference",
      "Amount ₹",
      "Cash impact ₹",
    ];
    records = b.ledger
      .filter(
        (e) =>
          within(e.posted, start, end) &&
          lookup.has(e.invoice_id) &&
          (!side || lookup.get(e.invoice_id).direction === side),
      )
      .map((e) => {
        const i = lookup.get(e.invoice_id);
        return {
          row: [
            e.posted,
            i.invoice_number,
            i.party_name,
            i.direction,
            e.kind,
            e.method,
            e.reference,
            +e.amount,
            e.kind === "Credit"
              ? 0
              : (i.direction === "sales" ? 1 : -1) *
                (e.kind === "Payment" ? 1 : -1) *
                Number(e.amount),
          ],
          link: invoice(i),
          status: e.kind,
          method: e.method,
        };
      });
    hint =
      "Payment date · Receipts are positive, outflows negative. Non-cash credits have zero cash impact.";
  } else {
    columns = ["Date", "Invoice", "Party", "GSTIN", "Review reason"];
    records = checks(all)
      .filter(({ i }) => dated.includes(i))
      .map(({ i, issue }) => ({
        row: [
          i.invoice_date,
          i.invoice_number,
          i.party_name,
          i.party_gstin || "",
          issue,
        ],
        status: issue,
        link: invoice(i),
      }));
    hint =
      "Local checks only. A missing GSTIN may be appropriate. Review each flag before making changes.";
  }
  const visible = records.filter(
    (x) =>
      (!status || status === x.status) &&
      (!method || method === x.method) &&
      x.row.join(" ").toLowerCase().includes(q.trim().toLowerCase()),
  );
  const rows = visible.map((r) => r.row);
  const total = (j) => money(sumBy(rows, (r) => r[j]));
  const won = visible.filter((r) => r.status === "Invoiced").length;
  return (
    <section className="vw-panel">
      <h2>{tab}</h2>
      {tab === "Vendors" && <Rates start={start} end={end} />}
      <p>
        {hint ||
          "Issued invoices only. Dates filter invoice issue dates. Open balances reflect all settlements."}
      </p>
      <div className="vw-form">
        <label>
          Search
          <input
            type="search"
            value={q}
            className="input"
            placeholder="Search across columns"
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <label>
          From
          <input
            className="input"
            type="date"
            value={start}
            onChange={(e) => from(e.target.value)}
          />
        </label>
        <label>
          Through
          <input
            className="input"
            type="date"
            value={end}
            onChange={(e) => to(e.target.value)}
          />
        </label>
        {["Invoices", "Payments", "GST checks"].includes(tab) && (
          <label>
            Direction
            <select
              className="input"
              value={side}
              onChange={(e) => direction(e.target.value)}
            >
              <option value="">All directions</option>
              <option value="sales">Sales</option>
              <option value="purchase">Purchase</option>
            </select>
          </label>
        )}
        {["status", "method"].map((k) => {
          let values = [...new Set(records.map((x) => x[k]).filter(Boolean))],
            v = k === "status" ? status : method;
          return values.length || v ? (
            <label key={k}>
              {k === "method"
                ? "Method"
                : tab === "Payments"
                  ? "Kind"
                  : tab === "GST checks"
                    ? "Reason"
                    : "Status"}
              <select
                className="input"
                value={v}
                onChange={(e) =>
                  (k === "status" ? filter : pick)(e.target.value)
                }
              >
                <option value="">All</option>
                {[...new Set([...values, v])].filter(Boolean).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          ) : null;
        })}
      </div>
      <button
        className="btn-secondary"
        onClick={() => {
          from("");
          to("");
          direction("");
          search("");
          filter("");
          pick("");
        }}
      >
        Clear filters
      </button>
      {!valid ? (
        <Alert text="End date must follow the start date." />
      ) : (
        <>
          <div className="vw-bar">
            <strong>
              {rows.length} rows ·{" "}
              {tab === "Payments"
                ? "Net cash " + total(8)
                : tab === "GST checks"
                  ? "Review flags"
                  : tab === "Quotes"
                    ? won +
                      " converted (" +
                      (rows.length
                        ? ((100 * won) / rows.length).toFixed(1)
                        : 0) +
                      "%) · " +
                      total(4)
                    : "Gross " + total(4) + " · Outstanding " + total(5)}
            </strong>
            <Exports
              title={
                tab + " " + (start || "start") + " to " + (end || "latest")
              }
              columns={columns}
              rows={rows}
            />
          </div>
          <Grid
            labels={columns}
            rows={visible.map(({ row, link, items }) =>
              row.map((v, j) =>
                j === 1 && link ? (
                  <Link className="underline" to={link}>
                    {v}
                  </Link>
                ) : j === 3 && items?.length ? (
                  <details>
                    <summary>{v}</summary>
                    {items.map((i) => (
                      <Link
                        key={i.id}
                        className="block underline"
                        to={invoice(i)}
                      >
                        {i.invoice_number}
                      </Link>
                    ))}
                  </details>
                ) : columns[j].includes("₹") ? (
                  money(v)
                ) : (
                  v
                ),
              ),
            )}
          />
        </>
      )}
    </section>
  );
}

function Rates({ start, end }) {
  const [rates, set] = useState([]),
    [sku, pick] = useState(""),
    [err, fail] = useState("");
  useEffect(() => {
    let live = true;
    api
      .get("/insights/rates")
      .then((rows) => live && set(rows))
      .catch((e) => live && fail(e.message));
    return () => {
      live = false;
    };
  }, []);
  const key = (r) =>
    (r.item_id || r.description.trim().toLowerCase()) + "|" + r.unit;
  const items = new Map(
    rates.map((r) => [
      key(r),
      r.description +
        " · " +
        r.unit +
        (r.item_id ? " · " + r.item_id.slice(0, 8) : " · free text"),
    ]),
  );
  const rows = rates
    .filter((r) => key(r) === sku && within(r.invoice_date, start, end))
    .map((r) => [
      r.party_name,
      r.invoice_date,
      r.invoice_number,
      +r.quantity,
      Number((r.taxable_value / r.quantity).toFixed(4)),
    ])
    .sort((a, b) => a[4] - b[4]);
  const columns = ["Vendor", "Date", "Purchase", "Units", "Net rate ₹"];
  return (
    <details className="mt-3">
      <summary>Compare vendor rates by item</summary>
      <p>
        Uses the date range below across all vendors. Net rate is taxable value
        per unit. Free-text lines match by description and unit only.
      </p>
      <Alert text={err} />
      <select
        aria-label="Compare product"
        className="input"
        value={sku}
        onChange={(e) => pick(e.target.value)}
      >
        <option value="">
          {items.size ? "Choose a purchased item" : "No recorded purchases"}
        </option>
        {[...items].map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      {sku && (
        <>
          <Exports title="Vendor rates" columns={columns} rows={rows} />
          <Grid labels={columns} rows={rows} />
        </>
      )}
    </details>
  );
}
