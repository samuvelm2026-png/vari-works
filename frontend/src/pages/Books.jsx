import Exports from "../business/Exports";
import { useState, useEffect } from "react";
import { Link, NavLink } from "react-router-dom";
import { api } from "../api/client";
import {
  Alert,
  Grid,
  Metrics,
  csv,
  money,
  today,
  useBook,
  errorText,
} from "../business/shared";

const pages = {
  inventory: "Inventory",
  accounts: "Accounts & journals",
  "bank-reconciliation": "Bank reconciliation",
  financials: "Financial reports",
};
const cash = money;
const dateField = ["day", "Date", "date", today()];
const note = ["reference", "Reference"];
const lotName = (l) => [l.name, l.warehouse, l.batch].join(" · ");
const qty = ["qty", "Quantity", "qty"];
function Table({ title, cols, rows, extra }) {
  return (
    <section className="vw-panel">
      <div className="vw-bar">
        <h2>{title}</h2>
        <Exports
          title={title}
          columns={cols}
          rows={rows.map((row) =>
            row
              .slice(0, cols.length)
              .map((x) => (typeof x === "object" ? "" : x)),
          )}
        />
      </div>
      {extra}
      <Grid labels={cols} rows={rows} />
    </section>
  );
}
function Form({ title, fields, post, path, children }) {
  return (
    <section className="vw-panel">
      <h2>{title}</h2>
      {children}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          let f = e.currentTarget;
          post(path, Object.fromEntries(new FormData(f)), () => f.reset());
        }}
      >
        <div className="vw-form">
          {fields.map(([key, label, type = "text", value]) => (
            <label key={key}>
              {label}
              {Array.isArray(type) ? (
                <select
                  className="input"
                  name={key}
                  required
                  defaultValue={value || ""}
                >
                  <option value="">Select…</option>
                  {type.map((o) => {
                    let [v, t] = Array.isArray(o) ? o : [o, o];
                    return (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <input
                  className="input"
                  name={key}
                  type={type === "qty" ? "number" : type}
                  required={key !== "expiry"}
                  defaultValue={value}
                  min={["qty", "number"].includes(type) ? 0 : undefined}
                  step={type === "qty" ? ".001" : ".01"}
                />
              )}
            </label>
          ))}
        </div>
        <button className="btn-primary">{title}</button>
      </form>
    </section>
  );
}
function Picker({ label, value, change, list }) {
  return (
    <label className="vw-links">
      {label}
      <select
        className="input"
        style={{ width: "auto", maxWidth: "100%" }}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {list.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
function Inventory({ b, d, post }) {
  const [mode, set] = useState("New batch"),
    [search, find] = useState(""),
    [image, show] = useState("");
  const list = d.lots,
    options = list.map((l) => [l.id, lotName(l)]),
    names = Object.fromEntries(options);
  const goods = b
    .list("items")
    .filter((i) => i.data.type === "Goods")
    .map((i) => [i.id, i.data.name + " · " + i.data.sku]);
  const status = (l) =>
    l.expiry && l.expiry < today()
      ? "Expired"
      : Number(l.qty) <= Number(l.minimum)
        ? "Reorder"
        : l.expiry &&
            Date.parse(l.expiry) - Date.parse(today()) <= 30 * 86400000
          ? "Expires soon"
          : "In stock";
  return (
    <>
      <Metrics
        values={[
          [
            "Stock value",
            cash(list.reduce((a, l) => a + Number(l.value), 0)),
            "/inventory",
          ],
          [
            "At reorder level",
            list.filter((l) => +l.qty <= +l.minimum).length,
            "/inventory",
          ],
          [
            "Expired batches",
            list.filter((l) => l.expiry && l.expiry < today()).length,
            "/inventory",
          ],
        ]}
      />
      <Table
        title="Stock by warehouse"
        extra={
          <input
            className="input mb-3"
            placeholder="Search item, warehouse or scan SKU"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        }
        cols={[
          "Item / SKU",
          "Warehouse",
          "Batch",
          "Expiry",
          "Available",
          "Minimum",
          "Value",
          "Status",
          "Label",
        ]}
        rows={list
          .filter((l) =>
            (lotName(l) + " " + (l.sku || l.id.slice(0, 12)))
              .toLowerCase()
              .includes(search.toLowerCase()),
          )
          .map((l) => [
            l.name + " " + l.sku,
            l.warehouse,
            l.batch,
            l.expiry,
            l.qty + " " + l.unit,
            l.minimum,
            cash(l.value),
            status(l),
            <button
              onClick={() =>
                api
                  .get("/books/barcode/" + l.id)
                  .then((r) => show(r.image))
                  .catch((e) => b.err(errorText(e)))
              }
            >
              Barcode
            </button>,
          ])}
      />
      {image && (
        <section className="vw-panel">
          <img alt="Barcode" src={image} />
          <div className="vw-links">
            <a href={image} download="barcode.svg">
              Download SVG
            </a>
            <button onClick={() => show("")}>Close</button>
          </div>
        </section>
      )}
      {b.write && (
        <>
          <Picker
            label="Operation"
            value={mode}
            change={set}
            list={[
              "New batch",
              "Stock in",
              "Stock out",
              "Damage",
              "Transfer",
              "Sales return",
              "Purchase return",
            ]}
          />
          {mode === "New batch" ? (
            <Form
              title="Add batch"
              path="lots"
              post={(p, x, cb) =>
                post(p, { ...x, expiry: x.expiry || null }, cb)
              }
              fields={[
                dateField,
                ["item", "Saved goods", goods],
                ["warehouse", "Warehouse", "text", "Main"],
                ["batch", "Batch"],
                ["expiry", "Expiry (optional)", "date"],
                ["minimum", "Reorder level", "qty", 0],
                ["qty", "Opening quantity", "qty", 0],
                ["cost", "Unit cost (₹)", "number", 0],
              ]}
            >
              <p>
                <Link className="underline" to="/items">
                  Create a goods item
                </Link>{" "}
                first. Use opening stock as of this date. Insert the saved item
                on new invoices to update stock.
              </p>
            </Form>
          ) : (
            <Form
              key={mode}
              title={mode}
              path="move"
              post={(p, x, cb) => post(p, { ...x, reason: mode }, cb)}
              fields={[
                dateField,
                ["lot", "Source batch", options],
                ...(mode === "Transfer"
                  ? [["target", "Destination batch", options]]
                  : []),
                qty,
                ...(["Stock in", "Sales return"].includes(mode)
                  ? [["cost", "Unit cost (₹)", "number"]]
                  : []),
                note,
              ]}
            >
              <p>
                {mode === "Transfer"
                  ? "Create the same batch in the receiving warehouse first."
                  : "Physical stock only. Record any credit or refund separately. For sales returns enter the original cost, not the selling price."}
              </p>
            </Form>
          )}
        </>
      )}
      <Table
        title="Stock movements"
        cols={[
          "Date",
          "Item · location · batch",
          "Type",
          "Quantity",
          "Value",
          "Reference",
        ]}
        rows={d.moves
          .slice()
          .reverse()
          .map((m) => [
            m.day,
            names[m.lot],
            m.reason,
            m.qty,
            cash(m.value),
            m.reference,
          ])}
      />
    </>
  );
}
function Journals({ b, d, post }) {
  const [mode, set] = useState("Journal");
  const names = Object.keys(d.accounts).filter((n) => n !== "Inventory");
  const defaults =
    {
      Asset: ["Fixed assets", "Bank"],
      Depreciation: ["Depreciation", "Accumulated depreciation"],
      Contra: ["Bank", "Cash"],
      Opening: ["Cash", "Capital"],
    }[mode] || [];
  return (
    <>
      {b.write && (
        <>
          <Picker
            label="Entry type"
            value={mode}
            change={set}
            list={["Journal", "Opening", "Contra", "Asset", "Depreciation"]}
          />
          <Form
            key={mode}
            title={"Post " + mode.toLowerCase()}
            post={(p, x, cb) =>
              post(p, { ...x, mode, token: crypto.randomUUID() }, cb)
            }
            path="journal"
            fields={[
              dateField,
              ["dr", "Debit", names, defaults[0]],
              ["cr", "Credit", names, defaults[1]],
              ["amount", "Amount (₹)", "number"],
              mode === "Depreciation"
                ? [
                    "reference",
                    "Asset",
                    d.register
                      .filter((a) => +a.remaining > 0)
                      .map((a) => a.name),
                  ]
                : mode === "Asset"
                  ? ["reference", "Unique asset name / ID"]
                  : note,
            ]}
          >
            <p>
              Invoices, settlements, stock and expenses post automatically.
              Correct manual entries with an opposite journal.
            </p>
          </Form>
          <details>
            <summary className="cursor-pointer">New ledger account</summary>
            <Form
              title="Create account"
              fields={[
                ["name", "Name"],
                [
                  "group",
                  "Group",
                  ["Asset", "Liability", "Equity", "Income", "Expense"],
                ],
              ]}
              path="accounts"
              post={post}
            />
          </details>
        </>
      )}
      <Table
        title="Chart of accounts"
        cols={["Account", "Group", "Debit", "Credit"]}
        rows={Object.entries(d.accounts).map(([a, g]) => [
          a,
          g,
          cash(Math.max(0, d.balances[a])),
          cash(Math.max(0, -d.balances[a])),
        ])}
      />
      <Table
        title="Fixed asset register"
        cols={["Acquired", "Asset", "Cost", "Depreciation", "Carrying value"]}
        rows={d.register.map((a) => [
          a.day,
          a.name,
          cash(a.cost),
          cash(a.cost - a.remaining),
          cash(a.remaining),
        ])}
      />
      {b.owner && (
        <details>
          <summary className="cursor-pointer">Close financial year</summary>
          <Form
            title="Lock books"
            path="close"
            post={post}
            fields={[dateField, ["reference", "Type CLOSE"]]}
          >
            <p>
              Owner only. This permanently locks entries through the selected
              past 31 March. Review the trial balance first.
            </p>
          </Form>
        </details>
      )}
    </>
  );
}
function Bank({ d, b, post }) {
  const linked = new Set(Object.values(d.links)),
    available = Object.values(d.bank).filter((e) => !linked.has(e.id));
  return (
    <>
      <Metrics
        values={[
          ["Statement rows", d.statement.length],
          ["Matched", linked.size],
          ["Statement only", d.statement.length - linked.size],
          ["Books only", available.length],
        ].map((x) => [...x, "/bank-reconciliation"])}
      />
      {b.write && (
        <section className="vw-panel">
          <h2>Import bank statement</h2>
          <p>
            One bank account. CSV or XLSX with Date (YYYY-MM-DD), Reference and
            Amount (+ deposit, − withdrawal) or separate Debit and Credit. Use a
            unique reference for same-day repeats. Exact duplicates are skipped.
          </p>
          <form
            className="vw-links"
            onSubmit={(e) => {
              e.preventDefault();
              post("statement", new FormData(e.currentTarget));
            }}
          >
            <input type="file" name="file" accept=".xlsx,.csv" required />
            <button className="btn-secondary">Import</button>
          </form>
          <button
            className="btn-primary"
            onClick={() => post("match", { mode: "auto" })}
          >
            Match by date, amount and reference
          </button>
        </section>
      )}
      <Table
        title="Statement review"
        cols={[
          "Date",
          "Reference",
          "Amount",
          "Status",
          "Book reference",
          "Action",
        ]}
        rows={d.statement.map((s) => {
          let id = d.links[s.id],
            opts = available.filter((e) => +e.signed === +s.amount);
          return [
            s.day,
            s.reference,
            cash(s.amount),
            id ? "Matched" : "Open",
            id ? d.bank[id]?.reference : "—",
            !b.write ? (
              ""
            ) : id ? (
              <button
                onClick={() => post("match", { mode: "undo", bank: s.id })}
              >
                Undo
              </button>
            ) : opts.length ? (
              <form
                className="vw-links"
                onSubmit={(e) => {
                  e.preventDefault();
                  post("match", {
                    mode: "manual",
                    bank: s.id,
                    entry: e.target.elements.entry.value,
                  });
                }}
              >
                <select className="input" name="entry" required defaultValue="">
                  <option value="">Choose entry</option>
                  {opts.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.day} · {e.reference} · {e.id.slice(0, 6)}
                    </option>
                  ))}
                </select>
                <button>Match</button>
              </form>
            ) : (
              "No equal amount"
            ),
          ];
        })}
      />
      <Table
        title="Unmatched book entries"
        cols={["Date", "Reference", "Type", "Amount"]}
        rows={available.map((e) => [
          e.day,
          e.reference,
          e.source,
          cash(e.signed),
        ])}
      />
    </>
  );
}
function Reports({ d, start, end, apply }) {
  const [tab, choose] = useState("Trial balance"),
    [account, filter] = useState("All");
  const ac = Object.entries(d.accounts),
    bal = d.balances;
  let cols, rows;
  if (tab === "Trial balance") {
    cols = ["Account", "Group", "Debit", "Credit"];
    rows = ac.map(([a, g]) => [
      a,
      g,
      cash(Math.max(0, bal[a])),
      cash(Math.max(0, -bal[a])),
    ]);
    rows.push([
      "Total",
      "",
      cash(Object.values(bal).reduce((s, x) => s + Math.max(0, x), 0)),
      cash(Object.values(bal).reduce((s, x) => s + Math.max(0, -x), 0)),
    ]);
  } else if (tab === "Profit & loss") {
    cols = ["Account", "Group", "Period amount"];
    rows = ac
      .filter(([a, g]) => ["Income", "Expense"].includes(g))
      .map(([a, g]) => [
        a,
        g,
        cash((bal[a] - d.opening[a]) * (g === "Income" ? -1 : 1)),
      ]);
    rows.push(["Net profit", "", "" + cash(d.profit)]);
  } else if (tab === "Balance sheet") {
    cols = ["Account", "Group", "Closing amount"];
    rows = ac
      .filter(([a, g]) => !["Income", "Expense"].includes(g))
      .map(([a, g]) => [a, g, cash(bal[a] * (g === "Asset" ? 1 : -1))]);
    rows.push(
      ["Cumulative earnings", "Equity", cash(d.retained)],
      ["Assets", "", cash(d.assets)],
      ["Liabilities + equity", "", cash(+d.liabilities + +d.equity)],
    );
  } else if (tab === "Cash flow") {
    cols = ["Month", "Cash & bank in", "Cash & bank out", "Net movement"];
    rows = Object.entries(d.cash).map(([m, [i, o]]) => [
      m,
      cash(i),
      cash(o),
      cash(i - o),
    ]);
    rows.push(
      ["Opening", "", "", cash(+d.opening.Cash + +d.opening.Bank)],
      ["Closing", "", "", cash(+bal.Cash + +bal.Bank)],
    );
  } else {
    const a =
      {
        "Bank book": "Bank",
        "Cash book": "Cash",
        Receivables: "Receivables",
        Payables: "Payables",
      }[tab] || account;
    let running = +d.opening[a];
    cols = [
      "Date",
      "Reference",
      "Source",
      "Debit",
      "Credit",
      "Amount",
      ...(a === "All" ? [] : ["Balance (+ Dr / − Cr)"]),
    ];
    rows = d.entries
      .filter((e) => a === "All" || [e.dr, e.cr].includes(a))
      .map((e) => [
        e.day,
        e.reference,
        e.source,
        e.dr,
        e.cr,
        cash(e.amount),
        ...(a === "All"
          ? []
          : [cash((running += e.dr === a ? +e.amount : -e.amount))]),
      ]);
    if (a !== "All")
      rows.unshift(["", "Opening", "", "", "", "", cash(d.opening[a])]);
  }
  return (
    <>
      <section className="vw-panel">
        <form
          className="vw-links"
          onSubmit={(e) => {
            e.preventDefault();
            apply(Object.fromEntries(new FormData(e.target)));
          }}
        >
          <label>
            From{" "}
            <input
              name="start"
              className="input"
              type="date"
              defaultValue={start}
            />
          </label>
          <label>
            Through{" "}
            <input
              name="end"
              className="input"
              required
              type="date"
              defaultValue={end}
            />
          </label>
          <button className="btn-secondary">Apply period</button>
        </form>
        <p>
          Trial balance and balance sheet include prior balances. Profit and
          cash movements cover the selected period.
        </p>
      </section>
      <Metrics
        values={[
          ["Net profit", cash(d.profit)],
          ["Assets", cash(d.assets)],
          ["Liabilities", cash(d.liabilities)],
          ["Equity", cash(d.equity)],
        ].map((x) => [...x, "/financials"])}
      />
      <Picker
        label="Report"
        list={[
          "Trial balance",
          "Profit & loss",
          "Balance sheet",
          "Cash flow",
          "General ledger",
          "Cash book",
          "Bank book",
          "Receivables",
          "Payables",
        ]}
        value={tab}
        change={choose}
      />
      {tab === "General ledger" && (
        <Picker
          label="Account"
          list={["All", ...Object.keys(bal)]}
          value={account}
          change={filter}
        />
      )}
      <Table title={tab} cols={cols} rows={rows} />
    </>
  );
}
export default function Books({ page }) {
  const b = useBook();
  return b.cid ? (
    <Workspace key={b.cid} page={page} b={b} />
  ) : (
    <Link to="/companies">Choose a company</Link>
  );
}
function Workspace({ page, b }) {
  const [period, apply] = useState({ start: "", end: today() }),
    [d, set] = useState(),
    [version, reload] = useState(0),
    [msg, notify] = useState(""),
    [busy, lock] = useState(false),
    [err, error] = useState("");
  useEffect(() => {
    let live = true;
    set(null);
    error("");
    api
      .get(
        "/books?end=" +
          period.end +
          (period.start ? "&start=" + period.start : ""),
      )
      .then((x) => {
        if (live) set(x);
      })
      .catch((e) => {
        if (live) error(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [period, version]);
  async function post(path, body, cb) {
    if (busy) return;
    lock(true);
    notify("");
    error("");
    try {
      const r = await api.post("/books/" + path, body, {
        isForm: body instanceof FormData,
      });
      notify(
        path === "statement"
          ? r.imported + " imported · " + r.duplicates + " duplicates skipped"
          : path === "match"
            ? r.changed + " matches updated"
            : "Saved successfully",
      );
      cb?.();
      reload((x) => x + 1);
    } catch (e) {
      error(errorText(e));
    } finally {
      lock(false);
      window.scrollTo(0, 0);
    }
  }
  const Content = {
    inventory: Inventory,
    accounts: Journals,
    financials: Reports,
    "bank-reconciliation": Bank,
  }[page];
  return (
    <div>
      <div className="vw-bar">
        <h1>{pages[page]}</h1>
        {d?.closed && <span>Locked through {d.closed}</span>}
      </div>
      <nav className="vw-links">
        {Object.entries(pages).map(([k, v]) => (
          <NavLink
            key={k}
            to={"/" + k}
            style={{ textDecoration: k === page ? "underline" : "none" }}
          >
            {v}
          </NavLink>
        ))}
      </nav>
      <Alert text={err || b.error} />
      {msg && <p role="status">{msg}</p>}
      {d && b.ready ? (
        <fieldset disabled={busy} style={{ minWidth: 0 }}>
          <Content {...{ d, b, post, ...period, apply }} />
        </fieldset>
      ) : err ? (
        <button onClick={() => apply({ start: "", end: today() })}>
          Reset and retry
        </button>
      ) : (
        <p>Loading books…</p>
      )}
    </div>
  );
}
