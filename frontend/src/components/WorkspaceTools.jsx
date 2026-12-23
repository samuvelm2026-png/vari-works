import { Link } from "react-router-dom";
import { createContext, useState, useRef, useEffect } from "react";
import {
  History,
  Settings as Gear,
  Search,
  ChevronRight,
  Building2,
  Users,
  Package,
  Palette,
  Repeat,
  FileText,
  ClipboardList,
  Receipt,
  X,
} from "lucide-react";
import RecentActivity from "./RecentActivity";

export const Preferences = createContext(null);
const defaults = {
  spacing: "compact",
  months: 6,
  count: 5,
  deadlines: true,
};
export function usePreferences(id) {
  const key = "vw.dashboard.1." + id;
  const [prefs, set] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key)) || {};
      delete saved.collapsed;
      return { ...defaults, ...saved };
    } catch {
      return defaults;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(prefs));
    } catch {}
  }, [prefs, key]);
  return [prefs, (change) => set((old) => ({ ...old, ...change }))];
}

function Panel({ title, children, icon, side }) {
  const pop = useRef();
  return (
    <>
      <button
        type="button"
        className="vw-tool"
        aria-label={title}
        title={title}
        aria-controls={side}
        onClick={(e) => {
          const el = pop.current;
          if (el.matches(":popover-open")) el.hidePopover();
          else el.showPopover();
          e.preventDefault();
        }}
      >
        {icon}
        {side === "activity" && <span>Recent activity</span>}
      </button>
      <div
        ref={pop}
        id={side}
        popover="auto"
        role="region"
        aria-label={title}
        className="vw-flyout"
      >
        <button
          aria-label={"Close " + title}
          className="vw-x"
          onClick={() => pop.current.hidePopover()}
        >
          <X size={18} />
        </button>
        {children}
      </div>
    </>
  );
}

export function Activity({ id }) {
  const [seq, inc] = useState(0);
  useEffect(() => {
    const el = document.getElementById("activity");
    const update = (e) => {
      if (e.newState === "open") inc((v) => v + 1);
    };
    el.addEventListener("toggle", update);
    return () => el.removeEventListener("toggle", update);
  }, []);
  return (
    <Panel side="activity" title="Recent activity" icon={<History size={20} />}>
      {id ? (
        seq > 0 && <RecentActivity key={id + seq} companyId={id} />
      ) : (
        <p>Select a company to see recent activity.</p>
      )}
    </Panel>
  );
}
const shortcuts = [
  ["Companies", "companies", Building2],
  ["Invoice design", "branding", Palette],
  ["Customers", "customers", Users],
  ["Items & services", "items", Package],
  ["Quotes", "quotes", ClipboardList],
  ["Invoices", "invoices", FileText],
  ["Recurring invoices", "recurring", Repeat],
  ["Expenses", "expenses", Receipt],
];
export function Settings({ prefs, change }) {
  const panel = useRef(null),
    search = useRef(null);
  const [query, setQuery] = useState("");
  const options = [
    [
      "Table spacing",
      "spacing",
      [
        ["compact", "Compact"],
        ["relaxed", "Comfortable"],
      ],
    ],
    [
      "Chart period",
      "months",
      [3, 6, 12].map((n) => [n, "Last " + n + " months"]),
    ],
    ["Recent invoices", "count", [3, 5, 10].map((n) => [n, n + " rows"])],
    ["Show GST deadlines", "deadlines"],
  ];
  const matches = ([label]) =>
    label.toLowerCase().includes(query.trim().toLowerCase());
  const settings = options.filter(matches),
    links = shortcuts.filter(matches);
  const close = () => panel.current.close();
  return (
    <>
      <button
        type="button"
        aria-label="Settings"
        title="Settings"
        className="vw-tool"
        aria-haspopup="dialog"
        onClick={() => {
          panel.current.showModal();
          search.current.focus();
        }}
      >
        <Gear size={21} />
      </button>
      <dialog
        ref={panel}
        id="preferences"
        aria-labelledby="prefs-title"
        onClose={() => setQuery("")}
        onClick={(e) => {
          if (
            e.target === panel.current &&
            e.clientX < panel.current.getBoundingClientRect().left
          )
            close();
        }}
      >
        <div className="prefs-head">
          <h2 id="prefs-title">Settings</h2>
          <button aria-label="Close settings" className="vw-x" onClick={close}>
            <X size={19} />
          </button>
          <div className="prefs-search">
            <Search size={17} />
            <input
              type="search"
              ref={search}
              value={query}
              aria-label="Search settings"
              placeholder="Search settings"
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
        {settings.length > 0 && (
          <section>
            <h3>Display preferences</h3>
            {settings.map(([label, key, choices]) => (
              <label key={key}>
                {label}
                {choices ? (
                  <select
                    value={prefs[key]}
                    onChange={(e) =>
                      change({
                        [key]:
                          key === "spacing"
                            ? e.target.value
                            : Number(e.target.value),
                      })
                    }
                  >
                    {choices.map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="checkbox"
                    checked={prefs[key]}
                    onChange={(e) => change({ [key]: e.target.checked })}
                  />
                )}
              </label>
            ))}
            <button className="prefs-reset" onClick={() => change(defaults)}>
              Restore defaults
            </button>
          </section>
        )}
        {links.length > 0 && (
          <section>
            <h3>Workspace shortcuts</h3>
            {links.map(([label, path, Icon]) => (
              <Link to={"/" + path} key={path} onClick={close}>
                <Icon size={17} />
                {label}
                <ChevronRight size={15} />
              </Link>
            ))}
          </section>
        )}
        {!settings.length && !links.length && (
          <p role="status" className="p-5">
            No settings found. Try another search.
          </p>
        )}
      </dialog>
    </>
  );
}
