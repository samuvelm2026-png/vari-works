import { Tasks, Label } from "./Tools";
import { useState, useRef, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Plus, X, Clock, ArrowRight } from "lucide-react";
import { api } from "../api/client";
import { GST_STATES } from "../components/ui/formOptions";
import {
  Alert,
  Grid,
  Finder,
  Metrics,
  printPanel,
  names,
  money,
  today,
  sum,
  csv,
} from "./shared";
const contacts = [
  "name:Display name",
  "type:Type:Business|Individual",
  "company:Company?",
  "phone:Phone?:tel",
  "email:Email?:email",
  "gstin:GSTIN?",
  "pan:PAN?",
  "state:State:states",
  "address:Billing address?:area",
  "shipping:Shipping address?:area",
  "terms:Payment terms (days):number",
  "currency:Currency:INR|",
];
const base = [
  "day:Date:date",
  "contact:Customer?:customers",
  "project:Project?:projects",
  "billable:Billable:check",
  "description:Notes?:area",
];
const fields = {
  customers: [
    ...contacts,
    "tags:Tags (comma separated)?",
    "portal:Allow verified email to access portal:check",
  ],
  vendors: [...contacts, "tags:Tags (comma separated)?"],
  items: [
    "name:Item name",
    "type:Type:Goods|Services",
    "sku:SKU?",
    "category:Category?",
    "description:Description?",
    "unit:Unit",
    "hsn_sac:HSN or SAC",
    "rate:Unit price:number",
    "gst_rate:GST %:0|5|12|18|28",
  ],
  projects: [
    "name:Project name",
    "contact:Customer:customers",
    "staff:Assigned staff?",
    "budget:Budget:number",
    "deadline:Project deadline?:date",
    "description:Scope?:area",
  ],
  expenses: [
    "name:Merchant",
    "reference:Expense number?",
    "category:Category",
    "amount:Before tax:number",
    "tax:Tax amount:number",
    "method:Paid from",
    ...base,
    "receipt:Receipt (PNG or JPEG)?:file",
  ],
  time: [
    "name:Task",
    "staff:Staff",
    "hours:Hours:number",
    "rate:Hourly rate:number",
    ...base,
  ],
  recurring: [
    "name:Schedule name",
    "invoice:Sales invoice:invoices",
    "frequency:Frequency:Once|Weekly|Monthly|Quarterly|Yearly",
    "start:First issue:date",
    "end:End date:date",
  ],
  branding: [
    "name:Invoice heading",
    "paper:Paper size:A4|A5|Letter|Legal|80mm|58mm",
    "upi:Business UPI ID for collections (owner only)?",
    "mcc:Merchant category code (4 digits if issued by your bank)?",
    "layout:Layout:Classic|Compact|Serif",
    "accent:Invoice accent:Plum|Slate|Teal",
    "note_label:Custom label?",
    "note_value:Custom value?",
    "terms:Default terms?:area",
    "footer:Footer?:area",
    "logo:Business logo (PNG or JPEG)?:file",
  ],
};
const singular = {
  customers: "customer",
  vendors: "vendor",
  items: "item",
  projects: "project",
  expenses: "expense",
  time: "time entry",
  recurring: "schedule",
  branding: "design",
  quotes: "quote",
  orders: "purchase order",
  challans: "delivery challan",
  drafts: "draft",
};
const docs = ["quotes", "orders", "challans", "drafts"];
const transitions = {
  quotes: { Draft: ["Sent"], Sent: ["Accepted", "Declined", "Expired"] },
  challans: { Draft: ["Dispatched"], Dispatched: ["Delivered"] },
  orders: { Draft: ["Ordered"], Ordered: ["Received"] },
  recurring: { Active: ["Paused", "Stopped"], Paused: ["Active", "Stopped"] },
  time: { Active: ["Approved", "Rejected"] },
};
const defaults = {
  accent: "Plum",
  day: today(),
  start: today(),
  terms: 30,
  type: "Business",
  currency: "INR",
  unit: "NOS",
  gst_rate: 18,
  tax: 0,
  frequency: "Monthly",
  paper: "A4",
  layout: "Classic",
  budget: 0,
};
function Receipt({ b, id }) {
  const [src, set] = useState("");
  return src ? (
    <img className="max-h-96" src={src} alt="Expense receipt" />
  ) : (
    <button
      className="btn-secondary"
      onClick={() =>
        api
          .get("/business/receipts/" + id)
          .then((x) => set(x.image))
          .catch((e) => b.err(e.message))
      }
    >
      Open receipt
    </button>
  );
}
function Editor({ b, k, row, close }) {
  const [form, set] = useState(
    (row?.data
      ? k === "branding"
        ? { paper: "A4", upi: "", mcc: "", ...row.data }
        : row.data
      : null) ||
      Object.fromEntries(
        fields[k].map((s) => {
          const key = s.split(":")[0];
          return [
            key,
            key === "type" && k === "items"
              ? "Goods"
              : key === "terms" && k === "branding"
                ? ""
                : key === "name" && k === "branding"
                  ? "VariWorks"
                  : (defaults[key] ?? (s.endsWith(":check") ? false : "")),
          ];
        }),
      ),
  );
  const [started, start] = useState(0),
    [seconds, tick] = useState(0);
  useEffect(() => {
    if (!started) return;
    const timer = setInterval(
      () => tick(Math.floor((Date.now() - started) / 1000)),
      500,
    );
    return () => clearInterval(timer);
  }, [started]);
  const setField = (key, val) =>
    set((f) => ({
      ...f,
      [key]: val,
      ...(key === "project" && val
        ? { contact: b.find(val)?.data.contact }
        : {}),
    }));
  function save(e) {
    e.preventDefault();
    const data = { ...form };
    if (k === "projects" && !data.deadline) data.deadline = null;
    for (const key of ["project", "contact"])
      if (data[key] === "") data[key] = null;
    b.run(
      () =>
        api.post("/business/records/" + k + (row ? "?id=" + row.id : ""), data),
      close,
    );
  }
  return (
    <form className="vw-panel" onSubmit={save}>
      <div className="vw-bar">
        <h2>
          {row ? "Edit" : "New"} {singular[k]}
        </h2>
        <button type="button" aria-label="Close form" onClick={close}>
          <X size={20} />
        </button>
      </div>
      {k === "time" && (
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            if (started) {
              setField(
                "hours",
                Math.max(
                  0.001,
                  Math.round((Date.now() - started) / 3600) / 1000,
                ),
              );
              start(0);
            } else {
              tick(0);
              start(Date.now());
            }
          }}
        >
          <Clock size={16} />
          {started ? "Stop timer · " + seconds + "s" : "Start timer"}
        </button>
      )}
      <div className="vw-form">
        {fields[k].map((s) => {
          const [key, label, type = "text"] = s.split(":"),
            required = !label.endsWith("?"),
            change = (e) => setField(key, e.target.value);
          if (["upi", "mcc"].includes(key) && !b.owner) return null;
          const options =
            type === "states"
              ? Object.entries(GST_STATES)
              : type === "invoices"
                ? b.invoices
                    .filter(
                      (i) =>
                        i.direction === "sales" && i.status !== "cancelled",
                    )
                    .map((i) => [i.id, i.invoice_number + " · " + i.party_name])
                : ["customers", "projects"].includes(type)
                  ? b.list(type).map((r) => [r.id, r.data.name])
                  : type.includes("|")
                    ? type
                        .split("|")
                        .filter(Boolean)
                        .map((x) => [x, x])
                    : null;
          return (
            <label key={key}>
              {label.replace("?", "")}
              {required && type !== "check" ? " *" : ""}
              {options ? (
                <select
                  className="input"
                  required={required}
                  value={form[key] ?? ""}
                  onChange={change}
                >
                  <option value="">Choose…</option>
                  {options.map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>
              ) : type === "area" ? (
                <textarea
                  className="input"
                  value={form[key]}
                  onChange={change}
                />
              ) : type === "check" ? (
                <input
                  className="ml-3"
                  type="checkbox"
                  checked={!!form[key]}
                  onChange={(e) => setField(key, e.target.checked)}
                />
              ) : type === "file" ? (
                <>
                  <input
                    className="input"
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(e) => {
                      const f = e.target.files[0];
                      if (!f) return;
                      if (f.size > (key === "logo" ? 500000 : 1100000)) {
                        e.target.value = "";
                        return b.err(
                          "Image too large. Use a logo below 500 KB or a receipt below 1 MB.",
                        );
                      }
                      const reader = new FileReader();
                      reader.onload = () => setField(key, reader.result);
                      reader.readAsDataURL(f);
                    }}
                  />
                  {(form[key] ||
                    (row?.has_receipt && form[key] === undefined)) && (
                    <button type="button" onClick={() => setField(key, "")}>
                      Remove image
                    </button>
                  )}
                </>
              ) : (
                <input
                  required={required}
                  className="input"
                  type={type}
                  min={type === "number" ? 0 : undefined}
                  step={
                    type === "number"
                      ? key === "terms"
                        ? 1
                        : key === "hours"
                          ? 0.001
                          : 0.01
                      : undefined
                  }
                  value={form[key] ?? ""}
                  onChange={change}
                />
              )}
            </label>
          );
        })}
      </div>
      {k === "customers" && form.portal && (
        <p>
          All sales invoices and shared work for this customer will be visible
          to the verified account with this email. Check it before saving.
        </p>
      )}
      {k === "recurring" && (
        <p>
          Generates new invoices from a saved sale. Run due schedules here or
          configure the daily server job. No automatic charges.
        </p>
      )}
      {k === "branding" && (
        <section
          className="vw-panel"
          style={{
            borderTop:
              "5px solid " +
              { Plum: "#61367c", Slate: "#334155", Teal: "#115e59" }[
                form.accent || "Plum"
              ],
          }}
        >
          <small>
            {form.paper} · {form.layout} · Preview
          </small>
          <h2>{form.name}</h2>
          <p>
            <b>{form.note_label}</b> {form.note_value}
          </p>
          <p>{form.footer}</p>
        </section>
      )}
      <Alert text={b.error} />
      <button className="btn-primary" disabled={b.busy || !!started}>
        Save {singular[k]}
      </button>{" "}
      <button type="button" onClick={close} className="btn-secondary">
        Cancel
      </button>
    </form>
  );
}
export function Preview({ r }) {
  const d = r.data,
    p = d.invoice;
  if (!p || !d.details || !Array.isArray(p.line_items))
    return (
      <div className="vw-panel">
        <b>{d.name || p?.party_name}</b>
        <p>Full order details unavailable.</p>
      </div>
    );
  return (
    <div className="vw-panel">
      <div className="vw-bar">
        <h2>
          {names[r.kind]} · {String(r.id).slice(0, 8)}
        </h2>
        <button
          className="btn-secondary print:hidden"
          onClick={(e) => printPanel(e.currentTarget.parentNode.parentNode)}
        >
          Print / PDF
        </button>
      </div>
      <strong>
        {p.party_name} · {p.invoice_date}
      </strong>
      <p>
        {p.party_address} {p.party_gstin}
      </p>
      <p>
        {r.state} {d.details.reference}{" "}
        {d.details.due && " · Due " + d.details.due}
      </p>
      <Grid
        labels={["Description", "Qty", "Rate", "Discount", "GST"]}
        rows={p.line_items.map((l) => [
          l.description,
          l.quantity + " " + l.unit,
          money(l.rate),
          l.discount_percent + "%",
          l.gst_rate + "%",
        ])}
      />
      <p>
        Taxable {money(d.taxable)} · <strong>Total {money(d.total)}</strong>
      </p>
      <p>{p.notes}</p>
      <p>{d.details.terms}</p>
    </div>
  );
}
function Statement({ b, r }) {
  const rows = b.invoices.filter((i) => i.billing?.contact === r.id);
  const [open, set] = useState(false);
  return (
    <div className="vw-panel">
      <div className="vw-bar">
        <h2>{r.data.name} · Statement</h2>
        <button
          className="btn-secondary print:hidden"
          onClick={(e) => printPanel(e.currentTarget.parentNode.parentNode)}
        >
          Print / PDF
        </button>
      </div>
      <p>
        {r.data.email}　{r.data.phone}　{r.data.gstin}
      </p>
      <p>{r.data.address}</p>
      <div className="vw-links print:hidden">
        <Link
          to="/invoices/new"
          state={{
            party: r,
            company: b.cid,
            direction: r.kind === "vendors" ? "purchase" : "sales",
          }}
        >
          New invoice
        </Link>
        {r.kind === "customers" && (
          <Link
            to="/invoices/new"
            state={{ party: r, company: b.cid, kind: "quotes" }}
          >
            New quote
          </Link>
        )}
        <button onClick={() => set(!open)}>
          {open ? "All invoices" : "Unpaid only"}
        </button>
      </div>
      <Grid
        labels={["Invoice", "Date", "Total", "Paid", "Credits", "Open"]}
        rows={rows
          .filter((i) => !open || i.open > 0)
          .map((i) => [
            <Link to={"/invoices/" + i.id}>{i.invoice_number}</Link>,
            i.invoice_date,
            i.status === "cancelled" ? "Cancelled" : money(i.grand_total),
            money(i.paid),
            money(i.credit),
            b.write &&
            i.open > 0 &&
            !["draft", "cancelled"].includes(i.status) ? (
              <Link to={"/invoices/" + i.id + "?record=1"}>
                {money(i.open)} ·{" "}
                {i.direction === "purchase" ? "Pay" : "Collect"} ↗
              </Link>
            ) : (
              money(i.open)
            ),
          ])}
      />
      <strong>Outstanding {money(sum(rows, (i) => i.open))}</strong>
      {b.records
        .filter((x) => x.data.details?.contact === r.id)
        .map((x) => (
          <p key={x.id}>
            {names[x.kind]} · {x.state} · {money(x.data.total)}
          </p>
        ))}
      {b.ledger
        .filter((e) => rows.some((i) => i.id === e.invoice_id))
        .map((e) => (
          <p key={e.id}>
            {e.posted} · {e.kind} · {money(e.amount)}
          </p>
        ))}
    </div>
  );
}
export default function Records({ b, k }) {
  const nav = useNavigate(),
    location = useLocation();
  const [q, search] = useState(""),
    [edit, setEdit] = useState(
      location.search.includes("new=1") && !docs.includes(k) ? {} : null,
    ),
    [view, setView] = useState(() =>
      k === "quotes" ? new URLSearchParams(location.search).get("view") : null,
    ),
    [week, setWeek] = useState("");
  const item = b.find(view);
  function editor(r) {
    setView(null);
    setEdit(r);
    b.err("");
    document.querySelector("main")?.scrollTo(0, 0);
  }
  function launch(r, mode) {
    const d = r?.data || {};
    nav("/invoices/new", {
      state: {
        company: b.cid,
        kind:
          mode === "proforma" ? "proformas" : mode === "convert" ? "issue" : k,
        source: ["convert", "proforma"].includes(mode) ? r.id : null,
        editId: mode === "edit" ? r.id : null,
        doc: d.invoice ? d : null,
        sourceKind: k,
        party: b.find(d.contact || d.details?.contact),
        entry: d.invoice ? null : r,
        direction: k === "orders" ? "purchase" : "sales",
      },
    });
  }
  useEffect(() => {
    if (location.search.includes("new=1") && docs.includes(k)) launch();
  }, []);
  const rows = b.list(k).filter(
    (r) =>
      JSON.stringify({
        ...r.data,
        receipt: null,
        logo: null,
        status: r.state,
      })
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (!week ||
        (r.data.day >= week &&
          r.data.day <
            new Date(Date.parse(week) + 604800000).toISOString().slice(0, 10))),
  );
  const table = rows.map((r) => {
    const d = r.data,
      ref = b.find(d.contact)?.data.name;
    const extra = {
      customers: [d.email || d.phone, d.tags].filter(Boolean).join(" · "),
      vendors: [d.email || d.phone, d.tags].filter(Boolean).join(" · "),
      items: [d.category, d.sku, d.hsn_sac, d.gst_rate + "%"]
        .filter(Boolean)
        .join(" · "),
      projects: [ref, d.staff, d.deadline].filter(Boolean).join(" · "),
      expenses: d.category + " · " + d.day,
      time: d.staff + " · " + d.day + " · " + d.hours + " h",
      recurring: d.frequency + " · " + (d.next || "Finished"),
      branding: d.layout + " · " + (d.paper || "A4"),
    };
    const price =
      {
        customers: d.gstin || "—",
        vendors: d.gstin || "—",
        items: d.rate,
        projects: d.budget,
        expenses: +d.amount + +d.tax,
        time: d.hours * d.rate,
      }[k] ?? d.total;
    return [
      d.name || d.invoice?.party_name,
      extra[k] ||
        [d.invoice?.invoice_date, d.details?.reference]
          .filter(Boolean)
          .join(" · "),
      ["customers", "vendors"].includes(k)
        ? price
        : price != null
          ? money(price)
          : "—",
      r.state + (d.billable ? " · Billable" : ""),
    ];
  });
  const createAction = b.write && (
    <button
      className="btn-primary"
      onClick={() =>
        docs.includes(k)
          ? launch()
          : editor(k === "branding" ? b.list(k)[0] || {} : {})
      }
    >
      <Plus size={17} />
      {k === "branding" && b.list(k).length ? "Edit" : "New"} {singular[k]}
    </button>
  );
  const inlineActions = !["customers", "drafts"].includes(k);
  return (
    <>
      {inlineActions ? (
        <h1>{names[k]}</h1>
      ) : (
        <div className="vw-bar">
          <h1>{names[k]}</h1>
          {k === "customers" && (
            <Link
              className="btn-secondary sm:mr-auto"
              to="/insights?tab=Customers"
            >
              View customer report →
            </Link>
          )}
          <div className="flex gap-2 flex-wrap">
            {k === "customers" && (
              <>
                <button
                  className="btn-secondary"
                  onClick={() =>
                    csv("customers", [
                      [
                        "Name",
                        "Phone",
                        "Email",
                        "GSTIN",
                        "Address",
                        "State",
                        "Tags",
                      ],
                      ...b
                        .list("customers")
                        .map(({ data: d }) => [
                          d.name,
                          d.phone,
                          d.email,
                          d.gstin,
                          d.address,
                          d.state,
                          d.tags,
                        ]),
                    ])
                  }
                >
                  Export all CSV
                </button>
                {b.write && (
                  <Link className="btn-secondary" to="/invoices/new">
                    New invoice
                  </Link>
                )}
              </>
            )}
            {createAction}
          </div>
        </div>
      )}
      {edit && b.write ? (
        <Editor
          key={edit.id || "new"}
          b={b}
          k={k}
          row={edit.id ? edit : null}
          close={() => {
            editor(null);
            nav("/" + k, { replace: true });
          }}
        />
      ) : (
        <Alert
          text={
            b.error ||
            (b.invalidRecords?.some((r) => r?.kind === k)
              ? "Some records have incomplete data and cannot be displayed."
              : "")
          }
        />
      )}
      {item && (
        <div>
          <button className="btn-secondary mb-2" onClick={() => setView(null)}>
            Close details
          </button>
          {k === "items" && <Label key={item.id} item={item} />}
          {docs.includes(k) ? (
            <Preview r={item} />
          ) : ["customers", "vendors"].includes(k) ? (
            <Statement b={b} r={item} />
          ) : (
            <div className="vw-panel">
              <h2>{item.data.name}</h2>
              <p>{item.data.description}</p>
              <p>{item.data.footer}</p>
              {item.has_receipt && <Receipt key={item.id} b={b} id={item.id} />}
              {item.data.logo && (
                <img className="h-16" src={item.data.logo} alt="Invoice logo" />
              )}
              {item.data.last && (
                <Link to={"/invoices/" + item.data.last}>Last invoice</Link>
              )}
            </div>
          )}
        </div>
      )}
      {k === "time" && (
        <div className="vw-bar">
          <label>
            7 days starting{" "}
            <input
              type="date"
              value={week}
              onChange={(e) => setWeek(e.target.value)}
            />
          </label>
          <strong>
            {sum(rows, (r) => r.data.hours).toFixed(2)} hours ·{" "}
            {sum(
              rows.filter(
                (r) =>
                  r.data.billable &&
                  r.state !== "Invoiced" &&
                  r.state !== "Rejected",
              ),
              (r) => r.data.hours,
            ).toFixed(2)}{" "}
            unbilled
          </strong>
        </div>
      )}
      {!(edit && b.write) && (
        <div className={inlineActions ? "vw-panel list-panel" : "vw-panel"}>
          <div className={inlineActions ? "vw-bar list-toolbar" : "vw-bar"}>
            <Finder value={q} set={search} />
            {["vendors", "quotes"].includes(k) && (
              <Link
                className="btn-secondary"
                to={"/insights?tab=" + k[0].toUpperCase() + k.slice(1)}
              >
                View {k} report →
              </Link>
            )}
            <div className="list-buttons">
              {k === "recurring" && createAction}
              <button
                className="btn-secondary"
                onClick={() =>
                  k === "customers"
                    ? csv(k, [
                        [
                          "Name",
                          "Phone",
                          "Email",
                          "GSTIN",
                          "Address",
                          "State",
                          "Tags",
                        ],
                        ...rows.map(({ data: d }) => [
                          d.name,
                          d.phone,
                          d.email,
                          d.gstin,
                          d.address,
                          d.state,
                          d.tags,
                        ]),
                      ])
                    : csv(k, [["Name", "Details", "Value", "State"], ...table])
                }
              >
                {k === "customers" ? "Export filtered CSV" : "Export CSV"}
              </button>
              {inlineActions && k !== "recurring" && createAction}
            </div>
          </div>
          <Grid
            labels={[
              "Name",
              "Details",
              ["customers", "vendors"].includes(k)
                ? "GSTIN"
                : k === "projects"
                  ? "Budget"
                  : "Value",
              "Status",
              "Actions",
            ]}
            empty={
              q
                ? "No matches."
                : "No " +
                  names[k].toLowerCase() +
                  " yet. Use the button above to get started."
            }
            rows={rows.map((r, i) => [
              ...table[i],
              <div className="vw-links">
                <button
                  onClick={() => {
                    editor(null);
                    setView(r.id);
                  }}
                >
                  View
                </button>
                {r.data.proforma_id && (
                  <Link to={"/proformas?id=" + r.data.proforma_id}>
                    View proforma
                  </Link>
                )}
                {r.data.invoice_id && (
                  <Link to={"/invoices/" + r.data.invoice_id}>Invoice</Link>
                )}
                {b.write && (
                  <>
                    {["Draft", "Active"].includes(r.state) &&
                      k !== "recurring" && (
                        <button
                          onClick={() =>
                            docs.includes(k) ? launch(r, "edit") : editor(r)
                          }
                        >
                          Edit
                        </button>
                      )}
                    {[
                      "customers",
                      "items",
                      "vendors",
                      "projects",
                      "drafts",
                    ].includes(k) &&
                      ["Active", "Draft"].includes(r.state) && (
                        <button
                          onClick={() =>
                            confirm("Remove this " + singular[k] + "?") &&
                            b.run(() => api.delete("/business/records/" + r.id))
                          }
                        >
                          Delete
                        </button>
                      )}
                    {k === "recurring" &&
                      r.state === "Active" &&
                      r.data.next <= today() && (
                        <button
                          onClick={() =>
                            confirm("Issue the next invoice now?") &&
                            b.run(
                              () => api.post("/business/run/" + r.id),
                              (v) => nav("/invoices/" + v.id),
                            )
                          }
                        >
                          Run now
                        </button>
                      )}
                    {k === "quotes" && ["Draft", "Sent"].includes(r.state) && (
                      <button
                        disabled={b.busy}
                        onClick={() =>
                          confirm(
                            "Email a portal link to " +
                              (b.find(r.data.details.contact)?.data.email ||
                                "the customer") +
                              "?",
                          ) &&
                          b.run(
                            () => api.post("/business/quote-email/" + r.id),
                            () => b.err("Quote emailed."),
                          )
                        }
                      >
                        Email quote
                      </button>
                    )}
                    {transitions[k]?.[r.state]?.map((s) => (
                      <button
                        key={s}
                        disabled={b.busy}
                        onClick={() =>
                          confirm("Record status as " + s + "?") &&
                          b.run(() =>
                            api.post("/business/records/" + r.id + "/" + s),
                          )
                        }
                      >
                        Mark {s}
                      </button>
                    ))}
                    {k === "quotes" &&
                      r.state === "Accepted" &&
                      !r.data.proforma_id && (
                        <button onClick={() => launch(r, "proforma")}>
                          Create proforma
                        </button>
                      )}
                    {!r.data.proforma_id &&
                      (["Accepted", "Delivered", "Received"].includes(
                        r.state,
                      ) ||
                        (k === "drafts" && r.state === "Draft") ||
                        (r.data.billable &&
                          ["Active", "Approved"].includes(r.state) &&
                          (k !== "time" || r.state === "Approved"))) && (
                        <button onClick={() => launch(r, "convert")}>
                          Convert to invoice <ArrowRight size={14} />
                        </button>
                      )}
                  </>
                )}
              </div>,
            ])}
          />
        </div>
      )}
      {k === "projects" && <Tasks key={b.cid} b={b} />}
    </>
  );
}
