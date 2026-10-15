import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { isLive, loadBackend } from "./backend/index.ts";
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

function TopBar() {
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
      <p>
        <a href="#/faq">{t("faq")}</a> · <a href="#/privacy">{t("privacy")}</a>
      </p>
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
  const needsRequest = !["/", "/start", "/faq", "/privacy", "/signin"].includes(path);
  if (needsRequest && !request) {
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
  else screen = <Landing />;

  return (
    <div className="shell">
      {!online && <div className="banner offline">{t("offline")}</div>}
      <TopBar />
      <main className="main" id="main">
        <Suspense fallback={<Loading />}>{screen}</Suspense>
      </main>
      <Footer />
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
      {!isLive && <DemoBanner />}
      {error && <p className="main">Could not load. Please check your connection and reload. ({error})</p>}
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
