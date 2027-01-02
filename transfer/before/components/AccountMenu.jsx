import { createPortal } from "react-dom";
import { useBook } from "../business/shared";
import { noticeItems } from "../business/Tools";

import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, BookOpen, CircleHelp, X, LogOut, Building2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../api/client";

function Alerts({ companyId, close, open, panel }) {
  const [revision, bump] = useState(0);
  useEffect(() => {
    const updated = () => bump((n) => n + 1);
    window.addEventListener("vw:book-change", updated);
    return () => window.removeEventListener("vw:book-change", updated);
  }, []);
  const b = useBook(revision + ":" + String(panel === "Notifications"));
  const [inbox, setInbox] = useState(null);
  const [onlyUnread, filterUnread] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, report] = useState("");
  useEffect(() => {
    if (!companyId) return;
    let active = true;
    function load() {
      api
        .get("/workspace/inbox")
        .then((v) => {
          if (active)
            setInbox((old) => ({
              ...v,
              read_keys: [
                ...new Set([...(old?.read_keys || []), ...(v.read_keys || [])]),
              ],
            }));
        })
        .catch(() => {
          if (active) setInbox((old) => ({ ...old, error: true }));
        });
    }
    load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, [companyId, panel]);
  const messages = [
    ...noticeItems(b),
    ...(inbox?.reminders || []).map((r) => ({
      key: "r" + r.id + r.at,
      text: r.form + " · " + r.period,
      day: String(r.at || "").slice(0, 10),
      path: "/support",
    })),
    ...(inbox?.approvals || []).map((a) => ({
      key: "a" + a.id,
      text: "Role approval requested · " + a.email,
      day: "Pending",
      path: "/support",
    })),
  ].sort((a, b) => a.day.localeCompare(b.day));
  const read = new Set(inbox?.read_keys || []);
  const unseen = messages.filter((m) => !read.has(m.key));
  async function mark(ids) {
    if (saving) return;
    setSaving(true);
    report("");
    try {
      for (let i = 0; i < ids.length; i += 500) {
        const { read: confirmed } = await api.post(
          "/workspace/notifications/read",
          { keys: ids.slice(i, i + 500) },
        );
        setInbox((old) => ({
          ...old,
          read_keys: [...new Set([...(old?.read_keys || []), ...confirmed])],
        }));
      }
    } catch {
      report("Could not save read status. Please try again.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <button
        className="alertBell"
        aria-label="Notifications"
        onClick={() => open("Notifications")}
      >
        <Bell size={21} />
        {inbox && unseen.length > 0 && <sup>{unseen.length}</sup>}
      </button>
      {panel === "Notifications" &&
        createPortal(
          <div className="alerts">
            <div>
              <b>{unseen.length} unread</b>
              <button
                disabled={saving || !unseen.length || !inbox || !b.ready}
                onClick={() => mark(unseen.map((m) => m.key))}
              >
                Mark all as read
              </button>
            </div>
            {failure && <p role="alert">{failure}</p>}
            {!companyId
              ? "Select a company"
              : b.error || inbox?.error
                ? "Some notifications could not load"
                : !b.ready || !inbox
                  ? "Loading…"
                  : !messages.length
                    ? "No notifications"
                    : null}
            {messages.length > 0 && (
              <button
                className="filterRead"
                aria-pressed={onlyUnread}
                onClick={() => filterUnread((v) => !v)}
              >
                {onlyUnread ? "Show all" : "Unread only"}
              </button>
            )}
            {(onlyUnread ? unseen : messages).map((m) => (
              <div key={m.key}>
                <Link
                  to={m.path}
                  onClick={() => {
                    if (!read.has(m.key)) mark([m.key]);
                    close();
                  }}
                >
                  <small>{m.day}</small>
                  {m.text}
                </Link>
                {read.has(m.key) ? (
                  <span>✓ Read</span>
                ) : (
                  <button disabled={saving} onClick={() => mark([m.key])}>
                    Mark as read
                  </button>
                )}
              </div>
            ))}
            <Link to="/support" onClick={close}>
              Support & reminders →
            </Link>
          </div>,
          document.getElementById("alertSlot"),
        )}
    </>
  );
}
const guides = [
  [
    "Choose a company",
    "Open your profile and select an active company. Use Manage companies to add a business or change its details.",
  ],
  [
    "Create an invoice",
    "Open Invoices and select New invoice. Enter the customer, state and line items. Check the GST breakdown and total before saving.",
  ],
  [
    "Save an A4 copy",
    "Open the saved invoice and choose Download PDF. Use Print for a paper copy.",
  ],
  [
    "Review recent changes",
    "Open Dashboard, then Recent activity. Select View audit log to review more entries.",
  ],
];
const answers = [
  [
    "Where can I see my GSTIN?",
    "Open your profile. The GSTIN appears under the selected company.",
  ],
  [
    "Why is a company missing?",
    "Only active companies appear in the selector. Check the Companies page and your account permissions.",
  ],
  [
    "Where are my reminders?",
    "Select the bell beside your profile. Open Support & reminders for details.",
  ],
  [
    "Where did my PDF go?",
    "Check your browser’s downloads list. The filename includes the invoice number.",
  ],
];
export default function AccountMenu({ workspace, onLogout }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const dialog = useRef(null);
  const [panel, setPanel] = useState("");
  const open = (name) => {
    setPanel(name);
    dialog.current.showModal();
  };
  const close = () => dialog.current.close();
  const initial = (user?.full_name?.trim() ||
    user?.email ||
    "V")[0].toUpperCase();
  const active = workspace?.activeCompany;
  const companies = workspace?.companies.filter((c) => c.is_active) || [];
  return (
    <>
      {workspace && (
        <Alerts
          key={active?.id}
          companyId={active?.id}
          open={open}
          close={close}
          panel={panel}
        />
      )}
      <button
        className="account-initial shrink-0"
        aria-label="Account menu"
        onClick={() => open("Profile")}
      >
        {initial}
      </button>
      <dialog
        ref={dialog}
        aria-label={panel}
        onClose={() => setPanel("")}
        className="m-0 ml-auto h-[100dvh] max-h-none w-[26rem] max-w-full bg-white text-slate-800 shadow-2xl backdrop:bg-slate-950/30"
        onClick={(e) => {
          if (
            e.clientX < e.currentTarget.getBoundingClientRect().left &&
            e.target === e.currentTarget
          )
            close();
        }}
      >
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="text-lg font-semibold">{panel}</h2>
          <button
            aria-label="Close panel"
            onClick={close}
            className="rounded-lg p-2 hover:bg-brand-50"
          >
            <X size={19} />
          </button>
        </div>
        <div className="space-y-6 p-6 text-sm [overflow-wrap:anywhere]">
          <div id="alertSlot" hidden={panel !== "Notifications"} />
          {panel === "Profile" && (
            <>
              <div className="flex items-center gap-3">
                <span className="account-initial shrink-0">{initial}</span>
                <div>
                  <strong className="text-base">{user?.full_name}</strong>
                  <p>{user?.email}</p>
                </div>
              </div>
              <p className="text-slate-600">
                User ID
                <br />
                <span className="text-xs text-slate-900">{user?.id}</span>
              </p>
              {workspace && (
                <>
                  <section className="space-y-3 rounded-xl bg-brand-50 p-4">
                    <label
                      htmlFor="company-choice"
                      className="flex items-center gap-2 font-semibold"
                    >
                      <Building2 size={18} /> Active company
                    </label>
                    {companies.length ? (
                      <select
                        id="company-choice"
                        className="input"
                        value={active?.id || ""}
                        onChange={(e) => {
                          workspace.selectCompany(e.target.value);
                          navigate("/");
                          close();
                        }}
                      >
                        {companies.map((c) => (
                          <option value={c.id} key={c.id}>
                            {c.legal_name} ({c.gstin})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p>No active company</p>
                    )}
                    {active && (
                      <p>
                        <strong>{active.legal_name}</strong>
                        <br />
                        GSTIN {active.gstin || "Unavailable"}
                      </p>
                    )}
                    <Link
                      className="inline-block font-semibold text-brand-700"
                      to="/companies"
                      onClick={close}
                    >
                      Manage companies
                    </Link>
                  </section>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      [BookOpen, "Help Documents"],
                      [CircleHelp, "FAQs"],
                    ].map(([Symbol, name]) => (
                      <button
                        key={name}
                        className="flex flex-col items-center gap-3 rounded-xl border px-2 py-5 font-medium text-brand-800 hover:bg-brand-50"
                        onClick={() => setPanel(name)}
                      >
                        <Symbol size={25} />
                        {name}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <button
                className="flex items-center gap-2 text-red-700"
                onClick={onLogout}
              >
                <LogOut size={17} />
                Sign out
              </button>
            </>
          )}
          {["Help Documents", "FAQs"].includes(panel) && (
            <>
              <button
                className="font-semibold text-brand-700"
                onClick={() => setPanel("Profile")}
              >
                ← Back to profile
              </button>
              {panel === "FAQs"
                ? answers.map(([q, a]) => (
                    <details key={q}>
                      <summary className="cursor-pointer font-semibold">
                        {q}
                      </summary>
                      <p className="mt-2 leading-relaxed">{a}</p>
                    </details>
                  ))
                : guides.map(([title, body]) => (
                    <section key={title}>
                      <strong>{title}</strong>
                      <p className="mt-1 leading-relaxed">{body}</p>
                    </section>
                  ))}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
