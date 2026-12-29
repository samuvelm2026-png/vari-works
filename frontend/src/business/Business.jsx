import Proformas from "./Proformas";
import Pay from "./Pay";
import { useAuth } from "../context/AuthContext";
import Skeleton from "../components/ui/Skeleton";
import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { useCompany } from "../context/CompanyContext";
import InvoiceSheet from "../pages/invoices/InvoiceSheet";
import Records, { Preview } from "./Records";
import {
  useBook,
  Alert,
  Finder,
  Summary,
  Grid,
  balances,
  errorText,
  money,
  printPanel,
  names,
  today,
  sum,
  csv,
} from "./shared";

function History({ entries, i }) {
  return entries
    .filter((e) => e.invoice_id === i.id)
    .map((e) => (
      <div key={e.id} className="vw-bar border-t py-2">
        <div>
          <strong>
            {e.kind} · {money(e.amount)}
          </strong>
          <p>
            {i.invoice_number} · {i.party_name} · {e.posted} · {e.method}
          </p>
          <small>
            {e.id} {e.reference}
          </small>
        </div>
        <button
          className="btn-secondary print:hidden"
          onClick={(ev) => printPanel(ev.currentTarget.parentElement)}
        >
          Print receipt
        </button>
      </div>
    ));
}
export function Settlement({ b, id, refresh }) {
  const [kind, set] = useState("Payment"),
    [payAmount, changeAmount] = useState(null),
    [msg, note] = useState(""),
    [key, reset] = useState(() => crypto.randomUUID());
  const i = b.invoices.find((x) => x.id === id);
  if (!i || ["draft", "cancelled"].includes(i.status))
    return <Alert text={b.error} />;
  const a = b.find(i.billing?.contact)?.data,
    refund = kind.toLowerCase().includes("refund");
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    if (((kind==="Payment" && data.method==="UPI") || data.method==="PayPal") && !data.reference.trim()) {
      note("Enter the confirmed transaction reference first.");
      return;
    }
    if (
      confirm(
        "Record " +
          kind +
          " of " +
          money(data.amount) +
          " for " +
          i.invoice_number +
          "? Entries cannot be deleted.",
      )
    )
      b.run(
        () => api.post("/business/settle/" + id, { ...data, id: key, kind }),
        () => {
          reset(crypto.randomUUID());
          changeAmount(null);
          note("Entry recorded");
          refresh();
        },
      );
  }
  return (
    <div className="vw-panel vw-settlement">
      <div className="vw-bar">
        <h2>Balance {money(i.open)}</h2>
        <span>
          {i.stage} · Net paid {money(i.paid)} · Credit {money(i.credit)}
        </span>
      </div>
      {b.write && (
        <>
          {kind === "Payment" && <Pay
            book={b} onAmount={changeAmount} payAmount={payAmount}
            invoice={i}
            brand={b.brand}
            company={{ legal_name: b.legalName }}
            staff
          />}
          <details
            open={new URLSearchParams(window.location.search).has("record") || kind !== "Payment"}
          >
            <summary>
              {i.direction === "purchase"
                ? "Record payment made"
                : "Record payment received"}
              , credit or refund
            </summary>
            <p>
              Use this form after confirming the transaction. It does not
              transfer funds.
            </p>
            <form onSubmit={submit} key={key}>
              <div className="vw-form">
                <label>
                  Entry
                  <select
                    className="input"
                    value={kind}
                    onChange={(e) => {set(e.target.value);changeAmount(null)}}
                  >
                    {["Payment", "Credit", "Refund", "Credit refund"].map(
                      (x) => (
                        <option key={x}>{x}</option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  Amount (₹)
                  <input
                    name="amount"
                    key={kind + i.open + i.paid}
                    type="number"
                    min=".01"
                    max={refund ? i.paid : i.open}
                    {...(kind==="Payment"
                      ? {value:payAmount??i.open,onChange:e=>changeAmount(e.target.value)}
                      : {defaultValue:refund?i.paid:i.open})}
                    step=".01"
                    required
                    className="input"
                  />
                </label>
                <label>
                  Method
                  <select className="input" name="method" key={kind}>
                    {[
                      ...(i.supply_type==="export" ? (kind==="Credit"||i.direction!=="sales"?[]:["PayPal"]) : ["UPI"]),
                      "Bank transfer",
                      "Cash",
                      "Credit card",
                      "Debit card",
                      "Net banking",
                      "Cheque",
                      "Gateway",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Date
                  <input
                    className="input"
                    type="date"
                    name="posted"
                    min={i.invoice_date}
                    max={today()}
                    defaultValue={today()}
                    required
                  />
                </label>
                <label>
                  Reference (required for UPI and PayPal) or reason
                  <input
                    className="input"
                    name="reference"
                    maxLength={200}
                    required={kind !== "Payment"}
                  />
                </label>
                <button
                  className="btn-primary self-end"
                  disabled={
                    b.busy ||
                    (refund ? i.paid : i.open) <= 0 ||
                    i.invoice_date > today()
                  }
                >
                  Record {kind.toLowerCase()}
                </button>
              </div>
            </form>
            <p>
              Records only. A refund reopens the balance. A credit refund also
              applies a credit. GST returns remain unchanged.
            </p>
          </details>
          {a?.portal && i.direction === "sales" && (
            <div className="vw-links">
              {[false, true].map((rem) => (
                <button
                  key={String(rem)}
                  disabled={b.busy || (rem && !i.open)}
                  onClick={() =>
                    confirm("Send to " + a.email + "?") &&
                    b.run(
                      () =>
                        api.post("/business/send/" + id + "?reminder=" + rem),
                      () => note("Email sent"),
                    )
                  }
                >
                  {rem ? "Send reminder" : "Email invoice link"}
                </button>
              ))}
              <a
                target="_blank"
                rel="noreferrer"
                href={
                  "https://wa.me/?text=" +
                  encodeURIComponent(
                    "View invoice " +
                      i.invoice_number +
                      " at " +
                      location.origin +
                      "/portal?invoice="+i.id,
                  )
                }
              >
                Share via WhatsApp
              </a>
            </div>
          )}
        </>
      )}
      {b.error ? (
        <Alert text={b.error} />
      ) : (
        msg && (
          <p role="status" className={msg.startsWith("Enter")?"text-amber-800 py-3":"text-green-800 py-3"}>
            {msg}
          </p>
        )
      )}
      <History entries={b.ledger} i={i} />
    </div>
  );
}
function Items() {
  const [data, set] = useState(null),
    [error, err] = useState("");
  useEffect(() => {
    api
      .get("/business/item-sales")
      .then((result) => {
        set(result);
        err("");
      })
      .catch((e) => err(errorText(e)));
  }, []);
  const labels = [
    "Description",
    "HSN / SAC",
    "Unit",
    "Quantity",
    "Taxable",
    "Gross",
  ];
  const rows = (data || []).map((x) => [
    x.description,
    x.hsn_sac,
    x.unit,
    x.qty,
    x.taxable,
    x.total,
  ]);
  return (
    <div className="vw-panel">
      <div className="vw-bar">
        <h2>Sales by item · All dates</h2>
        <button
          className="btn-secondary"
          onClick={() => csv("sales-items", [labels, ...rows])}
        >
          Export CSV
        </button>
      </div>
      <Alert text={error} />
      {data && <Grid labels={labels} rows={rows} />}
    </div>
  );
}
function Reports({ b, k }) {
  const [params] = useSearchParams(),
    [view, filter] = useState(params.get("view") || "All"),
    [q, search] = useState(""),
    [month, period] = useState("");
  useEffect(() => filter(params.get("view") || "All"), [params]);
  const docs = b.invoices.filter(
    (i) =>
      i.invoice_date.startsWith(month) &&
      [i.invoice_number, i.party_name, i.billing.reference, i.stage]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      {
        All: true,
        Open: i.open > 0 && i.direction === "sales",
        Overdue: i.late && i.direction === "sales",
        Payable: i.open > 0 && i.direction === "purchase",
        Closed: !i.open && i.status !== "cancelled",
        Cancelled: i.status === "cancelled",
      }[view],
  );
  const head = [
    "Invoice",
    "Party",
    "Date",
    "Due",
    "Days late",
    "Status",
    "Total",
    "Paid",
    "Credit",
    "Balance",
  ];
  const rows = docs.map((i) => [
    i.invoice_number,
    i.party_name,
    i.invoice_date,
    i.due,
    i.late ? (Date.parse(today()) - Date.parse(i.due)) / 86400000 : 0,
    i.stage,
    i.grand_total,
    i.paid,
    i.credit,
    i.open,
  ]);
  const sales = docs.filter(
    (i) => i.status !== "cancelled" && i.direction === "sales",
  );
  const group = (list, name, amount) => {
    const map = new Map();
    for (const x of list)
      map.set(name(x), (map.get(name(x)) || 0) + Number(amount(x)));
    return [...map].sort((a, b) => b[1] - a[1]).map(([n, v]) => [n, money(v)]);
  };
  return (
    <>
      <h1>{names[k]}</h1>
      <Summary b={b} full />
      <div className="vw-panel list-panel">
        <div className="vw-bar list-toolbar ledger-toolbar">
          <Finder value={q} set={search} />
          <select
            className="input"
            aria-label="Balance filter"
            value={view}
            onChange={(e) => filter(e.target.value)}
          >
            {["All", "Open", "Overdue", "Payable", "Closed", "Cancelled"].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
          <input
            aria-label="Invoice month"
            type="month"
            className="input"
            value={month}
            onChange={(e) => period(e.target.value)}
          />
          <div className="list-buttons">
            {k === "collections" && <Link className="btn-primary" to="/invoices/new">New invoice</Link>}
            <button className="btn-secondary" onClick={() => csv(k, [head, ...rows])}>Export CSV</button>
            {k === "analytics" && <Link className="btn-primary" to="/invoices/new">New invoice</Link>}
          </div>
        </div>
        <Grid
          labels={[...head, "Payment"]}
          rows={rows.map((r, j) => [
            <Link to={"/invoices/" + docs[j].id}>{r[0]}</Link>,
            ...r.slice(1, 6),
            ...r.slice(6).map(money),
            b.write && !["draft","cancelled"].includes(docs[j].status) && docs[j].open > 0 ? (
              <Link to={"/invoices/" + docs[j].id + "?record=1"}>
                {docs[j].direction === "purchase"
                  ? "Pay supplier ↗"
                  : "Collect ↗"}
              </Link>
            ) : (
              "—"
            ),
          ])}
        />
        <p>
          Open a balance to pay, collect or record a confirmed payment. Summary figures cover all dates.
        </p>
      </div>
      {k === "analytics" && (
        <div className="grid gap-4 lg:grid-cols-2">
          {[
            [
              "Sales by customer",
              group(
                sales,
                (x) => x.party_name,
                (x) => x.grand_total,
              ),
            ],
            [
              "Sales by project",
              group(
                sales,
                (x) => b.find(x.billing.project)?.data.name || "Unassigned",
                (x) => x.grand_total,
              ),
            ],
            [
              "Expenses by category",
              group(
                b.list("expenses").filter((x) => x.data.day.startsWith(month)),
                (x) => x.data.category,
                (x) => +x.data.amount + +x.data.tax,
              ),
            ],
            [
              "Unbilled time by staff",
              group(
                b
                  .list("time")
                  .filter(
                    (x) =>
                      x.data.day.startsWith(month) &&
                      x.data.billable &&
                      ["Active", "Approved"].includes(x.state),
                  ),
                (x) => x.data.staff,
                (x) => x.data.hours * x.data.rate,
              ),
            ],
          ].map(([name, data]) => (
            <section key={name} className="vw-panel">
              <h2>{name}</h2>
              <Grid labels={["Name", "Amount"]} rows={data} />
            </section>
          ))}
        </div>
      )}
      {k === "analytics" && <Items />}
      <div className="vw-panel">
        <div className="vw-bar">
          <h2>All payment entries</h2>
          <button
            className="btn-secondary"
            onClick={() =>
              csv("ledger", [
                ["Date", "Invoice", "Kind", "Amount", "Method", "Reference"],
                ...b.ledger.map((e) => [
                  e.posted,
                  b.invoices.find((i) => i.id === e.invoice_id)?.invoice_number,
                  e.kind,
                  e.amount,
                  e.method,
                  e.reference,
                ]),
              ])
            }
          >
            Export ledger
          </button>
        </div>
        <Grid
          labels={["Date", "Invoice", "Kind", "Amount", "Method", "Reference"]}
          rows={b.ledger.map((e) => [
            e.posted,
            <Link to={"/invoices/" + e.invoice_id}>
              {b.invoices.find((i) => i.id === e.invoice_id)?.invoice_number}
            </Link>,
            e.kind,
            money(e.amount),
            e.method,
            e.reference,
          ])}
        />
      </div>
    </>
  );
}
function Thread({ docs, send, customer = false, busy = false }) {
  const [message, set] = useState("");
  return (
    <div className="vw-panel">
      <h2>Messages & reviews</h2>
      {send && (
        <>
          <textarea
            className="input"
            aria-label="Message"
            placeholder="Write a message"
            maxLength={customer ? 1000 : 160}
            value={message}
            onChange={(e) => set(e.target.value)}
          />
          <div className="vw-links">
            {(customer ? ["Message", "Review"] : ["Reply"]).map((action) => (
              <button
                key={action}
                disabled={busy || !message.trim()}
                onClick={() => send(action, message, () => set(""))}
              >
                {action}
              </button>
            ))}
          </div>
        </>
      )}
      {docs
        .filter((x) => x.kind === "messages")
        .map((x) => (
          <p className="border-t py-3" key={x.id}>
            <strong>
              {x.data.author} · {x.state}
            </strong>
            　{x.data.name}
          </p>
        ))}
    </div>
  );
}
function Inbox({ b }) {
  const clients = b.list("customers");
  const [selected, choose] = useState("");
  const id = clients.find((x) => x.id === selected)?.id || clients[0]?.id;
  const contact = b.find(id)?.data;
  if (!clients.length)
    return (
      <section className="vw-panel">
        <h1>Client messages</h1>
        <p className="my-4">
          Add a customer with their email and enable portal access to start a
          conversation.
        </p>
        <Link
          className="btn-primary"
          to={b.write ? "/customers?new=1" : "/customers"}
        >
          {b.write ? "Add customer" : "View customers"}
        </Link>
      </section>
    );
  return (
    <div className="vw-panel">
      <h1>Client messages</h1>
      <select
        className="input my-4"
        aria-label="Choose customer"
        value={id}
        onChange={(e) => choose(e.target.value)}
      >
        {b.list("customers").map((r) => (
          <option key={r.id} value={r.id}>
            {r.data.name} ·{" "}
            {b.list("messages").filter((x) => x.data.contact === r.id).length}{" "}
            messages
          </option>
        ))}
      </select>
      {!contact?.portal ? (
        <p>
          Open{" "}
          <Link className="underline" to="/customers">
            Customers → Edit
          </Link>
          , add an email and enable portal access for this customer.
        </p>
      ) : (
        <p>
          Messages appear in the customer portal after {contact.email} is
          verified. They are not sent by email.
        </p>
      )}
      {!b.list("messages").some((x) => x.data.contact === id) && (
        <p className="my-3">No messages yet.</p>
      )}
      {id && (
        <Thread
          busy={b.busy}
          key={id}
          docs={b.list("messages").filter((x) => x.data.contact === id)}
          send={
            b.write &&
            contact?.portal &&
            ((_, name, done) =>
              b.run(
                () => api.post("/business/reply", { contact: id, name }),
                done,
              ))
          }
        />
      )}
    </div>
  );
}
function Portal() {
  const [params]=useSearchParams();
  const { user, refreshUser } = useAuth();
  const [data, set] = useState(null),
    [error, err] = useState(""),
    [id, open] = useState(params.get("invoice")||""),
    [busy, lock] = useState(false);
  const load = () =>
    api
      .get("/business/portal", { useCompany: false })
      .then(value=>{set(value);err("")})
      .catch((e) => {set(null);err(errorText(e))});
  useEffect(() => {
    load();
  }, []);
  async function act(a, i, s, message = "", done) {
    if (busy) return;
    lock(true);
    err("");
    try {
      await api.post(
        "/business/portal/" + a.id + "/" + i + "/" + s,
        { message },
        { useCompany: false },
      );
      done?.();
      await load();
    } catch (e) {
      err(errorText(e));
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <h1 className="text-2xl font-bold">Customer portal</h1>
      {error &&
      (!user.is_email_verified || error.includes("Verify your email")) ? (
        <section className="vw-panel">
          <h2>Verify your email</h2>
          <p className="my-3">
            1. Request a verification link for {user.email}.
          </p>
          <p>2. Open the link in your inbox, then return here.</p>
          <p className="my-3">
            3. Refresh access to view shared invoices, payments and messages.
          </p>
          <div className="vw-links">
            <Link to="/resend-verification">Send verification link</Link>
            <button
              onClick={() => {
                refreshUser();
                load();
              }}
            >
              Refresh access
            </button>
          </div>
        </section>
      ) : (
        <Alert text={error} />
      )}
      {!data && !error && <Skeleton />}
      {data?.length === 0 && (
        <div className="vw-panel">
          No shared documents yet. Ask the business to enable access for your
          verified email.
        </div>
      )}
      {data?.map((a) => {
        const bills = balances(a.invoices, a.ledger),
          i = bills.find((x) => x.id === id);
        return (
          <section key={a.id} className="vw-panel">
            <div className="vw-bar">
              <h2>{a.legal_name}</h2>
              <strong>Balance {money(sum(bills, (x) => x.open))}</strong>
            </div>
            <Grid
              labels={["Invoice", "Date", "Status", "Total", "Due", ""]}
              rows={bills.map((x) => [
                x.invoice_number,
                x.invoice_date,
                x.stage,
                money(x.grand_total),
                money(x.open),
                <button
                  disabled={busy}
                  onClick={() => act(a, x.id, "Viewed", "", () => open(x.id))}
                >
                  {x.open>0?"View & pay":"View invoice"}
                </button>,
              ])}
            />
            {i && (
              <>
                <div className="vw-links">
                  <button
                    onClick={async () => {
                      try {
                        const { downloadPdf } =
                          await import("../pages/invoices/downloadPdf");
                        await downloadPdf(
                          document.querySelector(".invoice-sheet"),
                          i.invoice_number,
                        );
                      } catch {
                        err("Download failed. Please retry.");
                      }
                    }}
                  >
                    Download PDF
                  </button>
                  <button onClick={() => open("")}>Close</button>
                </div>
                <Pay invoice={i} company={a} brand={a.brand} />
                <button className="btn-secondary" disabled={busy} onClick={load}>Refresh balance</button>
                <InvoiceSheet brand={a.brand} invoice={i} company={a} />
                <History i={i} entries={a.ledger} />
              </>
            )}
            {a.docs
              .filter((r) => r.kind !== "messages")
              .map((r) => (
                <div key={r.id}>
                  {r.kind === "quotes" ? (
                    <Preview r={r} />
                  ) : (
                    <p>
                      {r.data.day} · {r.data.name} · {r.data.hours} hours ·{" "}
                      {r.state}
                    </p>
                  )}
                  <div className="vw-links">
                    {(r.state === "Sent"
                      ? ["Accepted", "Declined"]
                      : r.state === "Active"
                        ? ["Approved"]
                        : []
                    ).map((s) => (
                      <button
                        key={s}
                        disabled={busy}
                        onClick={() =>
                          confirm("Mark as " + s + "?") && act(a, r.id, s)
                        }
                      >
                        {s === "Accepted"
                          ? "Accept quote"
                          : s === "Declined"
                            ? "Decline quote"
                            : "Approve time"}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            <Thread
              busy={busy}
              docs={a.docs}
              customer
              send={(action, msg, done) => act(a, a.id, action, msg, done)}
            />
          </section>
        );
      })}
    </>
  );
}
function Workspace({ k }) {
  const b = useBook(),
    { loading } = useCompany();
  if (!loading && !b.cid)
    return (
      <div className="vw-panel">
        <Link className="btn-primary" to="/companies">
          Add or select a company
        </Link>
      </div>
    );
  if (!b.ready)
    return b.error ? <div className="vw-panel">{b.error}</div> : <Skeleton />;
  if(k==="proformas") return <Proformas key={b.cid} b={b} />;
  return k === "messages" ? (
    <>
      <Alert text={b.error} />
      <Inbox b={b} />
    </>
  ) : ["analytics", "collections"].includes(k) ? (
    <Reports b={b} k={k} />
  ) : (
    <Records b={b} k={k} />
  );
}
export default function Business({ k }) {
  return k === "portal" ? <Portal /> : <Workspace k={k} />;
}
