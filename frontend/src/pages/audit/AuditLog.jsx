import { useState, useEffect } from "react";
import { useCompany } from "../../context/CompanyContext";
import { api } from "../../api/client";
import { Grid, Alert, errorText } from "../../business/shared";
import Exports from "../../business/Exports";
export default function AuditLog() {
  const { activeCompanyId } = useCompany();
  return activeCompanyId ? (
    <History key={activeCompanyId} />
  ) : (
    <p>Choose a company</p>
  );
}
function History() {
  const [page, set] = useState(0),
    [data, load] = useState(null),
    [err, error] = useState(""),
    [query, apply] = useState("");
  useEffect(() => {
    let live = true;
    load(null);
    error("");
    api
      .get("/audit/logs?limit=101&offset=" + page * 100 + "&" + query)
      .then((x) => {
        if (live) load(x);
      })
      .catch((e) => live && error(errorText(e)));
    return () => {
      live = false;
    };
  }, [page, query]);
  const columns = ["Time (UTC)", "User ID", "Action", "Entity", "Entity ID"];
  const rows = (data || [])
    .slice(0, 100)
    .map((x) => [
      new Date(x.created_at).toISOString(),
      x.user_id || "System",
      x.action,
      x.entity_type,
      x.entity_id || "",
    ]);
  return (
    <section className="vw-panel">
      <h1>Audit log</h1>
      <p>
        Filter company events in UTC. Downloads include the displayed page only.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.target);
          if (
            f.get("from_day") &&
            f.get("to_day") &&
            f.get("from_day") > f.get("to_day")
          ) {
            error("Choose a valid date range");
            return;
          }
          error("");
          set(0);
          apply(new URLSearchParams([...f].filter((x) => x[1])).toString());
        }}
      >
        <div className="vw-form">
          <label>
            From
            <input className="input" type="date" name="from_day" />
          </label>
          <label>
            Through
            <input className="input" type="date" name="to_day" />
          </label>
          <label>
            User ID or prefix
            <input className="input" name="actor" />
          </label>
          <label>
            Action or entity
            <input className="input" name="term" />
          </label>
        </div>
        <button className="btn-primary">Apply filters</button>{" "}
        <button
          type="reset"
          className="btn-secondary"
          onClick={() => {
            error("");
            apply("");
            set(0);
          }}
        >
          Reset
        </button>
      </form>
      <Alert text={err} />
      <div className="vw-bar">
        <Exports
          title={"Audit page " + (page + 1)}
          columns={columns}
          rows={rows}
        />
        <div className="vw-links">
          <button disabled={!page || !data} onClick={() => set(page - 1)}>
            Previous
          </button>
          Page {page + 1}
          <button
            disabled={!data || data.length < 101}
            onClick={() => set(page + 1)}
          >
            Next
          </button>
        </div>
      </div>
      {data ? <Grid labels={columns} rows={rows} /> : !err && <p>Loading…</p>}
    </section>
  );
}
