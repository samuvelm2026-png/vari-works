import { useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardList,
  Download,
  FileCheck2,
  Info,
  Pencil,
  Plus,
  Send,
  Wallet,
} from "lucide-react";
import { Alert, money, today, Grid, Finder } from "./shared";
import { api } from "../api/client";

import logo from "../assets/logo.png";
import "./proformas.css";

const day = (s) =>
  s
    ? new Date(s + "T00:00:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
const received = (d) =>
  d.advances.reduce((n, a) => n + Math.round(Number(a.amount) * 100), 0) / 100;
const path = (id) => "/proformas?id=" + id;
function Row({ label, value }) {
  return (
    <div className="pi-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export default function Proformas({ b }) {
  const [params] = useSearchParams(),
    id = params.get("id");
  const [q, search] = useState("");
  const [filter, setFilter] = useState("");
  const [notice, setNotice] = useState("");
  const paper = useRef(null);
  const docs = b.list("proformas"),
    r = docs.find((x) => x.id === id);
  const create = b.write && (
    <Link
      className="btn-primary"
      to="/invoices/new"
      state={{ company: b.cid, kind: "proformas" }}
    >
      <Plus size={17} />
      New proforma
    </Link>
  );
  if (!id)
    return (
      <section className="vw-panel pi-list">
        <div className="pi-tools">
          <Finder value={q} set={search} />
          <select
            className="input"
            style={{ width: 150 }}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            {["Draft", "Sent", "Invoiced"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <i />
          {create}
        </div>
        <Grid
          labels={[
            "Proforma",
            "Customer",
            "Issued",
            "Valid until",
            "Estimated total",
            "Advance received",
            "Status",
            "",
          ]}
          rows={docs
            .filter(
              ({ state, data: d }) =>
                (!filter || filter === state) &&
                [d.number, d.invoice.party_name, d.details.reference]
                  .join(" ")
                  .toLowerCase()
                  .includes(q.trim().toLowerCase()),
            )
            .map(({ id, state, data: d }) => [
              <Link className="pi-link" to={path(id)}>
                {d.number}
              </Link>,
              d.invoice.party_name,
              day(d.invoice.invoice_date),
              day(d.details.due),
              money(d.total),
              money(received(d)),
              state,
              <Link className="pi-link" to={path(id)}>
                View
              </Link>,
            ])}
          empty={
            docs.length
              ? "No matching proformas."
              : "No proformas yet. Create one here or start from an accepted quotation."
          }
        />
      </section>
    );
  if (!r)
    return (
      <section className="vw-panel">
        Proforma unavailable. <Link to="/proformas">All proforma invoices</Link>
      </section>
    );
  const d = r.data,
    p = d.invoice,
    t = d.details,
    quote = b.find(d.quote_id),
    party = b.find(t.contact);
  const editable = b.write && r.state === "Draft",
    sent = r.state === "Sent";
  const state = { company: b.cid, doc: d, party, sourceKind: "proformas" };
  const paid = received(d),
    remaining = Number(d.total) - paid;
  function send() {
    const email = party?.data.email;
    if (!email) return b.err("Add an email address to this customer first.");
    if (confirm("Email this proforma summary to " + email + "?"))
      b.run(
        () => api.post("/business/proformas/" + id + "/send", {}),
        () => setNotice("Proforma emailed to " + email),
      );
  }
  return (
    <div className="pi-view">
      <div className="pi-tools">
        <Link to="/proformas" className="pi-link">
          <ArrowLeft size={17} />
          All proforma invoices
        </Link>
        <i />
        {editable && (
          <Link
            className="btn-secondary"
            to="/invoices/new"
            state={{ ...state, kind: "proformas", editId: id }}
          >
            <Pencil size={16} />
            Edit
          </Link>
        )}
        <button
          className="btn-secondary"
          disabled={b.busy}
          onClick={() =>
            b.run(async () => {
              const { downloadPdf } =
                await import("../pages/invoices/downloadPdf");
              return downloadPdf(paper.current, d.number);
            })
          }
        >
          <Download size={17} />
          Download PDF
        </button>
        {editable && (
          <button
            className="btn-secondary"
            disabled={b.busy}
            onClick={() =>
              confirm(
                "Mark as sent without emailing? Editing will be locked.",
              ) &&
              b.run(() => api.post("/business/records/" + id + "/Sent", {}))
            }
          >
            Mark sent
          </button>
        )}
        {b.write && !d.invoice_id && (
          <button className="btn-secondary" disabled={b.busy} onClick={send}>
            <Send size={16} />
            Send to customer
          </button>
        )}
        {create}
      </div>
      <Alert text={b.error} />
      {notice && !b.error && <p role="status">{notice}</p>}
      <div className="pi-grid">
        <article className="pi-paper" ref={paper}>
          <div className="pi-tools">
            <h2>Proforma Invoice</h2>
            <span className="pi-tag">{r.state}</span>
            <i />
            <strong className="pi-link">{d.number}</strong>
          </div>
          <small>Preliminary estimate · Not a tax invoice</small>
          <div className="pi-parties bill-parties">
            <div>
              <div className="pi-brand">
                <img src={logo} alt="" />
                {b.legalName}
              </div>
              <small>Bill to</small>
              <h3>{p.party_name}</h3>
              <small>
                {p.party_address} {p.party_gstin}
              </small>
            </div>
            <div>
              <Row label="Issue date" value={day(p.invoice_date)} />
              <Row label="Valid until" value={day(t.due)} />
              {t.reference && <Row label="Reference" value={t.reference} />}
            </div>
          </div>
          <div className="pi-table">
            <table>
              <thead>
                <tr>
                  {["Item / Service", "Qty", "Rate", "GST", "Taxable"].map(
                    (h) => (
                      <th key={h}>{h}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {p.line_items.map((l, i) => (
                  <tr key={i}>
                    <td>
                      {l.description}
                      <br />
                      <small>
                        HSN/SAC {l.hsn_sac}
                        {+l.discount_percent
                          ? " · " + l.discount_percent + "% off"
                          : ""}
                      </small>
                    </td>
                    <td>
                      {+l.quantity} {l.unit}
                    </td>
                    <td>{money(l.rate)}</td>
                    <td>{p.is_lut_export ? "LUT" : +l.gst_rate + "%"}</td>
                    <td>{money(d.amounts[i])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bill-summary-group">
            <div className="pi-totals">
              <Row label="Subtotal" value={money(d.taxable)} />
              {["cgst", "sgst", "igst", "rounding"]
                .filter((k) => +d[k])
                .map((k) => (
                  <Row
                    key={k}
                    label={k === "rounding" ? "Round off" : k.toUpperCase()}
                    value={money(d[k])}
                  />
                ))}
              <Row label="Estimated total" value={money(d.total)} />
            </div>
            <div className="pi-terms">
              <h3>Payment terms</h3>
              {t.terms && <p>{t.terms}</p>}
              {+d.requested > 0 && (
                <p>
                  Requested advance ({+d.advance_percent}%) ·{" "}
                  {money(d.requested)}
                </p>
              )}
              {paid > 0 && <p>Advance received · {money(paid)}</p>}
            </div>
            <div className="pi-info">
              <Info size={17} />
              This proforma is excluded from sales totals and GST returns.
            </div>
          </div>
        </article>
        <div className="pi-side">
          {quote && (
            <section>
              <h3>Linked quotation</h3>
              <Link className="pi-link" to={"/quotes?view=" + quote.id}>
                <ClipboardList size={18} />
                {quote.data.details.reference ||
                  "QT-" + quote.id.slice(0, 8)}{" "}
                <ArrowRight size={16} />
              </Link>
            </section>
          )}
          <section>
            <h3>Advance payment</h3>
            <small>Requested advance · {+d.advance_percent}%</small>
            <h2>{money(d.requested)}</h2>
            <Row label="Received" value={money(paid)} />
            {d.advances.map((a) => (
              <small key={a.id}>
                {day(a.posted)} · {a.method} · {a.reference} · {money(a.amount)}
              </small>
            ))}
            {!d.invoice_id && (
              <Row label="Remaining" value={money(remaining)} />
            )}
            {sent && b.write && remaining > 0 && (
              <details key={id + paid}>
                <summary className="btn-secondary">
                  <Wallet size={17} />
                  Record advance
                </summary>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = Object.fromEntries(
                      new FormData(e.currentTarget),
                    );
                    b.run(
                      () =>
                        api.post(
                          "/business/proformas/" + id + "/advance",
                          data,
                        ),
                      () => setNotice("Advance recorded."),
                    );
                  }}
                >
                  <label>
                    Amount received (₹)
                    <input
                      className="input"
                      name="amount"
                      required
                      type="number"
                      min=".01"
                      step=".01"
                      max={remaining.toFixed(2)}
                      defaultValue={
                        +d.requested > paid
                          ? (d.requested - paid).toFixed(2)
                          : ""
                      }
                    />
                  </label>
                  <label>
                    Received on
                    <input
                      className="input"
                      name="posted"
                      required
                      type="date"
                      min={p.invoice_date}
                      max={today()}
                      defaultValue={today()}
                    />
                  </label>
                  <label>
                    Method
                    <select className="input" name="method">
                      {[
                        "UPI",
                        "Bank transfer",
                        "Cash",
                        "Cheque",
                        "Credit card",
                        "Debit card",
                      ].map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Transaction / receipt reference
                    <input
                      className="input"
                      name="reference"
                      required
                      maxLength={150}
                    />
                  </label>
                  <button className="btn-primary" disabled={b.busy}>
                    Save advance
                  </button>
                </form>
              </details>
            )}
          </section>
          <section>
            <h3>
              <FileCheck2 size={19} />
              Final tax invoice
            </h3>
            {d.invoice_id ? (
              <Link className="pi-link" to={"/invoices/" + d.invoice_id}>
                View tax invoice <ArrowRight size={16} />
              </Link>
            ) : (
              <>
                <small>
                  {sent
                    ? "Review the customer, items and taxes before issuing. Recorded advances apply automatically."
                    : "Send the proforma or mark it sent to record an advance or issue a tax invoice."}
                </small>
                {b.write && sent && (
                  <Link
                    className="btn-primary"
                    to="/invoices/new"
                    state={{ ...state, source: id, kind: "issue" }}
                  >
                    Convert to tax invoice <ArrowRight size={17} />
                  </Link>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
