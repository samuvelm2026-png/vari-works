import { useEffect, useRef, useState } from "react";
import { ArrowRightLeft, Plus, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { changeAccount, forgetAccount, otherAccounts } from "../api/sessions";

export default function AccountSwitcher({ company }) {
  const { user, activate } = useAuth();
  const [accounts, update] = useState(otherAccounts);
  const [adding, show] = useState(false);
  const [error, report] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function switchTo(credentials) {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    report("");
    try {
      const next = await changeAccount(user, company, credentials, request.signal);
      activate(next);
    } catch (err) {
      if (!request.signal.aborted) {
        update(otherAccounts());
        report(err.message);
      }
    } finally {
      pending.current = null;
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <h3 className="flex items-center gap-2 font-semibold"><ArrowRightLeft size={17}/> Switch account</h3>
      {accounts.map(account => (
        <div key={account.id} className="flex items-center gap-1">
          <button disabled={busy} onClick={() => switchTo({id: account.id})}
            className="min-w-0 flex-1 rounded-lg bg-brand-50 p-3 text-left font-medium text-brand-800 hover:bg-brand-100">
            {account.email}
            {account.company && <small className="block font-normal">{account.company}</small>}
          </button>
          <button disabled={busy} aria-label={'Remove ' + account.email} title="Remove from this tab"
            className="rounded-lg p-2 hover:bg-slate-100"
            onClick={() => {forgetAccount(account.id); update(otherAccounts());}}>
            <X size={16}/>
          </button>
        </div>
      ))}
      {adding ? (
        <form className="space-y-3" onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          switchTo({email: data.get('email'), password: data.get('password')});
        }}>
          <label className="block">Email address<input type="email" name="email" required autoFocus autoComplete="username" className="input mt-1"/></label>
          <label className="block">Password<input type="password" name="password" required autoComplete="current-password" className="input mt-1"/></label>
          <div className="flex items-center gap-4">
            <button type="submit" className="btn-primary" disabled={busy}>Sign in &amp; switch</button>
            <button type="button" disabled={busy} onClick={() => {show(false); report("");}}>Cancel</button>
          </div>
        </form>
      ) : (
        <button className="flex items-center gap-1 font-semibold text-brand-700" disabled={busy} onClick={() => {show(true); report("");}}>
          <Plus size={16}/> Add account
        </button>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <p className="text-xs text-slate-600">Switch accounts in this tab until you sign out or the session expires. Use only on a private device.</p>
    </section>
  );
}
