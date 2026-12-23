import { useAuth } from "../context/AuthContext";
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useBook, Grid, today, errorText, money } from "./shared";
import Exports from "./Exports";
export function Label({ item }) {
  const [src, set] = useState(""),
    [err, fail] = useState("");
  useEffect(() => {
    let live = true,
      url;
    api
      .get("/insights/qr/" + item.id, { raw: true })
      .then((x) => x.blob())
      .then((blob) => {
        if (live) {
          url = URL.createObjectURL(blob);
          set(url);
        }
      })
      .catch((e) => live && fail(errorText(e)));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [item.id]);
  return (
    <div className="vw-panel">
      <strong>Product QR · {item.data.sku || item.id}</strong>
      {err ||
        (src ? (
          <>
            <img width="170" src={src} alt="Product QR" />
            <a
              className="btn-secondary"
              href={src}
              download={"item-" + item.id + ".svg"}
            >
              Download QR
            </a>
          </>
        ) : (
          "Preparing label…"
        ))}
    </div>
  );
}
export function Tasks({ b }) {
  const [project, select] = useState(""),
    [edit, open] = useState(null),
    [q, search] = useState("");
  const projects = b.list("projects");
  if (!projects.length) return <p>Create a project to assign tasks.</p>;
  const all = b
    .list("tasks")
    .filter((t) => !project || t.data.project === project);
  const rows = all
    .map(({ data: x, id }) => [
      b.find(x.project)?.data.name,
      x.name,
      x.staff,
      x.due,
      x.progress,
      id,
    ])
    .filter((r) => r.join(" ").toLowerCase().includes(q.toLowerCase()));
  const columns = ["Project", "Task", "Assigned to", "Due", "Progress"];
  return (
    <section className="vw-panel">
      <div className="vw-bar">
        <h2>
          Project tasks ·{" "}
          {all.filter((t) => t.data.progress === "Completed").length} /{" "}
          {all.length} completed
        </h2>
        {b.write && (
          <button
            className="btn-primary"
            onClick={() => open({ data: { project } })}
          >
            New task
          </button>
        )}
      </div>
      <div className="vw-form">
        <label>
          Project filter
          <select
            className="input"
            value={project}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">All projects</option>
            {projects.map((x) => (
              <option value={x.id} key={x.id}>
                {x.data.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Search tasks
          <input
            className="input"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      {edit && (
        <form
          key={edit.id || "new"}
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target));
            b.run(
              () =>
                api.post(
                  "/business/records/tasks" + (edit.id ? "?id=" + edit.id : ""),
                  data,
                ),
              () => {
                open(null);
                select(data.project);
                search("");
              },
            );
          }}
        >
          <div className="vw-form">
            <label>
              Task project
              <select
                required
                name="project"
                defaultValue={edit.data.project}
                className="input"
              >
                <option value="">Select project</option>
                {projects.map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.data.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Task name
              <input
                required
                className="input"
                name="name"
                defaultValue={edit.data.name}
              />
            </label>
            <label>
              Assigned to
              <input
                className="input"
                required
                name="staff"
                defaultValue={edit.data.staff}
              />
            </label>
            <label>
              Due date
              <input
                className="input"
                required
                type="date"
                name="due"
                defaultValue={edit.data.due}
              />
            </label>
            <label>
              Progress
              <select
                className="input"
                name="progress"
                defaultValue={edit.data.progress}
              >
                {["Pending", "In progress", "Completed"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
          <button className="btn-primary" disabled={b.busy}>
            Save task
          </button>{" "}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => open(null)}
          >
            Cancel
          </button>
        </form>
      )}
      <Exports
        title="Project tasks"
        columns={columns}
        rows={rows.map((r) => r.slice(0, 5))}
      />
      <Grid
        labels={[...columns, "Action"]}
        rows={rows.map((r) => [
          ...r.slice(0, 5),
          b.write ? (
            <button onClick={() => open(b.find(r[5]))}>Edit task</button>
          ) : (
            "—"
          ),
        ])}
      />
    </section>
  );
}
export function Notices({ close }) {
  const b = useBook(),
    [only, filter] = useState(false);
  const { user } = useAuth();
  const storageKey = "vw-alerts-" + b.cid + "-" + user?.id;
  const [read, set] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(storageKey) || "[]");
    } catch {
      return [];
    }
  });
  const messages = [];
  function add(id, day, text, path) {
    if (day && Date.parse(day) <= Date.parse(today()) + 7 * 86400000)
      messages.push({ key: id + day, day, text, path });
  }
  b.invoices
    .filter((i) => i.open > 0)
    .forEach((i) =>
      add(
        i.id,
        i.due,
        i.invoice_number +
          " · " +
          i.party_name +
          " · " +
          (i.direction === "sales" ? "Collect " : "Pay ") +
          money(i.open),
        "/invoices/" + i.id,
      ),
    );
  b.list("tasks")
    .filter((x) => x.data.progress !== "Completed")
    .forEach((t) =>
      add(t.id, t.data.due, t.data.name + " · " + t.data.staff, "/projects"),
    );
  b.list("projects").forEach((t) =>
    add(t.id, t.data.deadline, "Project · " + t.data.name, "/projects"),
  );
  b.list("quotes")
    .filter((x) => x.state === "Sent")
    .forEach((t) =>
      add(
        t.id,
        t.data.details.due,
        "Quote · " + t.data.invoice.party_name,
        "/quotes",
      ),
    );
  b.list("recurring")
    .filter((x) => x.state === "Active")
    .forEach((t) =>
      add(t.id, t.data.next, "Billing · " + t.data.name, "/recurring"),
    );
  const unread = messages.filter((m) => !read.includes(m.key));
  function save(ids) {
    set(ids);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(ids));
    } catch {}
  }
  if (!b.ready) return <p>{b.error || "Loading deadlines…"}</p>;
  return (
    <div>
      <strong>Overdue & next 7 days · {unread.length} unread</strong>
      <div className="vw-links">
        <button onClick={() => filter(!only)}>
          {only ? "Show all" : "Unread only"}
        </button>
        <button onClick={() => save(messages.map((x) => x.key))}>
          Mark all read
        </button>
      </div>
      {(only ? unread : messages)
        .sort((a, b) => a.day.localeCompare(b.day))
        .map((m) => (
          <Link
            key={m.key}
            className="block p-3 mb-2 bg-purple-50 rounded-xl"
            to={m.path}
            onClick={() => {
              save([...read, m.key]);
              close();
            }}
          >
            <b>
              {!read.includes(m.key) ? "● " : ""}
              {m.day < today() ? "Overdue" : "Due"} · {m.day}
            </b>
            <br />
            {m.text}
          </Link>
        ))}
    </div>
  );
}
