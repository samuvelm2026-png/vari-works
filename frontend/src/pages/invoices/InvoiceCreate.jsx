import { money } from "../../business/amount";
import { api } from "../../api/client";
import { useBook, errorText, today } from "../../business/shared";
import Icon from "../../components/ui/icons";
import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useCompany } from "../../context/CompanyContext";

import {
  ErrorBanner,
  RequireActiveCompany,
  Spinner,
} from "../../components/ui/Primitives";

const GST_RATES = [0, 5, 12, 18, 28];
import { GST_STATES, CUSTOM } from "../../components/ui/formOptions";
const INDUSTRY_MODES = [
  "trading_retail",
  "manufacturing",
  "services",
  "transport_logistics",
  "construction",
  "healthcare",
  "restaurant",
  "ecommerce",
];

const emptyLineItem = () => ({
  description: "",
  hsn_sac: "",
  quantity: "1",
  unit: "NOS",
  rate: "",
  discount_percent: "0",
  gst_rate: "18",
});

function calcLine(li) {
  const qty = parseFloat(li.quantity) || 0;
  const rate = parseFloat(li.rate) || 0;
  const discountPct = parseFloat(li.discount_percent) || 0;
  const gstRate = parseFloat(li.gst_rate) || 0;
  const gross = qty * rate;
  const taxable = gross - gross * (discountPct / 100);
  const tax = taxable * (gstRate / 100);
  return { taxable, tax, total: taxable + tax };
}

const itemFields = [
  ["description", "Description"],
  ["hsn_sac", "HSN/SAC"],
  ["quantity", "Qty"],
  ["unit", "Unit"],
  ["rate", "Rate (₹)"],
  ["discount_percent", "Discount %"],
  ["gst_rate", "GST"],
];
const numericFields = {
  quantity: { type: "number", min: 0, step: "any" },
  rate: { type: "number", min: 0, step: "any" },
  discount_percent: { type: "number", min: 0, max: 100, step: "any" },
};
export default function InvoiceCreate() {
  const { activeCompanyId, activeCompany, loading } = useCompany();
  if (loading && !activeCompany) return <Spinner />;
  return (
    <RequireActiveCompany activeCompanyId={activeCompany?.id}>
      {activeCompany && (
        <InvoiceEditor key={activeCompanyId} activeCompany={activeCompany} />
      )}
    </RequireActiveCompany>
  );
}

