import { Component } from "react";
import { Link } from "react-router-dom";
class PageGuard extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <section className="vw-panel">
        <h2>This page could not load</h2>
        <button
          className="btn-secondary"
          onClick={() => this.setState({ failed: false })}
        >
          Retry
        </button>{" "}
        <Link to="/">Back to dashboard</Link>
      </section>
    ) : (
      this.props.children
    );
  }
}
import { Search } from "lucide-react";
import SmartSidebar from "./SmartSidebar";
import {
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  ShoppingBag,
  Wallet,
  Landmark,
  Activity as Pulse,
} from "lucide-react";
import { groups } from "../business/shared";
import AccountMenu from "./AccountMenu";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCompany } from "../context/CompanyContext";
import { usePreferences, Preferences } from "./WorkspaceTools";

const NAV_SECTIONS = [
  {
    label: "Overview",
    items: [
      { to: "/", label: "Dashboard", end: true, icon: "dashboard" },
      {
        to: "/insights",
        label: "Business insights",
        symbol: Pulse,
        icon: "insights",
      },
      {
        to: "/admin",
        label: "Customer admin",
        icon: "companies",
        adminOnly: true,
      },
    ],
  },
  ...groups,
  {
    label: "Accounting",
    items: [
      { to: "/companies", label: "Companies", icon: "companies" },
      {
        to: "/inventory",
        label: "Inventory",
        icon: "inventory",
        symbol: ShoppingBag,
      },
      {
        to: "/accounts",
        label: "Accounts & journals",
        icon: "accounts",
        symbol: Wallet,
      },
      {
        to: "/bank-reconciliation",
        label: "Bank reconciliation",
        icon: "bank-reconciliation",
        symbol: Landmark,
      },
      {
        to: "/financials",
        label: "Financial reports",
        icon: "financials",
        symbol: Pulse,
      },

      { to: "/gst-returns", label: "GST Returns", icon: "gst" },
      { to: "/itc", label: "ITC Reconciliation", icon: "itc" },
      { to: "/payments", label: "GST payments", icon: "payments" },
    ],
  },
  {
    label: "Filing & automation",
    items: [
      { to: "/einvoice", label: "E-Invoice / E-Way Bill", icon: "einvoice" },
      { to: "/ocr", label: "Bill Scanner (OCR)", icon: "ocr" },
      { to: "/bulk-upload", label: "Bulk Upload", icon: "upload" },
    ],
  },
  {
    label: "Monitoring",
    items: [
      { to: "/support", label: "Support & reminders", icon: "mail" },
      { to: "/compliance", label: "Compliance Calendar", icon: "calendar" },
      { to: "/reports", label: "Reports", icon: "reports" },
      { to: "/audit", label: "Audit Log", icon: "audit" },
    ],
  },
];

// Keep all accounting pages in Jump and page titles. Inventory owns their sidebar entry.
const inventoryTabs = new Set([
  "accounts",
  "bank-reconciliation",
  "financials",
]);
const SIDEBAR_SECTIONS = NAV_SECTIONS.map((section) => ({
  ...section,
  items: section.items.filter((item) => !inventoryTabs.has(item.to.slice(1))),
}));

const NAV_ITEMS = NAV_SECTIONS.flatMap((s) => s.items);

function usePageTitle(companyId) {
  const { pathname, state: raw, search } = useLocation();
  const state = raw?.company && raw.company !== companyId ? null : raw;
  const [first = "", second] = pathname.split("/").filter(Boolean);
  const creating = first === "invoices" && second === "new";
  const kind = creating ? state?.kind : null;
  const sectionKey = kind && !["issue", "drafts"].includes(kind) ? kind : first;
  let title =
    NAV_ITEMS.find((i) => i.to === "/" + sectionKey)?.label || "Dashboard";
  if (first === "settings") title = "Settings";
  if (creating) {
    const document =
      {
        proformas: "proforma invoice",
        quotes: "quote",
        orders: "purchase order",
        challans: "delivery challan",
        drafts: "draft",
      }[kind] || "invoice";
    title = (state?.editId ? "Edit " : "New ") + document;
  } else if (first === "invoices") {
    if (second) title = "Invoice details";
    else if (new URLSearchParams(search).get("tab") === "drafts")
      title = "Invoice drafts";
  }
  return { title, sectionKey };
}

