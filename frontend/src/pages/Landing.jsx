import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Menu,
  X,
  Plus,
  ReceiptIndianRupee,
  FileCheck2,
  Wallet,
  CheckCircle2,
  ScanLine,
  ListChecks,
  CalendarDays,
  Users,
  Boxes,
  ShoppingBag,
  Clock3,
  Landmark,
  ChartColumn,
  Store,
  Palette,
  BriefcaseBusiness,
  Calculator,
  FileCheck,
} from "lucide-react";
import logo from "../assets/logo.png";
import wallet from "../assets/login-wallet.webp";
import "./login.css";

const icons = {
  Users,
  Boxes,
  ShoppingBag,
  Clock3,
  Landmark,
  ChartColumn,
  Store,
  Palette,
  BriefcaseBusiness,
  Calculator,
};
const features = [
  [
    "Users",
    "Customers & vendors",
    "Find contact details, invoices and open balances for each customer or supplier.",
  ],
  [
    "Boxes",
    "Stock & inventory",
    "Check stock by warehouse and spot batches that need reordering.",
  ],
  [
    "ShoppingBag",
    "Purchases & expenses",
    "Track purchase orders, supplier bills and daily business expenses.",
  ],
  [
    "Clock3",
    "Projects & timesheets",
    "Record billable hours and turn approved entries into invoices.",
  ],
  [
    "Landmark",
    "Bank reconciliation",
    "Match statement entries to records and investigate any gaps.",
  ],
  [
    "ChartColumn",
    "Business reports",
    "Compare periods and export reports as PDF, Excel or CSV.",
  ],
];
const roles = [
  [
    "Store",
    "Retailers",
    "Check stock before a sale and print a compact receipt.",
    "Stock by warehouse",
  ],
  [
    "Palette",
    "Freelancers",
    "Turn approved quotes into invoices and follow up on unpaid work.",
    "Quotes & invoices",
  ],
  [
    "BriefcaseBusiness",
    "Agencies",
    "Track client projects, staff hours and billable work.",
    "Project tracking",
  ],
  [
    "Calculator",
    "Accountants",
    "Switch companies and review GST records for each client.",
    "Company workspace",
  ],
];

