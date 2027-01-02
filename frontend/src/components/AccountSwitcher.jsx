import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRightLeft, Check, ChevronRight, Building2, Plus } from "lucide-react";
import { companiesApi } from "../api/companies";
import { setActiveCompanyId } from "../api/client";

// Switch only among memberships granted by the API. Keep the signed-in identity.
export default function AccountSwitcher({ workspace, close }) {
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (workspace) return;
    let alive = true;
    companiesApi.list().then(data => { if (alive) setList(data); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [workspace]);
  const companies = (workspace?.companies ?? list)?.filter(c => c.is_active);
  const restored = companies?.some(c => c.local_source === "Imported from 5174");
  const visible = companies?.filter(c => !restored || c.local_source !== "Sample data");
  function choose(id) {
    if (workspace) workspace.selectCompany(id);
    else setActiveCompanyId(id);
    close();
    navigate("/", { replace: true });
  }
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 font-semibold"><ArrowRightLeft size={17}/> Switch account</h3>
      {error ? <p role="alert">Could not load companies. Reopen your profile to retry.</p>
        : !companies ? <p>Loading companies…</p>
        : !companies.length ? <p>No active company</p>
        : visible.map(c => {
          const selected = c.id === workspace?.activeCompany?.id;
          return (
            <button key={c.id} type="button" aria-pressed={selected}
              className={'flex w-full items-center gap-3 rounded-xl border p-3 text-left ' +
                (selected ? 'border-brand-300 bg-brand-50 text-brand-800' : 'hover:bg-brand-50')}
              onClick={() => choose(c.id)}>
              <Building2 className="shrink-0" size={18}/>
              <span className="min-w-0 flex-1">
                <strong className="block">{c.legal_name}</strong>
                <small className="block mt-1">{c.gstin}</small>
                {c.local_source && <small className="block mt-1">{c.local_source}</small>}
              </span>
              {selected ? <span className="flex items-center gap-1 text-xs"><Check size={14}/> Active</span> : <ChevronRight size={17}/>}
            </button>
          );
        })}
      <button type="button" onClick={() => {
        close();
        navigate("/companies", {state: {createCompany: true}});
      }} className="flex w-full items-center justify-center gap-2 rounded-xl border border-brand-300 bg-brand-50 px-4 py-3 font-semibold text-brand-800 hover:bg-brand-100">
        <Plus size={17} /> Add Account
      </button>
      <p className="text-xs text-slate-600">Create another company under this login.</p>
    </section>
  );
}