function InvoiceEditor({ activeCompany }) {
  const navigate = useNavigate();

  const raw = useLocation().state || {},
    prefill = raw.company && raw.company !== activeCompany.id ? {} : raw;
  const b = useBook(),
    kind = prefill.kind || "issue",
    p = prefill.doc?.invoice || {},
    d = prefill.doc?.details || {},
    r = prefill.party?.data || {},
    entry = prefill.entry?.data;
  const label = {
    issue: "invoice",
    drafts: "draft",
    quotes: "quote",
    proformas: "proforma invoice",
    orders: "purchase order",
    challans: "delivery challan",
  }[kind];
  const [percent,setPercent] = useState(prefill.doc?.advance_percent ?? 0);
  const converting = !!prefill.source && prefill.sourceKind !== "drafts";
  const dueFrom = (day) =>
    day && r.terms != null
      ? new Date(Date.parse(day) + Number(r.terms) * 86400000)
          .toISOString()
          .slice(0, 10)
      : "";
  const [auto, remind] = useState(false);
  const [contact, link] = useState(d.contact || prefill.party?.id || ""),
    [project, assign] = useState(d.project || entry?.project || ""),
    [due, date] = useState(
      converting
        ? dueFrom(today())
        : d.due || dueFrom(p.invoice_date || today()),
    ),
    [terms, term] = useState(d.terms),
    [reference, ref] = useState(d.reference || "");
  function choose(id) {
    link(id);
    remind(false);
    assign("");
    const a = b.find(id)?.data || {};
    setPartyName(a.name || "");
    setPartyAddress(a.address || "");
    setPartyGstin(a.gstin || "");
    setPartyStateCode(a.state || "");
    date(
      id && invoiceDate
        ? new Date(Date.parse(invoiceDate) + Number(a.terms || 0) * 86400000)
            .toISOString()
            .slice(0, 10)
        : "",
    );
  }
  function addItem(id) {
    const a = b.find(id)?.data;
    if (!a) return;
    const row = {
      ...emptyLineItem(),
      description: [a.name, a.description]
        .filter(Boolean)
        .join(" · ")
        .slice(0, 255),
      hsn_sac: a.hsn_sac,
      rate: a.rate,
      unit: a.unit,
      gst_rate: a.gst_rate,
      itemId: id,
    };
    setLineItems((old) =>
      old.length === 1 && !old[0].description && !old[0].rate
        ? [row]
        : [...old, row],
    );
  }
  const [lots, setLots] = useState([]);
  useEffect(() => {
    let live = true;
    setLots([]);
    if (b.cid)
      api
        .get("/books/stock")
        .then((v) => {
          if (live) setLots(v);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [b.cid]);
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState(
    p.supplier_invoice_number || "",
  );
  const [direction, setDirection] = useState(
    p.direction || prefill.direction || "sales",
  );
  const [invoiceDate, setInvoiceDate] = useState(
    converting ? today() : p.invoice_date || today(),
  );
  const [partyName, setPartyName] = useState(p.party_name || r.name || "");
  const [partyGstin, setPartyGstin] = useState(
    p.party_gstin || r.gstin || prefill.gstin || "",
  );
  const [partyStateCode, setPartyStateCode] = useState(
    p.party_state_code ||
      r.state ||
      (GST_STATES[(prefill.gstin || "").slice(0, 2)]
        ? prefill.gstin.slice(0, 2)
        : ""),
  );
  const [partyAddress, setPartyAddress] = useState(
    p.party_address || r.address || "",
  );
  const [isExport, setIsExport] = useState(!!p.is_export);
  const [isLutExport, setIsLutExport] = useState(!!p.is_lut_export);
  const initialIndustry =
    p.industry_details?.custom_industry ||
    p.industry_mode ||
    activeCompany?.default_industry ||
    "";
  const [industryMode, setIndustryMode] = useState(
    initialIndustry && !INDUSTRY_MODES.includes(initialIndustry)
      ? CUSTOM
      : initialIndustry,
  );
  const [customIndustry, setCustomIndustry] = useState(initialIndustry);
  const [notes, setNotes] = useState(p.notes || "");
  const [lineItems, setLineItems] = useState(
    p.line_items ||
      (entry
        ? [
            {
              ...emptyLineItem(),
              description: entry.name,
              quantity: entry.hours || 1,
              rate: entry.rate ?? entry.amount,
            },
          ]
        : [emptyLineItem()]),
  );
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (error) document.querySelector("main")?.scrollTo(0, 0);
  }, [error]);
  const updateLine = (idx, field, value) => {
    setLineItems((prev) =>
      prev.map((li, i) => (i === idx ? { ...li, [field]: value } : li)),
    );
  };
  const addLine = () => setLineItems((prev) => [...prev, emptyLineItem()]);
  const removeLine = (idx) =>
    setLineItems((prev) => prev.filter((_, i) => i !== idx));

  const supplyType = isExport
    ? "export"
    : !partyStateCode
      ? null
      : partyStateCode === activeCompany?.state_code
        ? "intra_state"
        : "inter_state";

  const totals = lineItems.reduce(
    (acc, li) => {
      const { taxable, tax, total } = calcLine(li);
      acc.taxable += taxable;
      acc.tax += isLutExport ? 0 : tax;
      acc.total += isLutExport ? taxable : total;
      return acc;
    },
    { taxable: 0, tax: 0, total: 0 },
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const gstin = partyGstin.trim().toUpperCase();
    if (
      gstin &&
      !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)
    ) {
      setError("Enter a valid 15-character GSTIN or leave it empty for B2C.");
      return;
    }
    if (!isExport && !partyStateCode) {
      setError("Please select the party state.");
      return;
    }
    if (!isExport && gstin && gstin.slice(0, 2) !== partyStateCode) {
      setError("Selected state does not match GSTIN.");
      return;
    }
    if (lineItems.some((li) => !(Number(li.quantity) > 0))) {
      setError("Quantity must be greater than zero.");
      return;
    }
    if (industryMode === CUSTOM && !customIndustry.trim()) {
      setError("Enter your industry name.");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        direction,
        bill_id: p.bill_id || prefill.billId || null,
        supplier_invoice_number:
          direction === "purchase"
            ? supplierInvoiceNumber.trim() || null
            : null,
        invoice_date: invoiceDate,
        party_name: partyName,
        party_gstin: gstin || null,
        party_state_code: isExport ? null : partyStateCode,
        party_address: partyAddress || null,
        is_export: isExport,
        is_lut_export: isExport && isLutExport,
        industry_mode: industryMode === CUSTOM ? null : industryMode || null,
        industry_details:
          industryMode === CUSTOM
            ? { custom_industry: customIndustry.trim() }
            : null,
        notes: notes || null,
        line_items: lineItems.map((li) => ({
          item_id: li.itemId || li.item_id || null,
          stock_id: li.stock_id || null,
          description: li.description,
          hsn_sac: li.hsn_sac,
          quantity: parseFloat(li.quantity) || 0,
          unit: li.unit,
          rate: parseFloat(li.rate) || 0,
          discount_percent: parseFloat(li.discount_percent) || 0,
          gst_rate: parseFloat(li.gst_rate),
        })),
      };
      const target =
        e.nativeEvent.submitter?.value === "draft" ? "drafts" : kind;
      const result = await api.post("/business/documents", {
        kind: target,
        advance_percent: target==="proformas" ? percent || 0 : undefined,
        invoice: payload,
        id: prefill.editId,
        source: prefill.source,
        details: {
          auto_remind: target === "issue" && auto,
          contact: contact || null,
          project: project || null,
          due: due || null,
          reference,
          terms: terms ?? b.brand?.terms ?? "",
          items: [
            ...new Set([
              ...(d.items || []),
              ...lineItems.map((l) => l.itemId || l.item_id).filter(Boolean),
            ]),
          ],
        },
      });
      navigate(
        target === "issue"
          ? "/invoices/" + result.id
          : target === "drafts"
            ? "/invoices?tab=drafts"
            : target==="proformas" ? "/proformas?id="+result.id : "/" + target,
        {
          replace: true,
        },
      );
    } catch (err) {
      setError(errorText(err));
      document.querySelector("main")?.scrollTo(0, 0);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <header className="invoice-title">
        <span className="draft-pill">● Draft</span>
        <div className="flex gap-2 flex-wrap">
          {kind === "issue" && !prefill.source && (
            <button
              className="btn-secondary"
              type="submit"
              form="invoice-editor"
              value="draft"
              disabled={submitting}
            >
              Save draft
            </button>
          )}
          <button
            type="submit"
            form="invoice-editor"
            aria-busy={submitting}
            disabled={submitting}
            className="btn-primary"
          >
            <Icon name="save" />
            {submitting ? "Saving…" : "Save " + label}
          </button>
        </div>
      </header>
      <form
        id="invoice-editor"
        className="invoice-editor card"
        onSubmit={handleSubmit}
      >
        {["quotes", "orders", "challans", "proformas"].includes(kind) && (
          <p className="mb-3 text-sm">
            Choose a saved {kind === "orders" ? "vendor" : "customer"} to link
            this {label}.{" "}
            {kind === "quotes"
              ? "Mark Sent to share it in the customer portal."
              : ""}
          </p>
        )}
        {prefill.sourceKind==="proformas" && kind==="issue" && <p className="mb-3">Review the tax invoice for {prefill.doc.number}. Recorded advances will be applied when you save.</p>}
        <ErrorBanner message={error || b.error} />
        <div className="vw-form mb-4">
          <label>
            Saved {direction === "sales" ? "customer" : "vendor"}
            <select
              className="input"
              value={contact}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Manual entry</option>
              {b
                .list(direction === "sales" ? "customers" : "vendors")
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.data.name} {x.data.gstin}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {["quotes","proformas"].includes(kind) ? "Valid until" : "Due date"}
            <input
              className="input"
              type="date"
              value={due}
              onChange={(e) => date(e.target.value)}
            />
          </label>
          <label>
            Reference / PO
            <input
              className="input"
              value={reference}
              onChange={(e) => ref(e.target.value)}
            />
          </label>
          {kind==="proformas" && <label>Requested advance (%)
            <input className="input" type="number" min="0" max="100" step="0.01" value={percent} onChange={e=>setPercent(e.target.value)}/>
          </label>}
          {kind === "issue" && b.find(contact)?.data.portal && (
            <label>
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => remind(e.target.checked)}
              />{" "}
              Email once after due date (daily job required)
            </label>
          )}
          {contact && direction === "sales" && (
            <label>
              Project
              <select
                className="input"
                value={project}
                onChange={(e) => assign(e.target.value)}
              >
                <option value="">None</option>
                {b
                  .list("projects")
                  .filter((x) => x.data.contact === contact)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.data.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </div>
        <section>
          {direction === "purchase" && (
            <div className="mb-4">
              <label
                htmlFor="supplierInvoiceNumber"
                className="block text-sm font-medium"
              >
                Original supplier invoice number
              </label>
              <input
                className="input"
                maxLength={50}
                id="supplierInvoiceNumber"
                value={supplierInvoiceNumber}
                onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
              />
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="editor-control">
              <Icon name="person" />
              <label htmlFor="direction" className="label">
                Direction
              </label>
              <select
                className="input"
                id="direction"
                disabled={kind !== "issue" || !!prefill.source}
                value={direction}
                onChange={(e) => {
                  setDirection(e.target.value);
                  choose("");
                }}
              >
                <option value="sales">Sales</option>
                <option value="purchase">Purchase</option>
              </select>
            </div>
            <div className="editor-control">
              <Icon name="calendar" />
              <label htmlFor="invoiceDate" className="label">
                {kind === "issue" ? "Invoice" : "Document"} date
              </label>
              <input
                type="date"
                required
                className="input"
                id="invoiceDate"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
              />
            </div>
            <div className="editor-control">
              <Icon name="layers" />
              <label htmlFor="industryMode" className="label">
                Industry mode
              </label>
              <select
                className="input"
                id="industryMode"
                value={industryMode}
                onChange={(e) => setIndustryMode(e.target.value)}
              >
                <option value="">None</option>
                {INDUSTRY_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m.charAt(0).toUpperCase() + m.slice(1).replace(/_/g, " ")}
                  </option>
                ))}
                <option value={CUSTOM}>Other / Add custom industry</option>
              </select>
              {industryMode === CUSTOM && (
                <input
                  required
                  maxLength={50}
                  className="input mt-2"
                  value={customIndustry}
                  placeholder="Enter your own industry"
                  onChange={(e) => setCustomIndustry(e.target.value)}
                />
              )}
            </div>
          </div>
        </section>

        <section>
          <h2>
            <Icon name="person" />
            {direction === "purchase" ? "Supplier" : "Bill to"}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="partyName" className="label">
                Party name
              </label>
              <input
                required
                className="input"
                id="partyName"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
              />
            </div>
            {!isExport && (
              <div>
                <label htmlFor="partyStateCode" className="label">
                  Party State
                </label>
                <select
                  className="input"
                  required
                  id="partyStateCode"
                  value={partyStateCode}
                  onChange={(e) => setPartyStateCode(e.target.value)}
                >
                  <option value="">Select state</option>
                  {Object.entries(GST_STATES)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([code, name]) => (
                      <option key={code} value={code}>
                        {name} ({code})
                      </option>
                    ))}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="partyGstin" className="label">
                Party GSTIN (optional for B2C)
              </label>
              <input
                maxLength={15}
                className="input uppercase"
                id="partyGstin"
                value={partyGstin}
                onChange={(e) => {
                  const value = e.target.value.toUpperCase();
                  setPartyGstin(value);
                  if (value.length === 15 && GST_STATES[value.slice(0, 2)]) {
                    setPartyStateCode(value.slice(0, 2));
                  }
                }}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="partyAddress" className="label">
                Party address
              </label>
              <textarea
                rows={2}
                className="input"
                id="partyAddress"
                value={partyAddress}
                onChange={(e) => setPartyAddress(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isExport}
                onChange={(e) => {
                  setIsExport(e.target.checked);
                  if (!e.target.checked) setIsLutExport(false);
                }}
              />
              Export supply
            </label>
            {isExport && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={isLutExport}
                  onChange={(e) => setIsLutExport(e.target.checked)}
                />
                Zero-rated under LUT (no IGST charged)
              </label>
            )}
          </div>
          {supplyType && (
            <p className="text-xs text-slate-400 mt-3">
              Detected supply type:{" "}
              <span className="font-semibold text-slate-600">
                {supplyType.replace("_", "-")}
              </span>
            </p>
          )}
        </section>
        <section>
          <h2>
            <Icon name="layers" />
            Line items
          </h2>
          <datalist id="invoice-units">
            {["NOS", "PCS", "KG", "GMS", "LTR", "MTR", "BOX", "HRS", "SET"].map(
              (unit) => (
                <option key={unit}>{unit}</option>
              ),
            )}
          </datalist>
          <div className="line-scroll">
            <table className="line-table">
              <thead>
                <tr>
                  {itemFields.map(([key, label]) => (
                    <th key={key}>{label}</th>
                  ))}
                  <th>Taxable value</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lineItems.map((li, idx) => (
                  <tr key={idx}>
                    {itemFields.map(([field, label]) => (
                      <td key={field}>
                        {field === "gst_rate" ? (
                          <select
                            required
                            aria-label={label + " " + (idx + 1)}
                            className="input"
                            value={li[field]}
                            onChange={(e) =>
                              updateLine(idx, field, e.target.value)
                            }
                          >
                            <option value="" disabled>
                              GST
                            </option>
                            {GST_RATES.map((rate) => (
                              <option key={rate} value={rate}>
                                {rate}%
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            required={field !== "discount_percent"}
                            aria-label={label + " " + (idx + 1)}
                            className="input"
                            {...numericFields[field]}
                            list={
                              field === "unit" ? "invoice-units" : undefined
                            }
                            maxLength={field === "unit" ? 10 : undefined}
                            value={li[field]}
                            onChange={(e) =>
                              updateLine(idx, field, e.target.value)
                            }
                          />
                        )}
                      </td>
                    ))}
                    <td className="text-right font-semibold">
                      {money(calcLine(li).taxable)}
                    </td>
                    <td>
                      <button
                        type="button"
                        aria-label={"Remove line " + (idx + 1)}
                        disabled={lineItems.length === 1}
                        className="p-1 text-brand-800 disabled:opacity-25"
                        onClick={() => removeLine(idx)}
                      >
                        <Icon name="trash" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            className="btn-secondary mt-3 mr-2"
            onClick={() => setLineItems((old) => [...old, { ...old.at(-1) }])}
          >
            Copy last line
          </button>
          <button
            type="button"
            className="btn-secondary mt-3 mr-2"
            onClick={() =>
              setLineItems((old) => [
                ...old,
                {
                  ...emptyLineItem(),
                  description: "Shipping charges",
                  gst_rate: "",
                },
              ])
            }
          >
            Add shipping
          </button>
          <button
            type="button"
            className="btn-secondary mt-3"
            onClick={addLine}
          >
            <Icon name="plus" />
            Add line
          </button>
        </section>
        <select
          className="input mt-3"
          aria-label="Insert saved item"
          value=""
          onChange={(e) => addItem(e.target.value)}
        >
          <option value="">+ Insert saved item or service</option>
          {b.list("items").map((x) => (
            <option key={x.id} value={x.id}>
              {x.data.name} · {money(x.data.rate)}
            </option>
          ))}
        </select>
        {lineItems.map((li, i) => {
          const options = lots.filter(
            (l) => l.item === (li.itemId || li.item_id),
          );
          return options.length ? (
            <label key={i} className="block mt-3">
              Line {i + 1} · {options[0].name} · Stock location
              <select
                className="input"
                value={li.stock_id || ""}
                onChange={(e) => {
                  const v = e.target.value;
                  setLineItems((old) =>
                    old.map((x, n) => (n === i ? { ...x, stock_id: v } : x)),
                  );
                }}
              >
                <option value="">
                  {options.length === 1
                    ? "Automatic · " +
                      options[0].warehouse +
                      " · " +
                      options[0].batch
                    : "Select warehouse and batch"}
                </option>
                {options.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.warehouse} · {l.batch} · {l.qty} {l.unit}
                  </option>
                ))}
              </select>
            </label>
          ) : null;
        })}
        <label className="block mt-4">
          Terms
          <textarea
            className="input"
            value={terms ?? b.brand?.terms ?? ""}
            onChange={(e) => term(e.target.value)}
          />
        </label>
        <details className="invoice-notes">
          <summary>Notes{notes && " · added"}</summary>
          <textarea
            aria-label="Invoice notes"
            className="input mt-2"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </details>
        <div className="invoice-totals">
          {[
            ["Taxable value", totals.taxable, "payments"],
            ["GST", totals.tax, "percent"],
            [kind==="proformas" ? "Estimated total" : "Invoice total", kind==="proformas" ? Math.round(totals.total) : totals.total, "invoices"],
          ].map(([label, value, icon]) => (
            <div key={label}>
              <Icon name={icon} />
              <span>
                {label}
                <strong>{money(value)}</strong>
              </span>
            </div>
          ))}
        </div>
      </form>
    </>
  );
}