const paths = [
  "Open Inventory to check available stock and reorder levels for each warehouse.",
  "Use Sales → Quotes to prepare an estimate. Convert the accepted quote to an invoice, then record payments against it.",
  "Create a project, assign tasks and log billable hours in Timesheets.",
  "Open Companies, select a business and review its GST returns and ITC reconciliation.",
];
const sections = {
  Features: "features",
  "How it works": "invoicing",
  "GST tools": "gst-tools",
  FAQs: "faq",
};
const navigation = Object.keys(sections);
export default function Landing({ signup = false, options, children }) {
  const [topic, setTopic] = useState("");
  const dialog = useRef(null);
  const show = (name) => {
    setTopic(name);
    dialog.current.showModal();
  };
  const topics = {
    Features: [
      ["Invoicing", "Create GST invoices, print them or download A4 PDFs."],
      ["Payments", "Record collections and see outstanding balances."],
      ["Expenses", "Track business expenses and compare them with purchases."],
    ],
    "GST tools": [
      [
        "GST returns",
        "Review return summaries for the selected company and period.",
      ],
      [
        "ITC reconciliation",
        "Compare purchase records with an uploaded GSTR-2B file.",
      ],
      [
        "Compliance calendar",
        "Check upcoming GST deadlines for the selected company.",
      ],
    ],
    "Help centre": [
      [
        "First time here?",
        "Choose Create account to register. After signing in, open Companies to set up your business.",
      ],
      [
        "Can’t sign in?",
        options.mail
          ? "Use Forgot password to request a six-digit email code."
          : "Contact your workspace administrator for help restoring access.",
      ],
      [
        "Google sign-in",
        "Use Continue with Google if your workspace has enabled this option.",
      ],
    ],
    "Privacy policy": [
      [
        "Workspace privacy",
        "The browser stores your sign-in session on this device. Remember me keeps the session across browser restarts. Sign out when using a shared device.",
      ],
      [
        "Full policy",
        "Contact your workspace administrator for the applicable privacy policy and data requests.",
      ],
    ],
    "Terms of use": [
      [
        "Workspace access",
        "Use an account and company records you are authorised to access.",
      ],
      [
        "Full terms",
        "Contact your workspace administrator for the terms that apply to your organisation.",
      ],
    ],
  };
  const legal = {
    "Privacy policy": import.meta.env.VITE_PRIVACY_URL,
    "Terms of use": import.meta.env.VITE_TERMS_URL,
  };

  const page = useRef(null);
  const jump = (name) => {
    dialog.current.close();
    const target = document.getElementById(sections[name] || "intro");
    target.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  };
  roles.forEach(([, role, , name], index) => {
    topics[name] = [[role, paths[index]]];
  });
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    const root = page.current;
    const update = () => {
      const max = root.scrollHeight - innerHeight;
      root.style.setProperty(
        "--progress",
        max > 0 ? Math.min(1, scrollY / max) : 0,
      );
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer =
      window.IntersectionObserver &&
      new IntersectionObserver(
        (entries) => {
          for (const entry of entries)
            if (entry.isIntersecting) {
              entry.target.classList.add("vl-seen");
              observer.unobserve(entry.target);
            }
        },
        { threshold: 0.08 },
      );
    if (observer)
      root
        .querySelectorAll("[data-reveal]")
        .forEach((el) => observer.observe(el));
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  const destination = signup ? "/login" : "/register";
  const label = signup ? "Sign in" : "Create account";
  return (
    <div className="vw-login" ref={page}>
      <header>
        <div className="vl-bar">
          <button className="vl-brand" onClick={() => jump("Home")}>
            <img src={logo} alt="" />
            VariWorks
          </button>
          <nav aria-label="Product">
            {navigation.map((n) => (
              <button key={n} onClick={() => jump(n)}>
                {n}
              </button>
            ))}
          </nav>
          <Link className="vl-register" to={destination}>
            {label}
            <ArrowUpRight size={17} />
          </Link>
          <button
            className="vl-menu"
            aria-label="Menu"
            onClick={() => show("Menu")}
          >
            <Menu />
          </button>
        </div>
      </header>
      <main>
        <div id="intro">
          <div className="vl-wrap vl-intro">
            <div className="vl-hero">
              <div className="vl-eye">
                <ReceiptIndianRupee size={18} /> GST billing &amp; accounting
              </div>
              <h1>
                <span>{signup ? "Your business." : "Your invoices."}</span>{" "}
                <span>{signup ? "One workspace." : "Your cash flow."}</span>
              </h1>
              <p>
                {signup
                  ? "Add your company, create your first GST invoice and track customer payments in one place."
                  : "Create GST invoices, track payments and see what customers still owe you."}
              </p>
              <div className="vl-wallet" aria-hidden="true">
                <img src={wallet} alt="" width="826" height="496" />
                {[0, 1, 2].map((j) => (
                  <span key={j}>₹</span>
                ))}
                {[0, 1, 2, 3].map((j) => (
                  <i key={j}>✦</i>
                ))}
              </div>
            </div>
            {children(show)}
          </div>
        </div>
        <Tour show={show} mail={options.mail} />
        <section className="vl-cta">
          <div className="vl-wrap">
            <h2>Ready to send your first invoice?</h2>
            {signup ? (
              <button onClick={() => jump("Home")}>
                Create account <ArrowRight />
              </button>
            ) : (
              <Link to="/register">
                Create account <ArrowRight />
              </Link>
            )}
          </div>
        </section>
      </main>
      <footer>
        <div className="vl-bar">
          <span>© {new Date().getFullYear()} VariWorks</span>
          <Link to={destination}>{label}</Link>
          <button onClick={() => show("Help centre")}>Help centre</button>
          {Object.entries(legal).map(([title, url]) =>
            url ? (
              <a key={title} href={url}>
                {title}
              </a>
            ) : (
              <button key={title} onClick={() => show(title)}>
                {title}
              </button>
            ),
          )}
          <Link to="/admin/login">Admin sign in</Link>
        </div>
      </footer>
      <dialog
        ref={dialog}
        aria-labelledby="vl-topic"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <article>
          <button
            className="vl-close"
            aria-label="Close"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
          <h2 id="vl-topic">{topic}</h2>
          {topic === "Menu"
            ? navigation.map((n) => (
                <button className="vl-item" key={n} onClick={() => jump(n)}>
                  {n}
                  <ArrowRight />
                </button>
              ))
            : topics[topic]?.map(([title, text]) => (
                <div key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
          {topic === "Help centre" && options.mail && (
            <Link className="vl-item" to="/resend-verification">
              Resend verification email
            </Link>
          )}
        </article>
      </dialog>
    </div>
  );
}

function Example({ tax = false }) {
  const ref = useRef(null);
  const [progress, setProgress] = useState(1);
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (!window.IntersectionObserver || reduced.matches) return;
    let frame;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const start = performance.now() + (tax ? 300 : 750);
        const tick = (now) => {
          const x = Math.max(0, Math.min(1, (now - start) / 1150));
          setProgress(reduced.matches ? 1 : x * x * (3 - 2 * x));
          if (x < 1 && !reduced.matches) frame = requestAnimationFrame(tick);
        };
        tick(performance.now());
      },
      { threshold: 0.35 },
    );
    setProgress(0);
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [tax]);
  const paid = Math.round(progress * 10000);
  const rows = tax
    ? [
        ["Taxable sales", 80000],
        ["CGST", 7200],
        ["SGST", 7200],
        ["IGST", 0],
        ["Total output tax", 14400],
      ]
    : [
        ["Billed to", "Lotus Retail"],
        ["Design services", 15000],
        ["CGST · 9%", 1350],
        ["SGST · 9%", 1350],
        ["Invoice total", 17700],
        ["Received", paid],
        ["Balance due", 17700 - paid],
      ];
  return (
    <div ref={ref} data-reveal className={"vl-stage " + (tax ? "vl-tax" : "")}>
      <div className="vl-paper">
        <small>{tax ? "Sample · December 2026" : "Sample · INV-0042"}</small>
        <h3>{tax ? "GST review" : "GST invoice"}</h3>
        {rows.map(([title, n], j) => (
          <div
            className="vl-pair"
            key={title}
            style={{ "--delay": j * 90 + "ms" }}
          >
            <span>{title}</span>
            <b>
              {typeof n === "string"
                ? n
                : "₹" +
                  Math.round(n * (tax ? progress : 1)).toLocaleString("en-IN")}
            </b>
          </div>
        ))}
        {tax && (
          <div className="vl-pair">
            <b>GSTR-1</b>
            <small>
              <FileCheck size={14} /> Ready for review
            </small>
          </div>
        )}
      </div>
      {!tax && progress === 1 && (
        <div className="vl-paid">
          <CheckCircle2 />
          ₹10,000 received
        </div>
      )}
    </div>
  );
}

function Item({ icon: Icon, title, children }) {
  return (
    <div className="vl-step" data-reveal>
      <div className="vl-pill">
        <Icon size={22} />
      </div>
      <div>
        <b>{title}</b>
        <p>{children}</p>
      </div>
    </div>
  );
}
function Cards({ audience = false, show }) {
  return (
    <section id={audience ? "audience" : "features"} className="vl-band">
      <div className="vl-wrap">
        <div className="vl-eye">
          {audience ? "Who it’s for" : "Explore features"}
        </div>
        <h2>
          {audience
            ? "How different businesses use VariWorks"
            : "Beyond the invoice"}
        </h2>
        <p>
          {audience
            ? "Choose the workflow that fits your day."
            : "Keep the daily work behind every sale in the same workspace."}
        </p>
        <div className={"vl-grid " + (audience ? "vl-roles" : "")}>
          {(audience ? roles : features).map(
            ([icon, title, body, action], j) => {
              const Icon = icons[icon];
              return (
                <article
                  key={title}
                  data-reveal
                  style={{ "--delay": (j % 3) * 100 + "ms" }}
                >
                  <div className="vl-art">
                    <div className="vl-pill">
                      <Icon size={audience ? 48 : 23} />
                    </div>
                  </div>
                  <h3>{title}</h3>
                  <p>{body}</p>
                  {action && (
                    <button className="vl-link" onClick={() => show(action)}>
                      {action}
                      <ArrowRight size={16} />
                    </button>
                  )}
                </article>
              );
            },
          )}
        </div>
      </div>
    </section>
  );
}
function Tour({ show, mail }) {
  const [open, setOpen] = useState(-1);
  const questions = [
    [
      "Can I manage multiple companies?",
      "Yes. Add your businesses under Companies and select the one you want to work on.",
    ],
    [
      "How do I create my first GST invoice?",
      "Select a company, open Sales → Invoices and choose New invoice. Add the customer and items, then review the taxes before issuing it.",
    ],
    [
      "Can I record a partial payment?",
      "Yes. Record the amount received against the invoice. The remaining balance stays open until the customer pays it.",
    ],
    [
      "Which invoice formats can I print?",
      "Open Business tools → Invoice design to choose a page size, including A4 and compact thermal receipt formats.",
    ],
    [
      "Can I export reports to Excel or PDF?",
      "Open Business insights, select a report and apply your filters. Choose Excel or PDF to download the results.",
    ],
    [
      "How do I reset my password?",
      mail
        ? "Choose Forgot password on the sign-in form to request a six-digit email code."
        : "Contact your workspace administrator to restore access.",
    ],
  ];
  return (
    <>
      <section id="invoicing" className="vl-wrap vl-split">
        <div>
          <div className="vl-eye">Invoicing &amp; payments</div>
          <h2>
            From an accepted quote to a <em>paid invoice.</em>
          </h2>
          <p>
            Follow one order through every step, without entering the same
            customer details twice.
          </p>
          <Item icon={FileCheck2} title="Start with a quote">
            Carry the agreed items and prices into the invoice.
          </Item>
          <Item icon={ReceiptIndianRupee} title="Review the GST breakdown">
            Check the taxable amount and taxes before issuing the invoice.
          </Item>
          <Item icon={Wallet} title="Record each payment">
            See the remaining balance after a partial payment.
          </Item>
          <button className="vl-link" onClick={() => show("Features")}>
            Explore invoicing <ArrowRight />
          </button>
        </div>
        <Example />
      </section>
      <Cards />
      <section id="gst-tools" className="vl-wrap vl-split">
        <Example tax />
        <div>
          <div className="vl-eye">GST tools</div>
          <h2>
            Check the details <em>before you file.</em>
          </h2>
          <p>
            Review sales, purchases and tax totals for the period you select.
          </p>
          <Item icon={ScanLine} title="Find missing details">
            Check invoice records for incomplete GST information.
          </Item>
          <Item icon={ListChecks} title="Review ITC mismatches">
            Compare purchase records with statement entries and investigate
            differences.
          </Item>
          <Item icon={CalendarDays} title="Plan your filing dates">
            Keep upcoming returns in view with the GST calendar.
          </Item>
          <button className="vl-link" onClick={() => show("GST tools")}>
            Explore GST tools <ArrowRight />
          </button>
        </div>
      </section>
      <Cards audience show={show} />
      <section id="faq" className="vl-wrap vl-split">
        <div>
          <div className="vl-eye">Help centre</div>
          <h2>Common questions</h2>
          <p>A few things to know before you start.</p>
          <button className="vl-link" onClick={() => show("Help centre")}>
            Visit the help centre <ArrowRight />
          </button>
        </div>
        <div>
          {questions.map(([question, answer], j) => (
            <div key={question} className="vl-question">
              <button
                aria-controls={"answer-" + j}
                aria-expanded={open === j}
                onClick={() => setOpen(open === j ? -1 : j)}
              >
                {question}
                <Plus size={20} />
              </button>
              <div id={"answer-" + j} aria-hidden={open !== j}>
                <div>
                  <p>{answer}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
