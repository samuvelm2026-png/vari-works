import { Gear, Jump } from "./WorkspaceUpdate";
import { usePreferences, Preferences } from "./WorkspaceTools";
import {
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  Wallet,
  BriefcaseBusiness,
  Landmark,
  Layers,
  Activity as Pulse,
} from "lucide-react";
const sectionIcons = {
  Sales: Wallet,
  "Purchases & work": ShoppingBag,
  "Business tools": BriefcaseBusiness,
  Accounting: Landmark,
  "Filing & automation": Layers,
  Monitoring: Pulse,
};
import { groups } from "../business/shared";
import { ChevronDown, Truck } from "lucide-react";
import AccountMenu from "./AccountMenu";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCompany } from "../context/CompanyContext";
import logo from "../assets/logo.png";
import Icon from "./ui/icons";

// Same items and order as before; grouped under section labels for scannability.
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
const inventoryTabs = new Set(["accounts", "bank-reconciliation", "financials"]);
const SIDEBAR_SECTIONS = NAV_SECTIONS.map(section => ({
  ...section,
  items: section.items.filter(item => !inventoryTabs.has(item.to.slice(1))),
}));

const NAV_ITEMS = NAV_SECTIONS.flatMap((s) => s.items);

function usePageTitle(companyId) {
  const { pathname, state: raw, search } = useLocation();
  const state = raw?.company && raw.company !== companyId ? null : raw;
  const [first = "", second] = pathname.split("/").filter(Boolean);
  const creating = first === "invoices" && second === "new";
  const kind = creating ? state?.kind : null;
  const sectionKey = kind && !["issue","drafts"].includes(kind) ? kind : first;
  let title = NAV_ITEMS.find(i => i.to === "/" + sectionKey)?.label || "Dashboard";
  if (first === "settings") title = "Settings";
  if (creating) {
    const document = {proformas:"proforma invoice",quotes:"quote",orders:"purchase order",challans:"delivery challan",drafts:"draft"}[kind] || "invoice";
    title = (state?.editId ? "Edit " : "New ") + document;
  } else if (first === "invoices") {
    if (second) title = "Invoice details";
    else if (new URLSearchParams(search).get("tab") === "drafts") title = "Invoice drafts";
  }
  return { title, sectionKey };
}

