import {
  Activity,
  Settings,
  usePreferences,
  Preferences,
} from "./WorkspaceTools";
import {
  LayoutGrid,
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
  Link,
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

const NAV_ITEMS = NAV_SECTIONS.flatMap((s) => s.items);

function useBreadcrumbs() {
  const { pathname } = useLocation();
  let [first, second] = pathname.split("/").filter(Boolean);
  const state = useLocation().state;
  if (
    first === "invoices" &&
    second === "new" &&
    state?.kind &&
    state.kind !== "issue"
  )
    first = state.kind;
  const section = NAV_ITEMS.find((i) => i.to === `/${first || ""}`);
  const crumbs = [{ label: "VariWorks", to: "/" }];
  if (section)
    crumbs.push({ label: section.label, to: second ? section.to : null });
  if (second)
    crumbs.push({
      label: second === "new" ? (state?.editId ? "Edit" : "New") : "Details",
      to: null,
    });
  return { crumbs, sectionKey: first || "" };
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
        {NAV_SECTIONS.slice(1).map(({ label, items }, index) => {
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
  const { crumbs, sectionKey } = useBreadcrumbs();
  // Manual toggles last for the current page only. Never inherit a previous login's sidebar.
  const [collapsed, setCollapsed] = useState(() => pathname !== "/");
  useLayoutEffect(() => {
    setCollapsed(pathname !== "/");
  }, [pathname]);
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

  // Close the mobile drawer on navigation and on Escape.
  const content = useRef(null);
  useLayoutEffect(() => {
    content.current.scrollTop = 0;
    content.current.focus({ preventScroll: true });
    setNavOpen(false);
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
          <button
            aria-label="Close navigation"
            aria-expanded="true"
            aria-controls="workspace-navigation"
            className="vw-tool"
            onClick={() => (desktop ? setCollapsed(true) : setNavOpen(false))}
          >
            <ChevronLeft size={20} />
          </button>
        </div>

        <nav
          className="flex-1 space-y-5 overflow-y-auto px-3 py-4 [scrollbar-width:thin]"
          aria-label="Main"
        >
          {NAV_SECTIONS.map((section) => (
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
                          sectionKey === item.icon ||
                          (isActive &&
                            sectionKey !== "quotes" &&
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
                          {(sectionKey === item.icon ||
                            (isActive &&
                              ![
                                "quotes",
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
      </aside>
      {(!desktop || collapsed) && (
        <IconRail active={routeGroup} admin={user?.is_admin} />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="workspace-topbar print:hidden flex h-16 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          {(!desktop || collapsed) && (
            <button
              aria-label="Open navigation"
              aria-expanded="false"
              aria-controls="workspace-navigation"
              className="vw-tool"
              onClick={() => (desktop ? setCollapsed(false) : setNavOpen(true))}
            >
              <ChevronRight size={20} />
            </button>
          )}
          {pathname === "/" ? (
            <Activity id={workspace.activeCompanyId} />
          ) : (
            <>
              <nav
                aria-label="Breadcrumb"
                className="hidden min-w-0 items-center gap-1.5 text-sm sm:flex"
              >
                {crumbs.map((c, i) => {
                  const last = i === crumbs.length - 1;
                  return (
                    <span
                      key={`${c.label}-${i}`}
                      className="flex items-center gap-1.5"
                    >
                      {i > 0 && (
                        <Icon
                          name="chevronRight"
                          className="h-3.5 w-3.5 text-slate-300"
                        />
                      )}
                      {c.to && !last ? (
                        <Link
                          to={c.to}
                          className="text-slate-500 hover:text-slate-900"
                        >
                          {c.label}
                        </Link>
                      ) : (
                        <span
                          className={
                            last
                              ? "font-semibold text-slate-900"
                              : "text-slate-500"
                          }
                        >
                          {c.label}
                        </span>
                      )}
                    </span>
                  );
                })}
              </nav>
              <span className="truncate text-sm font-semibold text-slate-900 sm:hidden">
                {crumbs[crumbs.length - 1].label}
              </span>
            </>
          )}
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <select
              aria-label="Jump to page"
              className="vw-jump hidden md:block"
              value=""
              onChange={(e) => navigate(e.target.value)}
            >
              <option value="" disabled>
                Jump to page…
              </option>
              {NAV_SECTIONS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.items
                    .filter((i) => !i.adminOnly || user?.is_admin)
                    .map((i) => (
                      <option key={i.to} value={i.to}>
                        {i.label}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <AccountMenu
              settings={<Settings prefs={prefs} change={change} />}
              workspace={workspace}
              onLogout={handleLogout}
            />
          </div>
        </header>

        <main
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
