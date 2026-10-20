import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { HelpButton } from "./public/HelpButton.tsx";
import { Prose } from "./ui/kit.tsx";
import { isDemo, loadBackend } from "./backend/index.ts";
import type { Backend, PublicConfig } from "./backend/types.ts";
import { I18nProvider, useI18n } from "./i18n/index.tsx";
import { navigate, usePath } from "./lib/router.ts";
import { AppProvider, useApp } from "./state.tsx";
import { Loading, useOnline } from "./ui/kit.tsx";
import { Landing, InfoPage } from "./student/Landing.tsx";
import { Start } from "./student/Start.tsx";
import { ProfessionScreen } from "./student/Profession.tsx";
import { Screening } from "./student/Screening.tsx";
import { Results } from "./student/Results.tsx";
import { Confirm } from "./student/Confirm.tsx";

// Later screens and the staff dashboard load on demand, keeping the first load small on 3G.
const OfferInfoScreen = lazy(() => import("./student/OfferInfo.tsx"));
const PayScreen = lazy(() => import("./student/Pay.tsx"));
const FileScreen = lazy(() => import("./student/FileDashboard.tsx"));
const SignIn = lazy(() => import("./student/SignIn.tsx"));
const Staff = lazy(() => import("./staff/StaffApp.tsx"));
const Browse = lazy(() => import("./public/Browse.tsx"));
const Destinations = lazy(() => import("./public/Destinations.tsx"));
const Scholarships = lazy(() => import("./public/Scholarships.tsx"));
const Book = lazy(() => import("./public/Book.tsx"));

/** Pages anyone can open without starting a request. */
const PUBLIC = ["/", "/start", "/faq", "/privacy", "/signin", "/about", "/services", "/programmes", "/destinations", "/scholarships", "/book"];
const isPublic = (path: string) => PUBLIC.some((p) => path === p || (p.length > 1 && path.startsWith(p + "/")));

const NAV_LINKS = [
  ["/", "nav_home"],
  ["/programmes", "nav_programmes"],
  ["/destinations", "nav_destinations"],
  ["/scholarships", "nav_scholarships"],
  ["/services", "nav_services"],
  ["/about", "nav_about"],
  ["/faq", "faq"],
] as const;

function Menu({ path }: { path: string }) {
  const { t } = useI18n();
  const { config } = useApp();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  return (
    <>
      <button className="btn small" aria-label={t("menu")} aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen(!open)}>
        {open ? "✕" : "☰"} <span className="menu-label">{t("menu")}</span>
      </button>
      {open && (
        <nav id="site-menu" className="site-menu" aria-label={t("menu")}>
          {NAV_LINKS.map(([href, k]) => (
            <a key={href} href={`#${href}`} aria-current={path === href || (href !== "/" && path.startsWith(href)) ? "page" : undefined}>
              {t(k)}
            </a>
          ))}
          {config.freeConsultation.enabled && <a href="#/book">{t("nav_book")}</a>}
          <a className="btn primary" href="#/start">
            {t("nav_start")}
          </a>
        </nav>
      )}
    </>
  );
}

function TopBar({ path }: { path: string }) {
  const { t, lang, setLang } = useI18n();
  const { request } = useApp();
  return (
    <header className="topbar">
      <a className="brand" href="#/">
        <span className="logo" aria-hidden>
          T
        </span>
        <span>
          TUSOME
          <small>{t("appName")}</small>
        </span>
      </a>
      <div className="row">
        {request?.fileNumber && (
          <a className="btn small ghost" href="#/file">
            {t("myFile")}
          </a>
        )}
        <button className="btn small" onClick={() => setLang(lang === "en" ? "sw" : "en")} lang={lang === "en" ? "sw" : "en"}>
          {t("langToggle")}
        </button>
        <Menu path={path} />
      </div>
    </header>
  );
}

