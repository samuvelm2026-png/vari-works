import { SettingsPage } from "./components/WorkspaceUpdate";
import Insights from "./business/Insights";
import Books from "./pages/Books";
import Business from "./business/Business";
import { names } from "./business/shared";
import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { CompanyProvider } from "./context/CompanyContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Layout";

import Inbox from "./pages/operations/Inbox";
import Recovery from "./pages/account/Recovery";
import AccountAction from "./pages/account/AccountAction";
import AdminLogin from "./pages/AdminLogin";
import Admin from "./pages/Admin";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import CompanyList from "./pages/companies/CompanyList";
import InvoiceList from "./pages/invoices/InvoiceList";
import InvoiceCreate from "./pages/invoices/InvoiceCreate";
import InvoiceDetail from "./pages/invoices/InvoiceDetail";
import GSTReturns from "./pages/gst-returns/GSTReturns";
import ITCReconciliation from "./pages/itc/ITCReconciliation";
import Payments from "./pages/payments/Payments";
import EInvoice from "./pages/einvoice/EInvoice";
import OCRUpload from "./pages/ocr/OCRUpload";
import BulkUpload from "./pages/bulk-upload/BulkUpload";
import ComplianceCalendar from "./pages/compliance/ComplianceCalendar";
import Reports from "./pages/reports/Reports";
import AuditLog from "./pages/audit/AuditLog";

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/forgot-password" element={<Recovery />} />
        {["reset-password", "verify-email", "resend-verification"].map(
          (action) => (
            <Route
              key={action}
              path={"/" + action}
              element={<AccountAction key={action} action={action} />}
            />
          ),
        )}
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin/:section" element={<Admin />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/signin" element={<Login />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route
          path="/"
          element={
            <ProtectedRoute>
              <CompanyProvider>
                <Layout />
              </CompanyProvider>
            </ProtectedRoute>
          }
        >
          {Object.keys(names)
            .filter((k) => k !== "invoices" && k !== "drafts")
            .map((k) => (
              <Route key={k} path={k} element={<Business k={k} />} />
            ))}
          <Route path="support" element={<Inbox />} />
          {["inventory", "bank-reconciliation", "accounts", "financials"].map(
            (page) => (
              <Route
                key={page}
                path={page}
                element={<Books key={page} page={page} />}
              />
            ),
          )}
          <Route path="insights" element={<Insights />} />
          <Route index element={<Dashboard />} />
          <Route path="companies" element={<CompanyList />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route
            path="drafts"
            element={<Navigate replace to="/invoices?tab=drafts" />}
          />
          <Route path="invoices" element={<InvoiceList />} />
          <Route path="invoices/new" element={<InvoiceCreate />} />
          <Route path="invoices/:id" element={<InvoiceDetail />} />
          <Route path="gst-returns" element={<GSTReturns />} />
          <Route path="itc" element={<ITCReconciliation />} />
          <Route path="payments" element={<Payments />} />
          <Route path="einvoice" element={<EInvoice />} />
          <Route path="ocr" element={<OCRUpload />} />
          <Route path="bulk-upload" element={<BulkUpload />} />
          <Route path="compliance" element={<ComplianceCalendar />} />
          <Route path="reports" element={<Reports />} />
          <Route path="audit" element={<AuditLog />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
