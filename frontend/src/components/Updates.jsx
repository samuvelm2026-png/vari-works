import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../api/client";
import { useLanguage } from "../locale/Language";
const date = (item) =>
  new Date(item.date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
export function useUpdates(id, enabled) {
  const key = "variworks.news:" + id;
  const [prefs, save] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) || {};
    } catch {
      return {};
    }
  });
  const [feed, put] = useState(null),
    [error, fail] = useState(false),
    [tab, select] = useState("Workspace"),
    [detail, show] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    let stopped = false,
      timer;
    async function load() {
      try {
        const result = await api.get("/public-updates", { useCompany: false });
        if (!Array.isArray(result?.items) || !Array.isArray(result.feeds))
          throw Error();
        if (!stopped) {
          put(result);
          fail(false);
        }
      } catch {
        if (!stopped) fail(true);
      } finally {
        if (!stopped) timer = setTimeout(load, 900000);
      }
    }
    timer = setTimeout(load, 50);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [enabled, id]);
  useEffect(() => {
    if (enabled)
      try {
        localStorage.setItem(key, JSON.stringify(prefs));
      } catch {}
  }, [prefs, key, enabled]);
  const items = feed?.items || [],
    read = new Set(Array.isArray(prefs.read) ? prefs.read : []),
    unread = items.filter((i) => !read.has(i.id));
  function change(p) {
    save((old) => ({ ...old, ...p }));
  }
  function visit(i) {
    select("Govt & finance");
    show(i);
    change({ read: [...read.add(i.id)].slice(-150) });
  }
  const latest = items.find(
    (i) =>
      !feed.feeds.find((f) => f.source === i.source)?.failed &&
      Date.parse(i.date) <= Date.now(),
  );
  const popup =
    !error &&
    prefs.popups !== false &&
    latest &&
    !read.has(latest.id) &&
    prefs.hidden !== latest.id &&
    Date.now() - Date.parse(latest.date) < 7 * 86400000
      ? latest
      : null;
  return {
    items,
    unread,
    read,
    change,
    visit,
    detail,
    show,
    tab,
    select,
    popup,
    prefs,
    feed,
    error,
  };
}
export function NewsToast({ news: n, open }) {
  const { t } = useLanguage(),
    i = n.popup;
  if (!i) return null;
  return createPortal(
    <aside className="vwToast print:hidden" role="status">
      <small>
        {i.source} · {date(i)}
      </small>
      <strong lang="en">{i.title}</strong>
      <div>
        <button onClick={() => n.change({ hidden: i.id })}>{t("Later")}</button>
        <button
          onClick={() => {
            n.visit(i);
            open();
          }}
        >
          {t("View update")} →
        </button>
      </div>
    </aside>,
    document.body,
  );
}
export function NewsPanel({ news: n, children }) {
  const { t } = useLanguage(),
    [filter, set] = useState("All"),
    [pdf, preview] = useState(false);
  const list = n.items.filter(
    (i) =>
      filter === "All" ||
      (filter === "Banking" ? i.source.startsWith("RBI") : i.source === "GSTN"),
  );
  const d = n.detail,
    down = n.feed?.feeds.filter((f) => f.failed).map((f) => f.source) || [];
  return (
    <>
      <div className="vwSwitch">
        {["Workspace", "Govt & finance"].map((k) => (
          <button
            key={k}
            aria-pressed={n.tab === k}
            onClick={() => {
              n.select(k);
              n.show(null);
              preview(false);
            }}
          >
            {t(k)}{" "}
            {k !== "Workspace" && n.unread.length > 0
              ? "(" + n.unread.length + ")"
              : ""}
          </button>
        ))}
      </div>
      {n.tab === "Workspace" ? (
        children
      ) : (
        <section className="vwNews">
          {d ? (
            <>
              <button
                onClick={() => {
                  n.show(null);
                  preview(false);
                }}
              >
                ← {t("Back")}
              </button>
              <small>
                {d.source} · {date(d)}
              </small>
              <h3 lang="en">{d.title}</h3>
              <p lang="en">{d.excerpt}</p>
              <a href={d.url} target="_blank" rel="noopener noreferrer">
                {t("Official source")} ↗
              </a>
              {d.pdf && (
                <>
                  <button onClick={() => preview(!pdf)}>
                    {pdf ? "Hide" : "Preview"} PDF
                  </button>
                  <a href={d.pdf} target="_blank" rel="noopener noreferrer">
                    Open PDF ↗
                  </a>
                  {pdf && (
                    <iframe
                      title="Official PDF"
                      referrerPolicy="no-referrer"
                      src={d.pdf}
                      height="380"
                    />
                  )}
                </>
              )}
            </>
          ) : (
            <>
              <div className="vwSwitch">
                {["All", "GST & tax", "Banking"].map((k) => (
                  <button
                    key={k}
                    aria-pressed={filter === k}
                    onClick={() => set(k)}
                  >
                    {t(k)}
                  </button>
                ))}
              </div>
              <label>
                <input
                  type="checkbox"
                  checked={n.prefs.popups !== false}
                  onChange={(e) => n.change({ popups: e.target.checked })}
                />{" "}
                {t("Show popups")}
              </label>
              {n.error || down.length ? (
                <p role="alert">
                  Updates unavailable for{" "}
                  {n.error ? "all feeds" : down.join(", ")}. Saved results may
                  be out of date.{" "}
                  <a
                    href="https://www.gst.gov.in/newsandupdates"
                    target="_blank"
                    rel="noreferrer"
                  >
                    GST
                  </a>{" "}
                  ·{" "}
                  <a
                    href="https://www.rbi.org.in/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    RBI
                  </a>
                </p>
              ) : !n.feed ? (
                <p>Loading…</p>
              ) : null}
              {n.unread.length > 0 && (
                <button
                  onClick={() =>
                    n.change({
                      read: [
                        ...new Set([...n.read, ...n.items.map((i) => i.id)]),
                      ].slice(-150),
                    })
                  }
                >
                  {t("Mark all read")}
                </button>
              )}
              {list.map((i) => (
                <button
                  key={i.id}
                  className="vwArticle"
                  onClick={() => n.visit(i)}
                >
                  <small>
                    {!n.read.has(i.id) && "● "}
                    {i.source} · {date(i)}
                  </small>
                  <span lang="en">{i.title}</span>
                </button>
              ))}
              {n.feed && !list.length && !down.length && <p>No updates</p>}
            </>
          )}
        </section>
      )}
    </>
  );
}
