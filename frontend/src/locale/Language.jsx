import { createContext, useContext, useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Globe, Check, ChevronDown } from "lucide-react";
import { languages, catalog } from "./catalog";
const Locale = createContext({ t: (key) => key, code: "en" });
export const useLanguage = () => useContext(Locale);
export function LanguageProvider({ userId, children }) {
  const key = "variworks.lang:" + userId;
  const [code, set] = useState(() => {
    try {
      return (
        languages.find((l) => l.code === localStorage.getItem(key))?.code ||
        "en"
      );
    } catch {
      return "en";
    }
  });
  useEffect(() => {
    const prev = document.documentElement.lang;
    document.documentElement.lang = code;
    try {
      localStorage.setItem(key, code);
    } catch {}
    return () => {
      document.documentElement.lang = prev;
    };
  }, [code, key]);
  function t(k) {
    return Object.hasOwn(catalog[code], k) ? catalog[code][k] : k;
  }
  return <Locale.Provider value={{ code, set, t }}>{children}</Locale.Provider>;
}
export function LanguageMenu() {
  const { code, set, t } = useLanguage(),
    ref = useRef(),
    [q, search] = useState("");
  const options = languages.filter((l) =>
    (l.name + " " + l.native + " " + l.code)
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <button
        aria-label={t("Language")}
        aria-haspopup="dialog"
        className="vwLang"
        onClick={(e) => {
          const d = ref.current;
          d.style.right =
            Math.max(
              8,
              innerWidth - e.currentTarget.getBoundingClientRect().right,
            ) + "px";
          d.showModal();
          d.querySelector("input").focus();
        }}
      >
        <Globe size={17} />
        <bdi>{languages.find((l) => l.code === code).native}</bdi>
        <ChevronDown size={14} />
      </button>
      {createPortal(
        <dialog
          ref={ref}
          className="vwLanguages"
          aria-label={t("Language")}
          onClose={() => search("")}
          onClick={(e) => {
            if (e.target === ref.current) ref.current.close();
          }}
        >
          <div>
            <input
              aria-label={t("Search")}
              placeholder={t("Search") + " · English, தமிழ்…"}
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <section>
              {options.map((l) => (
                <button
                  key={l.code}
                  lang={l.code}
                  aria-pressed={code === l.code}
                  onClick={() => {
                    set(l.code);
                    ref.current.close();
                  }}
                >
                  <bdi>{l.native}</bdi>
                  <small lang="en">{l.name}</small>
                  {code === l.code && <Check size={16} />}
                </button>
              ))}
              {!options.length && <p>No matches</p>}
            </section>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