export default function Layout() {
  const { user, logout } = useAuth();
  const workspace = useCompany();
  const [prefs, change] = usePreferences(user.id);
  const [desktop, resize] = useState(
    () => matchMedia("(min-width:768px)").matches,
  );
  useEffect(() => {
    const mq = matchMedia("(min-width:768px)");
    const handle = () => {
      resize(mq.matches);
      setNavOpen(false);
    };
    mq.addEventListener("change", handle);
    return () => mq.removeEventListener("change", handle);
  }, []);

  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { title, sectionKey } = usePageTitle(workspace.activeCompany?.id);
  const sidebarKey = inventoryTabs.has(sectionKey) ? "inventory" : sectionKey;
  const [collapsed, setCollapsed] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  // A route change must not change the drawer or move focus behind it.
  const content = useRef(null);
  useLayoutEffect(() => {
    content.current.scrollTop = 0;
    if (!document.activeElement?.closest(".workspace-sidebar"))
      content.current.focus({ preventScroll: true });
  }, [pathname]);
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e) =>
      !document.querySelector("dialog[open]") &&
      e.key === "Escape" &&
      setNavOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen]);

  const [epoch, reload] = useState(0),
    [pull, draw] = useState(0),
    start = useRef(null);
  return (
    <div
      data-theme={prefs.theme || "light"}
      data-spacing={prefs.spacing}
      className="flex h-[100dvh] overflow-hidden bg-surface print:block print:h-auto print:overflow-visible"
    >
      {navOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 md:hidden"
          onClick={() => setNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="vw-dock" data-mini={collapsed}>
        {desktop && (
          <button
            type="button"
            className="vw-dock-toggle"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            aria-controls={
              collapsed
                ? "workspace-navigation-compact"
                : "workspace-navigation"
            }
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? (
              <PanelLeftOpen size={19} />
            ) : (
              <PanelLeftClose size={19} />
            )}
          </button>
        )}
        <SmartSidebar
          key={user.id}
          user={user}
          desktop={desktop}
          compact={desktop && collapsed}
          open={navOpen}
          close={() => setNavOpen(false)}
          sections={SIDEBAR_SECTIONS}
          allSections={NAV_SECTIONS}
          active={sidebarKey}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="workspace-topbar print:hidden flex h-16 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          {!desktop && (
            <button
              aria-label="Open navigation"
              aria-expanded={navOpen}
              aria-controls="workspace-navigation"
              className="vw-tool"
              onClick={() => setNavOpen(true)}
            >
              <ChevronRight size={20} />
            </button>
          )}
          <h1 className="vw-page-name" title={title}>
            {title}
          </h1>
          <button
            className="topJump"
            aria-label="Jump to next page"
            aria-keyshortcuts="Control+k Meta+k"
            onClick={() => window.dispatchEvent(new Event("vw:jump"))}
          >
            <Search size={17} /> Jump to next… <kbd>Ctrl + K</kbd>
          </button>
          <div className="vw-actions flex items-center gap-2">
            <AccountMenu
              key={epoch}
              workspace={workspace}
              onLogout={handleLogout}
            />
          </div>
        </header>

        <main
          data-invoice-detail={/^\/invoices\/(?!new(?:\/|$))[^/]+/.test(
            pathname,
          )}
          ref={content}
          style={{ overscrollBehaviorY: "contain" }}
          onInputCapture={(e) => {
            const form = e.target.closest("form");
            if (form) form.dataset.modified = "true";
          }}
          onTouchStart={(e) => {
            start.current =
              pull >= 0 &&
              !e.currentTarget.querySelector(
                'form[data-modified], form:has([aria-label="Close form"]), form:has([type=file])',
              ) &&
              e.currentTarget.scrollTop <= 0 &&
              e.touches.length === 1 &&
              !e.target.closest("input,button,textarea,select,dialog,form")
                ? e.touches[0].clientY
                : null;
          }}
          onTouchMove={(e) => {
            if (start.current != null) {
              const delta = e.touches[0].clientY - start.current;
              if (
                e.touches.length !== 1 ||
                delta < 0 ||
                e.currentTarget.scrollTop > 0
              ) {
                start.current = null;
                draw(0);
              } else draw(Math.min(95, delta * 0.52));
            }
          }}
          onTouchCancel={() => {
            start.current = null;
            draw(0);
          }}
          onTouchEnd={() => {
            start.current = null;
            if (pull >= 65) {
              reload((v) => v + 1);
              draw(-1);
              setTimeout(() => draw(0), 900);
            } else draw(0);
          }}
          tabIndex={-1}
          className="outline-none flex-1 overflow-y-auto print:overflow-visible"
        >
          {pull !== 0 && (
            <div className="pull" style={{ height: pull < 0 ? 48 : pull }}>
              {pull < 0
                ? "Refreshing…"
                : pull >= 65
                  ? "Release to refresh"
                  : "↓ Pull to refresh"}
            </div>
          )}
          {/* Keyed by top-level section so the fade replays between sections without remounting sub-routes. */}
          <div
            key={JSON.stringify([pathname, workspace.activeCompanyId, epoch])}
            className="mx-auto w-full max-w-[1560px] vw-route px-3 pb-6 pt-2 sm:px-5 lg:px-6"
          >
            <Preferences.Provider value={{ prefs, change }}>
              <PageGuard key={pathname}>
                <Outlet />
              </PageGuard>
            </Preferences.Provider>
          </div>
        </main>
      </div>
    </div>
  );
}
