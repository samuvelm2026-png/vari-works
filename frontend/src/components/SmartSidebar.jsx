import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import {
  ChevronLeft,
  GripVertical,
  Search,
  SlidersHorizontal,
  Truck,
  X,
  PanelsTopLeft,
  ArrowDown,
  ArrowUp,
} from "lucide-react";
import { Gear, Jump } from "./WorkspaceUpdate";
import Icon from "./ui/icons";
import logo from "../assets/logo.png";

const defaults = {
  Billing: ["/customers", "/quotes", "/invoices", "/collections", "/recurring"],
  Accounts: ["/expenses", "/vendors", "/orders", "/collections", "/insights"],
};
const modes = Object.keys(defaults);
function load(key, allowed) {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(key));
  } catch {}
  const result = { mode: modes.includes(saved?.mode) ? saved.mode : "Billing" };
  for (const mode of modes) {
    const paths = saved?.[mode];
    result[mode] = [
      ...new Set(
        (Array.isArray(paths) ? paths : defaults[mode]).filter(
          (path) => path !== "/" && allowed.has(path),
        ),
      ),
    ];
  }
  return result;
}
function Glyph({ item }) {
  if (item.symbol) return <item.symbol size={18} />;
  return item.icon === "einvoice" ? (
    <Truck size={18} />
  ) : (
    <Icon className="h-[18px] w-[18px]" name={item.icon} />
  );
}
function Modal({ children, label, close, className }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    el.showModal();
    if (className === "sl-search") el.querySelector("input")?.focus();
    return () => el.close();
  }, [className]);
  return createPortal(
    <dialog
      ref={ref}
      className={"vw-modal " + className}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      {children}
    </dialog>,
    document.querySelector("[data-theme]") || document.body,
  );
}

