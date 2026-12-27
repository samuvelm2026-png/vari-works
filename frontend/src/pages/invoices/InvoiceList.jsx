import Business from "../../business/Business";
import Skeleton from "../../components/ui/Skeleton";
import { csv } from "../../business/shared";
import { Copy, CircleSlash } from "lucide-react";
import SearchField from "../../components/ui/SearchField";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useCompany } from "../../context/CompanyContext";
import { invoicesApi } from "../../api/invoices";
import {
  PageHeader,
  Card,
  Table,
  Badge,
  RequireActiveCompany,
  ErrorBanner,
} from "../../components/ui/Primitives";

const STATUS_TONE = {
  draft: "slate",
  pending: "yellow",
  finalized: "green",
  cancelled: "red",
};

export default function InvoiceList() {
  const { activeCompanyId } = useCompany();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [month, period] = useState(""),
    [payment, pay] = useState("");
  const filtered = invoices.filter(
    (i) =>
      i.invoice_date.startsWith(month) &&
      (!payment || i.payment_status === payment),
  );
  const [params] = useSearchParams();
  const initialDirection = params.get("direction");
  useEffect(
    () =>
      setDirection(
        ["sales", "purchase"].includes(initialDirection)
          ? initialDirection
          : "",
      ),
    [initialDirection],
  );
  const [direction, setDirection] = useState(
    ["sales", "purchase"].includes(initialDirection) ? initialDirection : "",
  );

  useEffect(() => {
    if (!activeCompanyId) return;
    let cancelled = false;
    setError("");
    setLoading(true);
    invoicesApi
      .list({ search, direction })
      .then((data) => !cancelled && setInvoices(data))
      .catch(
        (err) =>
          !cancelled && setError(err.message || "Failed to load invoices"),
      )
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [activeCompanyId, search, direction]);

  const handleCancel = async (id) => {
    if (!confirm("Cancel this invoice? This cannot be undone.")) return;
    try {
      setError("");
      await invoicesApi.cancel(id);
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === id ? { ...inv, status: "cancelled" } : inv,
        ),
      );
    } catch (err) {
      setError(err.message || "Could not cancel invoice");
    }
  };

  const handleDuplicate = async (id) => {
    try {
      setError("");
      const created = await invoicesApi.duplicate(id);
      setInvoices((prev) => [created, ...prev]);
    } catch (err) {
      setError(err.message || "Could not duplicate invoice");
    }
  };

  return (
    <RequireActiveCompany activeCompanyId={activeCompanyId}>
      <PageHeader
        title="Invoices"
        subtitle="Sales and purchase invoices for the selected company."
        action={
          <Link to="/invoices/new" className="btn-primary">
            + New invoice
          </Link>
        }
      />

      {params.get("tab") === "drafts" ? (
        <>
          <Link className="btn-secondary" to="/invoices">
            ← All invoices
          </Link>
          <Business k="drafts" />
        </>
      ) : (
        <>
          <div className="invoice-filters">
            <SearchField
              label="Search invoices"
              placeholder="Invoice, party or GSTIN"
              value={search}
              onChange={setSearch}
            />
            <select
              aria-label="Invoice direction"
              className="input max-w-[160px]"
              value={direction}
              onChange={(e) => setDirection(e.target.value)}
            >
              <option value="">All directions</option>
              <option value="sales">Sales</option>
              <option value="purchase">Purchase</option>
            </select>
            <select
              aria-label="Payment status"
              className="input max-w-[165px]"
              value={payment}
              onChange={(e) => pay(e.target.value)}
            >
              <option value="">All payments</option>
              {["unpaid", "partial", "paid", "settled"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <input
              className="input max-w-[205px]"
              aria-label="Invoice month"
              type="month"
              value={month}
              onChange={(e) => period(e.target.value)}
            />
            <button
              className="btn-secondary"
              onClick={() =>
                csv("invoices", [
                  [
                    "Invoice",
                    "Date",
                    "Name",
                    "Direction",
                    "Total",
                    "Status",
                    "Payment",
                  ],
                  ...filtered.map((x) => [
                    x.invoice_number,
                    x.invoice_date,
                    x.party_name,
                    x.direction,
                    x.grand_total,
                    x.status,
                    x.payment_status,
                  ]),
                ])
              }
            >
              Export CSV
            </button>
            <Link className="btn-secondary" to="/invoices?tab=drafts">
              Drafts
            </Link>
          </div>

          <Card className="invoice-directory">
            <ErrorBanner message={error} />
            {loading ? (
              <Skeleton variant="list" />
            ) : (
              <Table
                columns={[
                  "Invoice number",
                  "Date",
                  "Party",
                  "Direction",
                  "Amount",
                  "Status",
                  "Payment",
                  "Actions",
                ]}
                rows={filtered}
                emptyText={
                  month || payment || search || direction
                    ? "No matching invoices"
                    : "No invoices yet"
                }
                renderRow={(inv) => (
                  <tr key={inv.id} className="text-slate-700">
                    <td
                      data-title="Invoice number"
                      className="px-5 py-3 tabular-nums"
                    >
                      <Link
                        to={`/invoices/${inv.id}`}
                        className="text-ink font-semibold hover:underline"
                      >
                        {inv.invoice_number}
                      </Link>
                    </td>
                    <td data-title="Date" className="px-5 py-3">
                      {inv.invoice_date}
                    </td>
                    <td data-title="Party" className="px-5 py-3">
                      {inv.party_name}
                    </td>
                    <td data-title="Direction" className="px-5 py-3 capitalize">
                      {inv.direction}
                    </td>
                    <td data-title="Amount" className="px-5 py-3 font-semibold">
                      ₹
                      {Number(inv.grand_total).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td data-title="Status" className="px-5 py-3">
                      <Badge tone={STATUS_TONE[inv.status] || "slate"}>
                        {inv.status}
                      </Badge>
                    </td>
                    <td data-title="Payment" className="px-5 py-3 capitalize">
                      {!["cancelled", "draft"].includes(inv.status) &&
                      ["unpaid", "partial"].includes(inv.payment_status) ? (
                        <Link
                          className="underline underline-offset-4 text-purple-900"
                          title="View balance and payment options"
                          to={"/invoices/" + inv.id + "?record=1"}
                        >
                          {inv.payment_status} · {inv.direction==="purchase"?"Pay":"Collect"} ↗
                        </Link>
                      ) : (
                        inv.payment_status
                      )}
                    </td>
                    <td
                      data-title="Actions"
                      className="px-5 py-3 text-right whitespace-nowrap"
                    >
                      <button
                        className="invoice-action duplicate mr-2"
                        aria-label={`Duplicate ${inv.invoice_number}`}
                        title="Duplicate"
                        onClick={() => handleDuplicate(inv.id)}
                      >
                        <Copy size={15} aria-hidden="true" />
                        <span>Duplicate</span>
                      </button>
                      {inv.status !== "cancelled" && (
                        <button
                          className="invoice-action cancel"
                          aria-label={`Cancel ${inv.invoice_number}`}
                          title="Cancel"
                          onClick={() => handleCancel(inv.id)}
                        >
                          <CircleSlash size={15} aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              />
            )}
          </Card>
        </>
      )}
    </RequireActiveCompany>
  );
}