// The home shortcut sits in the header. The six group buttons share the full menu's routes.
function IconRail({ active, admin }) {
  const rail = useRef(null);
  const { pathname } = useLocation();
  const close = () =>
    rail.current
      ?.querySelectorAll("[popover]:popover-open")
      .forEach((el) => el.hidePopover());
  useLayoutEffect(close, [pathname]);
  function toggle(event) {
    const button = event.currentTarget;
    const panel = button.nextElementSibling;
    if (panel.matches(":popover-open")) return panel.hidePopover();
    close();
    panel.showPopover();
    const position = () => {
      const box = button.getBoundingClientRect();
      panel.style.left = box.right + 14 + "px";
      panel.style.top =
        Math.max(
          8,
          Math.min(box.top, window.innerHeight - panel.offsetHeight - 8),
        ) + "px";
    };
    position();
    window.addEventListener("resize", position);
    const list = button.closest("nav");
    list.addEventListener("scroll", position);
    button.setAttribute("aria-expanded", "true");
    panel.addEventListener(
      "beforetoggle",
      () => {
        window.removeEventListener("resize", position);
        list.removeEventListener("scroll", position);
        button.setAttribute("aria-expanded", "false");
      },
      { once: true },
    );
    if (event.detail === 0) panel.querySelector("a")?.focus();
  }
  return (
    <div className="vw-rail print:hidden" ref={rail}>
      <NavLink
        to="/"
        end
        aria-label="Dashboard"
        title="Dashboard"
        className="rail-home"
      >
        <LayoutGrid size={21} />
      </NavLink>
      <nav aria-label="Quick navigation">
        {SIDEBAR_SECTIONS.slice(1).map(({ label, items }, index) => {
          const Glyph = sectionIcons[label];
          const id = "rail-group-" + index;
          return (
            <div key={label}>
              <button
                type="button"
                title={label}
                aria-label={label}
                data-active={active === label}
                aria-expanded="false"
                aria-controls={id}
                onClick={toggle}
              >
                <Glyph size={20} />
              </button>
              <div
                popover="auto"
                id={id}
                className="rail-links"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    close();
                    e.currentTarget.previousElementSibling.focus();
                  }
                }}
              >
                <strong>{label}</strong>
                {items
                  .filter((i) => !i.adminOnly || admin)
                  .map((i) => (
                    <NavLink key={i.to} to={i.to} onClick={close}>
                      {i.label}
                    </NavLink>
                  ))}
              </div>
            </div>
          );
        })}
      </nav>
      <Gear compact />
    </div>
  );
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

  const routeGroup = NAV_SECTIONS.find((group) =>
    group.items.some((item) => item.to === "/" + sectionKey),
  )?.label;
  const [expanded, setExpanded] = useState(routeGroup);
  useEffect(() => setExpanded(routeGroup), [routeGroup, pathname]);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  // A route change must not change the drawer or move focus behind it.
  const content = useRef(null);
  useLayoutEffect(() => {
    content.current.scrollTop = 0;
    if (!document.activeElement?.closest(".workspace-sidebar")) content.current.focus({ preventScroll: true });
  }, [pathname]);
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e) => e.key === "Escape" && setNavOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen]);

  return (
    <div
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
          <button type="button" className="vw-dock-toggle"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed} aria-controls="workspace-navigation"
            onClick={() => setCollapsed(value => !value)}>
            {collapsed ? <PanelLeftOpen size={19}/> : <PanelLeftClose size={19}/>}
          </button>
        )}
      <aside
        id="workspace-navigation"
        aria-hidden={desktop ? collapsed : !navOpen}
        inert={(desktop ? collapsed : !navOpen) ? "" : undefined}
        data-closed={collapsed}
        className={`workspace-sidebar print:hidden fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col bg-brand-900 text-white transition-transform duration-200 ease-out md:static md:translate-x-0 ${
          navOpen ? "translate-x-0 shadow-pop" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg bg-[#ECE8EC] p-0.5 ring-1 ring-white/10">
              <img
                src={logo}
                alt="VariWorks logo"
                className="h-full w-full object-contain"
              />
            </span>
            <span className="text-xl font-semibold tracking-tight">
              VariWorks
            </span>
          </div>
          {!desktop && <button
            aria-label="Close navigation"
            aria-expanded="true"
            aria-controls="workspace-navigation"
            className="vw-tool"
            onClick={() => setNavOpen(false)}
          >
            <ChevronLeft size={20} />
          </button>}
        </div>

        <nav
          className="flex-1 space-y-5 overflow-y-auto px-3 py-4 [scrollbar-width:thin]"
          aria-label="Main"
        >
          {SIDEBAR_SECTIONS.map((section) => (
            <div key={section.label}>
              {section.label === "Overview" ? (
                <p className="nav-heading">Overview</p>
              ) : (
                <button
                  type="button"
                  className="nav-heading nav-toggle"
                  aria-expanded={expanded === section.label}
                  aria-controls={"nav-" + section.items[0].icon}
                  onClick={() =>
                    setExpanded(
                      expanded === section.label ? null : section.label,
                    )
                  }
                >
                  {sectionIcons[section.label] &&
                    (() => {
                      const Glyph = sectionIcons[section.label];
                      return <Glyph size={18} />;
                    })()}
                  <span className="flex-1 text-left">{section.label}</span>
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
              )}
              <div
                id={"nav-" + section.items[0].icon}
                hidden={
                  section.label !== "Overview" && expanded !== section.label
                }
                className="space-y-0.5"
              >
                {section.items
                  .filter((item) => !item.adminOnly || user?.is_admin)
                  .map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] font-medium transition-colors duration-150 ${
                          sidebarKey === item.icon ||
                          (isActive &&
                            sectionKey !== "quotes" &&
                            sectionKey !== "proformas" &&
                            sectionKey !== "drafts" &&
                            sectionKey !== "orders" &&
                            sectionKey !== "challans")
                            ? "bg-white/10 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"
                            : "text-white/85 hover:bg-white/5 hover:text-white"
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {(sidebarKey === item.icon ||
                            (isActive &&
                              ![
                                "quotes",
                                "proformas",
                                "orders",
                                "drafts",
                                "challans",
                              ].includes(sectionKey))) && (
                            <span className="absolute -left-3 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r bg-lime" />
                          )}
                          {item.symbol ? (
                            <item.symbol size={18} />
                          ) : item.icon === "einvoice" ? (
                            <Truck size={18} aria-hidden="true" />
                          ) : (
                            <Icon
                              className={`h-[18px] w-[18px] ${isActive ? "text-lime" : "text-white/70 group-hover:text-white/80"}`}
                              name={item.icon}
                            />
                          )}
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  ))}
              </div>
            </div>
          ))}
        </nav>
        <Gear />
      </aside>
      {desktop && collapsed && (
        <IconRail active={routeGroup} admin={user?.is_admin} />
      )}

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
          <h1 className="vw-page-name" title={title}>{title}</h1>
          <Jump
              expand={(name) => {
                setExpanded(name);
                if (!desktop) setNavOpen(true);
                else if (collapsed) {
                  const group = NAV_SECTIONS.findIndex(g => g.label === name) - 1;
                  document.querySelector('.vw-rail [aria-controls="rail-group-' + group + '"]')?.click();
                }
              }}
              groups={NAV_SECTIONS}
              admin={user?.is_admin}
            />
          <div className="vw-actions flex items-center gap-2">
            <AccountMenu
              workspace={workspace}
              onLogout={handleLogout}
            />
          </div>
        </header>

        <main
          data-invoice-detail={/^\/invoices\/(?!new(?:\/|$))[^/]+/.test(pathname)}
          ref={content}
          tabIndex={-1}
          className="outline-none flex-1 overflow-y-auto print:overflow-visible"
        >
          {/* Keyed by top-level section so the fade replays between sections without remounting sub-routes. */}
          <div
            key={pathname + workspace.activeCompanyId}
            className="mx-auto w-full max-w-[1560px] vw-route px-3 pb-6 pt-2 sm:px-5 lg:px-6"
          >
            <Preferences.Provider value={{ prefs, change }}>
              <Outlet />
            </Preferences.Provider>
          </div>
        </main>
      </div>
    </div>
  );
}
