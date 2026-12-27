import Skeleton from "../../components/ui/Skeleton";
import { Settlement } from "../../business/Business";
import { useBook } from "../../business/shared";
import InvoiceSheet from "./InvoiceSheet";
import { Copy, CircleSlash, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useCompany } from "../../context/CompanyContext";
import { downloadBill } from "../ocr/PrivateBills";
import { invoicesApi } from "../../api/invoices";

import { PageHeader, ErrorBanner } from "../../components/ui/Primitives";

export default function InvoiceDetail() {
  const [paper, choosePaper] = useState("");
  const { id } = useParams();
  const { activeCompany } = useCompany();
  const navigate = useNavigate();
  const [invoice, setInvoice] = useState(null);
  const b = useBook();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMsg, setActionMsg] = useState("");

  const [savingPdf, setSavingPdf] = useState(false);
  async function savePdf() {
    setSavingPdf(true);
    setActionMsg("");
    const sheet = document.querySelector(".invoice-sheet");
    try {
      const { downloadPdf } = await import("./downloadPdf");
      await downloadPdf(sheet, invoice.invoice_number);
    } catch {
      setActionMsg(
        "PDF download failed. Please retry or use Print to save as PDF.",
      );
    } finally {
      setSavingPdf(false);
    }
  }

  const load = (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    invoicesApi
      .get(id)
      .then(setInvoice)
      .catch((err) => setError(err.message || "Invoice not found"))
      .finally(() => setLoading(false));
  };

  useEffect(load, [id]);

  const handleCancel = async () => {
    if (!confirm(invoice.portal ? "Local cancellation does not cancel an IRN or e-way bill. Check the issuing portal first. Continue locally?" : "Cancel this invoice?")) return;
    try {
      await invoicesApi.cancel(id);
      load();
    } catch (err) {
      setActionMsg(err.message || "Could not cancel invoice");
    }
  };

  const handleDuplicate = async () => {
    try {
      const created = await invoicesApi.duplicate(id);
      navigate(`/invoices/${created.id}`);
    } catch (err) {
      setActionMsg(err.message || "Could not duplicate invoice");
    }
  };

  if (loading || (!b.ready && !b.error)) return <Skeleton variant="invoice" />;
  if (error) return <ErrorBanner message={error} />;
  if (!invoice) return null;
  if (invoice.company_id !== activeCompany?.id) return <Link to="/invoices">Open invoices for the selected company</Link>;

  return (
    <div>
      <div className="print:hidden">
        <PageHeader
          title={invoice.invoice_number}
          subtitle={`${invoice.direction === "sales" ? "Sales" : "Purchase"} invoice · ${invoice.invoice_date}`}
          action={
            <div className="flex flex-wrap gap-2 print:hidden">
              {invoice.bill_image_url?.startsWith("/ocr/bills/") && (
                <button
                  className="btn-secondary"
                  onClick={() =>
                    downloadBill(invoice.bill_image_url).catch((e) =>
                      setActionMsg(e.message),
                    )
                  }
                >
                  Download original bill
                </button>
              )}
              <select
                aria-label="Paper size"
                className="btn-secondary"
                value={paper || b.brand?.paper || "A4"}
                onChange={(e) => choosePaper(e.target.value)}
              >
                {["A4", "A5", "Letter", "Legal", "80mm", "58mm"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <button
                className="btn-primary"
                aria-busy={savingPdf}
                disabled={savingPdf || !b.ready}
                onClick={savePdf}
              >
                <Download size={16} />{" "}
                {savingPdf ? "Preparing PDF…" : "Download PDF"}
              </button>
              <button className="btn-secondary" onClick={() => window.print()}>
                Print
              </button>
              <button
                className="invoice-action duplicate"
                onClick={handleDuplicate}
              >
                <Copy size={15} aria-hidden="true" /> Duplicate
              </button>
              {invoice.direction==="sales" && ["pending","finalized"].includes(invoice.status) &&
                <Link className="btn-secondary" to={"/einvoice?sale="+id}>E-Invoice / E-Way Bill</Link>}
              {invoice.status !== "cancelled" && (
                <button
                  className="invoice-action cancel"
                  onClick={handleCancel}
                >
                  <CircleSlash size={15} aria-hidden="true" /> Cancel invoice
                </button>
              )}
            </div>
          }
        />
      </div>

      {actionMsg && (
        <p className="print:hidden text-sm text-slate-600 bg-slate-100 rounded-lg px-4 py-3 mb-4">
          {actionMsg}
        </p>
      )}

      <Settlement key={invoice.id+":"+b.invoices.find(x=>x.id===invoice.id)?.open} b={b} id={invoice.id} refresh={() => load(true)} />
      <InvoiceSheet
        brand={{ ...b.brand, paper: paper || b.brand?.paper || "A4" }}
        invoice={{...invoice, open:b.invoices.find(x=>x.id===invoice.id)?.open}}
        company={activeCompany}
      />

      <Link
        to="/invoices"
        className="print:hidden inline-block mt-6 text-sm font-semibold text-slate-500 hover:text-ink"
      >
        ← Back to invoices
      </Link>
    </div>
  );
}