function Editor({ mode, items, sections, initial, save, close, error }) {
  const [history, record] = useState([initial]);
  const [query, filter] = useState("");
  const [preview, show] = useState(false);
  const [moving, drag] = useState(null);
  const pages = history.at(-1);
  const change = (next) => record((old) => [...old.slice(-49), next]);
  function move(from, to) {
    if (from === to || from < 0 || to < 0 || to >= pages.length) return;
    const next = pages.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    change(next);
  }
  const search = query.trim().toLowerCase();
  const visible = sections
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (i) =>
          i.to !== "/" &&
          (g.label + " " + i.label).toLowerCase().includes(search),
      ),
    }))
    .filter((g) => g.items.length);
  return (
    <Modal label={"Customize " + mode} close={close} className="sl-editor">
      <div className="sl-stage" data-mode={mode} data-preview={preview}>
        <div className="sl-preview">
          <div className="sl-live">Live preview</div>
          <div className="sl-fixed">
            <Glyph item={items.get("/")} />
            Dashboard
          </div>
          <strong className="sl-label">{mode}</strong>
          <div className="sl-order">
            {pages.map((path, i) => {
              const item = items.get(path);
              return (
                <div
                  key={path}
                  className="sl-sort"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", path);
                    drag(path);
                  }}
                  onDragEnd={() => drag(null)}
                  onDragOver={(e) => {
                    if (moving) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    move(pages.indexOf(moving), i);
                    drag(null);
                  }}
                  data-moving={moving === path}
                >
                  <Glyph item={item} />
                  <span>{item.label}</span>
                  <button
                    aria-label={"Move " + item.label + " up"}
                    disabled={!i}
                    onClick={() => move(i, i - 1)}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    aria-label={"Move " + item.label + " down"}
                    disabled={i === pages.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown size={15} />
                  </button>
                  <GripVertical size={17} />
                </div>
              );
            })}
            {!pages.length && <p>Turn on a page to add it here.</p>}
          </div>
          <div className="sl-note">
            Drag or use arrows to reorder.
            <br />
            Changes apply to {mode} only.
          </div>
        </div>
        <div className="sl-pane">
          <div className="sl-banner">
            <span>SIDEBAR / {mode.toUpperCase()}</span>
            <h2>Make {mode} yours</h2>
            <p>Choose pages and arrange them in the live preview.</p>
            <PanelsTopLeft className="sl-art" size={75} strokeWidth={1.5} />
            <button aria-label="Close editor" onClick={close}>
              <X size={18} />
            </button>
          </div>
          <div className="sl-tools">
            <b>Page visibility</b>
            <button onClick={() => show(!preview)}>
              {preview ? "Edit pages" : "Preview & reorder"}
            </button>
            <label>
              <Search size={15} />
              <input
                type="search"
                aria-label="Find a page"
                placeholder="Find a page"
                value={query}
                onChange={(e) => filter(e.target.value)}
              />
            </label>
          </div>
          <div className="sl-choices">
            {visible.map((g) => (
              <section key={g.label}>
                <h3 className="sl-label">{g.label}</h3>
                {g.items.map((item) => {
                  const on = pages.includes(item.to);
                  return (
                    <button
                      key={item.to}
                      role="switch"
                      aria-checked={on}
                      onClick={() =>
                        change(
                          on
                            ? pages.filter((p) => p !== item.to)
                            : [...pages, item.to],
                        )
                      }
                    >
                      <Glyph item={item} />
                      {item.label}
                      <i />
                    </button>
                  );
                })}
              </section>
            ))}
            {!visible.length && <p>No matching pages</p>}
          </div>
          <div className="sl-save">
            {error && <p role="alert">{error}</p>}
            <span aria-live="polite">{pages.length} selected</span>
            <button
              disabled={history.length === 1}
              onClick={() => record(history.slice(0, -1))}
            >
              Undo
            </button>
            <button onClick={close}>Cancel</button>
            <button onClick={() => save(pages)}>Save layout</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export default function SmartSidebar({
  user,
  desktop,
  compact,
  open,
  close,
  sections,
  allSections,
  active,
}) {
  const groups = sections.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.adminOnly || user.is_admin),
  }));
  const items = new Map(groups.flatMap((g) => g.items.map((i) => [i.to, i])));
  const key = "variworks.sidebar.v1:" + user.id;
  const [layouts, set] = useState(() => load(key, items));
  const [modal, show] = useState(null);
  const [error, warn] = useState("");
  const { mode } = layouts;
  const location = useLocation();
  useEffect(() => {
    show(null);
  }, [location]);
  useEffect(() => {
    function search(e) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        show("search");
      }
    }
    const jump = () => show("search");
    window.addEventListener("vw:jump", jump);
    window.addEventListener("keydown", search);
    return () => {
      window.removeEventListener("vw:jump", jump);
      window.removeEventListener("keydown", search);
    };
  }, []);
  function commit(next) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      warn("Browser storage unavailable. Enable storage to save changes.");
      return;
    }
    set(next);
    warn("");
    show(null);
  }
  const pages = layouts[mode].filter((path) => items.has(path));
  const dismiss = () => {
    show(null);
    warn("");
  };
  const link = (path) => {
    const item = items.get(path);
    return (
      <Link
        key={path}
        to={path}
        title={item.label}
        aria-label={item.label}
        aria-current={path === "/" + active ? "page" : undefined}
        onClick={close}
        className="sl-link"
      >
        <Glyph item={item} />
        {!compact && item.label}
      </Link>
    );
  };
  const customize = (
    <button
      aria-label="Customize sidebar"
      title="Customize sidebar"
      onClick={() => show("edit")}
    >
      <SlidersHorizontal size={16} />
      {!compact && "Customize"}
    </button>
  );
  const find = (
    <button
      aria-label="Search pages"
      title="Search pages (Ctrl K)"
      onClick={() => show("search")}
    >
      <Search size={17} />
    </button>
  );
  return (
    <>
      {compact ? (
        <div
          id="workspace-navigation-compact"
          className="vw-rail sl-mini print:hidden"
          data-mode={mode}
        >
          {find}
          {customize}
          <button
            title={"Switch to " + (mode === "Billing" ? "Accounts" : "Billing")}
            aria-label={
              "Switch to " + (mode === "Billing" ? "Accounts" : "Billing")
            }
            onClick={() =>
              commit({
                ...layouts,
                mode: mode === "Billing" ? "Accounts" : "Billing",
              })
            }
          >
            {mode[0]}
          </button>
          <nav aria-label="Main">
            {link("/")}
            {pages.map(link)}
          </nav>
          <Gear compact />
        </div>
      ) : (
        <aside
          id="workspace-navigation"
          aria-hidden={!desktop && !open}
          inert={!desktop && !open ? "" : undefined}
          data-closed="false"
          data-mode={mode}
          className={
            "workspace-sidebar print:hidden fixed inset-y-0 left-0 z-40 flex flex-col transition-transform md:translate-x-0 " +
            (desktop || open ? "translate-x-0" : "-translate-x-full")
          }
        >
          <div className="flex shrink-0 items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span>
                <img className="rounded-lg bg-white" src={logo} alt="" />
              </span>
              <span className="font-semibold">VariWorks</span>
            </div>
            {!desktop && (
              <button aria-label="Close navigation" onClick={close}>
                <ChevronLeft />
              </button>
            )}
          </div>
          <div className="sl-controls">
            <b>My layouts</b>
            {find}
            {customize}
          </div>
          <div className="sl-tabs">
            {modes.map((m) => (
              <button
                key={m}
                aria-pressed={m === mode}
                onClick={() => commit({ ...layouts, mode: m })}
              >
                {m}
              </button>
            ))}
          </div>
          <nav aria-label="Main" className="sl-list">
            {link("/")}
            <div className="sl-label">{mode}</div>
            {pages.map(link)}
            {!pages.length && (
              <button onClick={() => show("edit")}>Choose pages</button>
            )}
          </nav>
          <div onClick={close}>
            <Gear />
          </div>
        </aside>
      )}
      {error && !modal && (
        <div className="sl-error" role="alert">
          {error}
          <button onClick={dismiss}>Dismiss</button>
        </div>
      )}
      {modal === "edit" && (
        <Editor
          mode={mode}
          initial={pages}
          items={items}
          sections={[...groups.slice(1), groups[0]]}
          close={dismiss}
          error={error}
          save={(list) => commit({ ...layouts, [mode]: list })}
        />
      )}
      {modal === "search" && (
        <Modal label="Search all pages" className="sl-search" close={dismiss}>
          <div>
            <button aria-label="Close search" onClick={dismiss}>
              <X />
            </button>
            <Jump
              groups={allSections}
              admin={user.is_admin}
              onChoose={() => {
                dismiss();
                close();
              }}
            />
          </div>
        </Modal>
      )}
    </>
  );
}
