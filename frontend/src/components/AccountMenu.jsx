import {useLanguage} from "../locale/Language";
import {NewsPanel,NewsToast,useUpdates} from "./Updates";
import { Notices } from "../business/Tools";
import Skeleton from "../components/ui/Skeleton";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, BookOpen, CircleHelp, X, LogOut, Building2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../api/client";

function Notifications({ companyId, close }) {
  const [inbox, setInbox] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!companyId) return;
    let current = true;
    api
      .get("/workspace/inbox")
      .then((data) => current && setInbox(data))
      .catch(() => current && setError(true));
    return () => {
      current = false;
    };
  }, [companyId]);
  if (!companyId)
    return (
      <Link onClick={close} to="/companies">
        Select an active company to see reminders.
      </Link>
    );
  const reminders = inbox?.reminders || [];
  const count = inbox?.approvals?.length || 0;
  return (
    <div className="space-y-4 text-sm">
      <Notices key={companyId} close={close} />
      {error ? (
        <p role="alert">Unable to load notifications. Reopen to retry.</p>
      ) : !inbox ? (
        <Skeleton variant="panel" />
      ) : !count && !reminders.length ? (
        <p>No additional compliance reminders or approvals.</p>
      ) : (
        <>
          {count > 0 && (
            <p className="font-semibold">Pending role approvals ({count})</p>
          )}
          {reminders.map((r) => (
            <div className="rounded-xl bg-brand-50 p-4" key={r.id}>
              <strong>{r.form} reminder</strong>
              <p>Period {r.period}</p>
              <time className="text-xs text-slate-600">
                {new Date(r.at).toLocaleString("en-IN")}
              </time>
            </div>
          ))}
        </>
      )}
      <Link className="btn-secondary" onClick={close} to="/support">
        Support &amp; reminders
      </Link>
    </div>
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
  const news=useUpdates(user?.id,!!workspace);
  const {t}=useLanguage();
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
        <button
          className="grid h-10 w-10 place-items-center rounded-full text-brand-800 hover:bg-white"
          style={{position:"relative",color:"white"}} aria-label={t("Notifications")}
          onClick={() => {news.show(null);news.select("Workspace");open("Notifications")}}
        >
          <Bell size={21} />{news.unread.length>0&&<span className="vwUnread">{news.unread.length}</span>}
        </button>
      )}
      <button
        className="account-initial shrink-0"
        aria-label="Account menu"
        onClick={() => open("Profile")}
      >
        {initial}
      </button>
      {workspace&&!panel&&<NewsToast news={news} open={()=>open("Notifications")}/>}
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
          <h2 className="text-lg font-semibold">{t(panel)}</h2>
          <button
            aria-label="Close panel"
            onClick={close}
            className="rounded-lg p-2 hover:bg-brand-50"
          >
            <X size={19} />
          </button>
        </div>
        <div className="space-y-6 p-6 text-sm [overflow-wrap:anywhere]">
          {panel === "Notifications" && (
            <NewsPanel news={news}><Notifications companyId={active?.id} close={close} /></NewsPanel>
          )}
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
