import { plainAmount } from "../../business/amount";
import Exports from "../../business/Exports";
import { Grid } from "../../business/shared";
import FilePicker from "../../components/ui/FilePicker";
import { useState } from "react";
import { useCompany } from "../../context/CompanyContext";
import { apiRequest } from "../../api/client";
import { itcApi } from "../../api/modules";
import {
  PageHeader,
  Card,
  Badge,
  RequireActiveCompany,
  ErrorBanner,
  Spinner,
  Table,
  EmptyState,
} from "../../components/ui/Primitives";

const currentPeriod = new Date().toLocaleDateString("sv-SE").slice(0, 7);

export default function ITCReconciliation() {
  const { activeCompanyId } = useCompany();
  const [period, setPeriod] = useState(currentPeriod);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [syncMsg, setSyncMsg] = useState("");
  const [only, toggle] = useState(true);
  const [comparison, setComparison] = useState(null);
  const [file, setFile] = useState(null);
  const [checking, check] = useState(false);
  const manual = async (upload) => {
    if (checking || !period) return;
    check(true);
    setError("");
    setComparison(null);
    try {
      if (upload) {
        const form = new FormData();
        form.append("file", file);
        await apiRequest(`/itc/manual-statement/${period}`, {
          method: "POST",
          body: form,
          isForm: true,
        });
      }
      setComparison({
        ...(await apiRequest(`/itc/manual-statement/${period}`)),
        company: activeCompanyId,
        period,
      });
    } catch (err) {
      setError(err.message || "Manual comparison failed");
    } finally {
      check(false);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    setError("");
    setSyncMsg("");
    try {
      const result = await itcApi.reconciliation(period);
      setData(result);
    } catch (err) {
      setError(err.detail || "Failed to load ITC reconciliation");
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async () => {
    setSyncMsg("");
    try {
      await itcApi.syncGstr2b(period);
    } catch (err) {
      setSyncMsg(
        err.detail ||
          "GSTR-2B sync is not available yet — requires GSTN/GSP credentials to be configured on the backend.",
      );
    }
  };

  return (
    <RequireActiveCompany activeCompanyId={activeCompanyId}>
      <PageHeader
        title="ITC Reconciliation"
        subtitle="Input tax credit against purchases you've recorded."
      />

      <Card className="mb-6">
        <div className="flex items-end gap-4 flex-wrap">
          <div>
            <label className="label">Period</label>
            <input
              type="month"
              disabled={checking || loading}
              className="input w-48"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                setFile(null);
                setData(null);
                setComparison(null);
                setError("");
                setSyncMsg("");
              }}
            />
          </div>
          <button
            className="btn-primary"
            onClick={fetchData}
            disabled={loading || !period}
          >
            {loading ? "Loading…" : "Load reconciliation"}
          </button>
          <button className="btn-secondary" onClick={handleSync}>
            Sync GSTR-2B
          </button>
        </div>
        {syncMsg && <p className="text-sm text-slate-600 mt-3">{syncMsg}</p>}
      </Card>

      <Card className="mb-6">
        <h2 className="font-semibold">Manual GSTR-2B comparison</h2>
        <p className="text-sm">
          Upload a normalized CSV (not the original GST portal JSON). Columns:
          supplier_gstin,invoice_number,invoice_date,cgst,sgst,igst. Upload
          replaces the selected period's statement. Dates must be YYYY-MM-DD.
        </p>
        <FilePicker
          key={period}
          accept=".csv"
          onChange={(e) => setFile(e.target.files[0])}
        />
        <button
          className="btn-primary"
          disabled={!file || checking || !period}
          onClick={() => manual(true)}
        >
          Import and compare
        </button>
        <button
          className="btn-secondary"
          disabled={checking || !period}
          onClick={() => manual(false)}
        >
          Load saved comparison
        </button>
        {comparison &&
          comparison.company === activeCompanyId &&
          comparison.period === period && (
            <div className="mt-3 overflow-auto">
              <p>
                {comparison.imported
                  ? comparison.warning
                  : "No statement imported"}
              </p>
              {comparison.imported && (
                <Mismatch
                  values={comparison.results}
                  period={period}
                  only={only}
                  toggle={toggle}
                />
              )}
            </div>
          )}
      </Card>
      {error && <ErrorBanner message={error} />}
      {loading && <Spinner />}

      {data && !loading && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <Card>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">
                Total ITC claimed locally
              </p>
              <p className="text-xl font-bold text-slate-900">
                ₹{plainAmount(data.total_itc_claimed_locally)}
              </p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">
                Total output tax
              </p>
              <p className="text-xl font-bold text-slate-900">
                ₹{plainAmount(data.total_output_tax)}
              </p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">
                GSTR-2B match status
              </p>
              <Badge tone={data.gstr2b_matched ? "green" : "yellow"}>
                {data.match_status}
              </Badge>
            </Card>
          </div>

          {data.high_itc_warning && (
            <div className="rounded-lg bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm px-4 py-3 mb-6">
              ⚠ ITC claimed this period is unusually high relative to output tax
              liability — worth a manual review.
            </div>
          )}

          <Card>
            <h2 className="font-semibold text-slate-900 mb-4">
              Purchases missing supplier GSTIN (
              {data.missing_supplier_gstin_count})
            </h2>
            {data.missing_supplier_gstin.length === 0 ? (
              <EmptyState title="All purchase invoices have a supplier GSTIN on file" />
            ) : (
              <Table
                columns={["Invoice #", "Party"]}
                rows={data.missing_supplier_gstin}
                renderRow={(row) => (
                  <tr key={row.invoice_id} className="text-slate-700">
                    <td className="px-5 py-2.5 font-mono text-xs">
                      {row.invoice_number}
                    </td>
                    <td className="px-5 py-2.5">{row.party_name}</td>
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

function Mismatch({ values, period, only, toggle }) {
  const [status, filter] = useState("");
  const columns = [
    "Internal invoice",
    "Supplier invoice",
    "GSTIN",
    "Date",
    "Status",
    "CGST Δ",
    "SGST Δ",
    "IGST Δ",
  ];
  const issues = values.filter((r) => r.status !== "matched");
  const rows = (only ? issues : values)
    .filter((r) => !status || r.status === status)
    .map((r) => [
      r.invoice_number,
      r.supplier_invoice_number,
      r.supplier_gstin,
      r.invoice_date,
      r.status,
      ...(r.delta || ["—", "—", "—"]),
    ]);
  return (
    <>
      <div className="vw-links">
        <strong>
          {issues.length} exceptions / {values.length} records
        </strong>
        <label>
          <input
            type="checkbox"
            checked={only}
            onChange={() => {
              toggle(!only);
              filter("");
            }}
          />{" "}
          Exceptions only
        </label>
        <select
          aria-label="Mismatch type"
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All statuses</option>
          {[...new Set((only ? issues : values).map((x) => x.status))].map(
            (v) => (
              <option key={v}>{v}</option>
            ),
          )}
        </select>
      </div>
      <p>Δ = books minus statement (₹). A dash means no unique pair.</p>
      <Exports title={"ITC " + period} columns={columns} rows={rows} />
      <Grid labels={columns} rows={rows} />
    </>
  );
}
