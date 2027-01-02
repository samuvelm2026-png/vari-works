import { useState, useContext, useRef, useEffect } from "react";
import {
  Search,
  Settings,
  User,
  Shield,
  SlidersHorizontal,
  CreditCard,
  ArrowLeft,
} from "lucide-react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { Preferences } from "./WorkspaceTools";
import { useCompany } from "../context/CompanyContext";
import { useAuth } from "../context/AuthContext";
import { useBook } from "../business/shared";
import { api } from "../api/client";

export function Jump({ groups, admin, onChoose }) {
  const [q, set] = useState(""),
    [open, toggle] = useState(false),
    [idx, focus] = useState(0);
  const input = useRef(),
    nav = useNavigate();
  const key = q.trim().toLowerCase();
  const list = groups.flatMap((g) =>
    g.items
      .filter((i) => !i.adminOnly || admin)
      .map((i) => ({ ...i, group: g.label })),
  );
  list.push(
    ...[
      ["New invoice", "/invoices/new"],
      ["Drafts", "/invoices?tab=drafts"],
      ["Settings", "/settings"],
      ["Purchase invoices", "/invoices?direction=purchase"],
      ["Preferences", "/settings?tab=2"],
      ["Sign-in & security", "/settings?tab=1"],
      ["Plan & usage", "/settings?tab=3"],
    ].map(([label, to]) => ({ label, to, group: "Shortcuts" })),
  );
  const rank = ({ label, group }) => {
    const s = label.toLowerCase();
    return s === key
      ? 0
      : s.startsWith(key)
        ? 1
        : group.toLowerCase().startsWith(key)
          ? 2
          : s.split(" ").some((w) => w.startsWith(key))
            ? 3
            : s.includes(key)
              ? 4
              : 5;
  };
  const matches = list
    .filter((i) => rank(i) < 5)
    .sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label));
  function go(i) {
    if (i) {
      set("");
      focus(0);
      toggle(false);
      input.current.blur();
      onChoose();
      nav(i.to);
    }
  }
  useEffect(() => {
    if (open)
      document
        .getElementById("jump-" + idx)
        ?.scrollIntoView({ block: "nearest" });
  }, [open, idx, q]);
  return (
    <div className="jumpBox">
      <Search size={17} />
      <input
        ref={input}
        role="combobox"
        aria-label="Search pages"
        aria-controls="pages"
        aria-expanded={open}
        aria-activedescendant={open && matches[idx] ? "jump-" + idx : undefined}
        placeholder="Search or jump to a page…"
        value={q}
        onFocus={() => toggle(true)}
        onClick={() => toggle(true)}
        autoFocus
        onChange={(e) => {
          set(e.target.value);
          focus(0);
          toggle(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") input.current.blur();
          if (e.key === "Enter" && open) {
            e.preventDefault();
            go(matches[idx]);
          }
          if (["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            toggle(true);
            focus(
              (idx + (e.key === "ArrowDown" ? 1 : -1) + matches.length) %
                (matches.length || 1),
            );
          }
        }}
      />
      <kbd>Ctrl K</kbd>
      {open && (
        <div id="pages" role="listbox">
          {matches.map((i, j) => (
            <button
              key={i.to}
              id={"jump-" + j}
              role="option"
              tabIndex={-1}
              aria-selected={idx === j}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => go(i)}
            >
              {i.label}
              <small>{i.group}</small>
            </button>
          ))}
          {!matches.length && <p className="p-4">No matching pages</p>}
        </div>
      )}
    </div>
  );
}
export function Gear({ compact = false }) {
  return (
    <Link
      aria-label="Settings"
      title="Settings"
      to="/settings"
      className="vw-nav-settings"
      aria-current={useLocation().pathname === "/settings" ? "page" : undefined}
    >
      <Settings size={18} />
      {!compact && "Settings"}
    </Link>
  );
}
export function SettingsPage() {
  const { user, refreshUser } = useAuth(),
    { companies, activeCompany: c } = useCompany(),
    { prefs, change } = useContext(Preferences),
    b = useBook();
  const [params, set] = useSearchParams(),
    [msg, note] = useState(""),
    [busy, lock] = useState(false);
  const labels = [
      "General",
      "Sign-in & security",
      "Preferences",
      "Plan & usage",
    ],
    tab = [1, 2, 3].includes(+params.get("tab")) ? +params.get("tab") : 0;
  const row = (name, value) => (
    <div key={name} className="settingRow">
      <b>{name}</b>
      <div>{value || "Not set"}</div>
    </div>
  );
  const editable = !user.is_admin && !user.is_support;
  async function save(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (editable) {
      const phone = data.phone_number.trim().replace(/[ ()-]/g, "");
      const number = phone.startsWith("+") ? phone : "+91" + phone;
      if (
        number !== "+91" &&
        !(number.startsWith("+91") ? /^\+91\d{10}$/ : /^\+\d{7,15}$/).test(
          number,
        )
      ) {
        note("Enter 10 digits after +91 or include another country code.");
        return;
      }
      data.phone_number = number;
    }
    lock(true);
    note("");
    try {
      if (editable) {
        await api.patch(
          "/auth/profile",
          {
            full_name: data.full_name.trim(),
            location: data.city.trim(),
            phone_number:
              data.phone_number.trim() === "+91"
                ? ""
                : data.phone_number.replace(/\s/g, ""),
          },
          { useCompany: false },
        );
        await refreshUser();
      }
      change({ job: data.job });
      delete form.dataset.modified;
      note("Profile saved");
    } catch (e) {
      note(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="settingsPage">
      <aside>
        <Link to="/">
          <ArrowLeft size={16} /> Back
        </Link>
        {labels.map((s, j) => {
          const Icon = [User, Shield, SlidersHorizontal, CreditCard][j];
          return (
            <button
              key={s}
              aria-pressed={tab === j}
              onClick={() => set({ tab: j })}
            >
              <Icon size={16} />
              {s}
            </button>
          );
        })}
      </aside>
      <section>
        <h2 className="my-3 text-lg font-semibold">{labels[tab]}</h2>
        <div className="vw-panel">
          {tab === 0 && (
            <form key={c?.id} onSubmit={save}>
              <h2>Your profile</h2>
              {row(
                "Name",
                <input
                  name="full_name"
                  className="input"
                  defaultValue={user.full_name}
                  maxLength={100}
                  required
                  disabled={!editable}
                />,
              )}
              {row("Email", user.email)}
              {row(
                "Phone",
                <input
                  name="phone_number"
                  className="input"
                  aria-label="Phone"
                  defaultValue={
                    user.phone_number?.startsWith("+") &&
                    !user.phone_number.startsWith("+91")
                      ? user.phone_number
                      : "+91 " +
                        (user.phone_number || "").replace(
                          /^([+]91|91(?=\d{10}$))\s*/,
                          "",
                        )
                  }
                  type="tel"
                  maxLength={20}
                  disabled={!editable}
                />,
              )}
              {row(
                "Job title · this browser",
                <input
                  name="job"
                  className="input"
                  defaultValue={prefs.job}
                  maxLength={70}
                />,
              )}
              {row(
                "Organization",
                <Link to="/companies">
                  {c?.legal_name || "Choose company"} →
                </Link>,
              )}
              {row(
                "Location",
                <input
                  className="input"
                  name="city"
                  aria-label="Location"
                  maxLength={100}
                  disabled={!editable}
                  defaultValue={user.location ?? c?.city ?? ""}
                />,
              )}
              {row(
                "Company logo",
                <div className="flex items-center gap-3">
                  {b.brand?.logo && (
                    <img className="h-10" src={b.brand.logo} alt="Company" />
                  )}
                  <Link to={c ? "/branding" : "/companies"}>
                    {b.write ? "Change logo" : "View company settings"} →
                  </Link>
                </div>,
              )}
              <button disabled={busy} className="btn-primary">
                Save changes
              </button>{" "}
              <span role="status">{msg}</span>
            </form>
          )}
          {tab === 1 && (
            <>
              {row("Sign-in email", user.email)}
              {row(
                "Verification",
                user.is_email_verified ? (
                  "Verified"
                ) : (
                  <Link to="/resend-verification">
                    Send verification email →
                  </Link>
                ),
              )}
              {row(
                "Password",
                <Link to="/forgot-password">Reset by email →</Link>,
              )}
            </>
          )}
          {tab === 2 && (
            <>
              {[
                ["spacing", "Table spacing", ["compact", "relaxed"]],
                ["months", "Spending chart (months)", [3, 6, 12]],
                ["count", "Recent invoices", [3, 5, 10]],
              ].map(([k, l, opts]) =>
                row(
                  l,
                  <select
                    className="input"
                    value={prefs[k]}
                    onChange={(e) =>
                      change({
                        [k]: k === "spacing" ? e.target.value : +e.target.value,
                      })
                    }
                  >
                    {opts.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>,
                ),
              )}
              {row(
                "GST deadlines",
                <input
                  type="checkbox"
                  checked={prefs.deadlines}
                  onChange={(e) => change({ deadlines: e.target.checked })}
                />,
              )}
              {row(
                "Appearance",
                <div className="themes">
                  {["light", "dark"].map((t) => (
                    <button
                      key={t}
                      aria-pressed={(prefs.theme || "light") === t}
                      onClick={() => change({ theme: t })}
                    >
                      {t === "dark" ? "Dark mode" : "Light mode"}
                    </button>
                  ))}
                </div>,
              )}
              <div className="vw-links mt-4">
                {[
                  "companies",
                  "branding",
                  "customers",
                  "items",
                  "recurring",
                  "quotes",
                  "expenses",
                  "invoices",
                ].map((k) => (
                  <Link key={k} to={"/" + k}>
                    {k === "branding" ? "Invoice design" : k}
                  </Link>
                ))}
              </div>
            </>
          )}
          {tab === 3 && (
            <>
              {row("Plan", c?.plan || "Contact your workspace administrator")}
              {row("Companies", String(companies.length))}
              {row("Active company", c?.legal_name)}
              {b.ready && (
                <>
                  {row("Customers", String(b.list("customers").length))}
                  {row("Invoices on file", String(b.invoices.length))}
                </>
              )}
              {b.error}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