function Footer() {
  const { t, c } = useI18n();
  return (
    <footer className="footer">
      <p>
        <strong>{t("disclosureTitle")}:</strong> {c("disclosure")}
      </p>
      <nav className="footer-links" aria-label={t("menu")}>
        {NAV_LINKS.map(([href, k]) => (
          <a key={href} href={`#${href}`}>
            {t(k)}
          </a>
        ))}
        <a href="#/privacy">{t("privacy")}</a>
      </nav>
      {c("contact") && !/\[(TO FILL|VERIFY)/i.test(c("contact")) && (
        <div className="footer-contact">
          <strong>{t("contactUsTitle")}</strong>
          <Prose text={c("contact")} />
        </div>
      )}
      <p>
        {t("footerRights")} · {t("tagline")}
      </p>
    </footer>
  );
}

function Routes() {
  const path = usePath();
  const { request } = useApp();
  const online = useOnline();
  const { t } = useI18n();

  if (path.startsWith("/staff")) return <Staff path={path} />;

  // The journey needs a request; send people back to the start if there is none.
  if (!isPublic(path) && !request) {
    setTimeout(() => navigate("/"), 0);
    return null;
  }

  let screen: ReactNode;
  if (path === "/") screen = <Landing />;
  else if (path === "/start") screen = <Start />;
  else if (path === "/profession") screen = <ProfessionScreen />;
  else if (path.startsWith("/q/")) screen = <Screening key={path} step={Number(path.slice(3)) || 1} />;
  else if (path === "/results") screen = <Results />;
  else if (path === "/confirm") screen = <Confirm />;
  else if (path.startsWith("/info")) screen = <OfferInfoScreen key={path} section={path.split("/")[2] ?? ""} />;
  else if (path.startsWith("/pay")) screen = <PayScreen paymentId={path.split("/")[2] ?? null} />;
  else if (path === "/file") screen = <FileScreen />;
  else if (path === "/signin") screen = <SignIn />;
  else if (path === "/faq") screen = <InfoPage contentKey="faq" title="faq" />;
  else if (path === "/privacy") screen = <InfoPage contentKey="privacy" title="privacy" />;
  else if (path === "/about") screen = <InfoPage contentKey="about" title="aboutTitle" />;
  else if (path === "/services") screen = <InfoPage contentKey="services" title="servicesTitle" />;
  else if (path.startsWith("/programmes")) screen = <Browse key={path} country={path.split("/")[2]} />;
  else if (path === "/scholarships") screen = <Scholarships />;
  else if (path === "/book") screen = <Book />;
  else if (path.startsWith("/destinations")) screen = <Destinations key={path} country={path.split("/")[2]} />;
  else screen = <Landing />;

  return (
    <div className="shell">
      {!online && <div className="banner offline">{t("offline")}</div>}
      <TopBar path={path} />
      <main className="main" id="main">
        <Suspense fallback={<Loading />}>{screen}</Suspense>
      </main>
      <Footer />
      {/* Not on the journey screens, where the sticky Next button sits. */}
      {isPublic(path) && !["/start", "/signin", "/book"].includes(path) && <HelpButton />}
    </div>
  );
}

function DemoBanner() {
  return <div className="banner demo">{useI18n().t("demoBanner")}</div>;
}

function ContentSync({ children }: { children: ReactNode }) {
  const { config } = useApp();
  const { setContent } = useI18n();
  useEffect(() => setContent(config.content), [config.content, setContent]);
  return <>{children}</>;
}

export default function App() {
  const [boot, setBoot] = useState<{ backend: Backend; config: PublicConfig } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const backend = await loadBackend();
      // Staff invitation or password-reset link: let the client read the
      // sign-in tokens from the link first, then open the welcome page.
      if (new URLSearchParams(location.search).has("staff-invite")) {
        await backend.staffAcceptInvite().catch(() => false);
        history.replaceState(null, "", `${location.pathname}#/staff/welcome`);
      }
      setBoot({ backend, config: await backend.getPublicConfig() });
    })().catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  return (
    <I18nProvider>
      {isDemo && <DemoBanner />}
      {error && (
        <main className="main">
          <h1>TUSOME Study Abroad Pathways</h1>
          <p>We could not load the page. Please check your connection and try again. / Tumeshindwa kupakia ukurasa. Tafadhali angalia mtandao wako na ujaribu tena.</p>
          <button className="btn primary" onClick={() => location.reload()}>
            Try again / Jaribu tena
          </button>
          <p className="small muted">{error}</p>
        </main>
      )}
      {!boot && !error && <p className="main muted">…</p>}
      {boot && (
        <AppProvider backend={boot.backend} initialConfig={boot.config}>
          <ContentSync>
            <Routes />
          </ContentSync>
        </AppProvider>
      )}
    </I18nProvider>
  );
}
