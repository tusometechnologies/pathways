// Staff dashboard. Desktop-first, usable on a phone for counsellors in the
// field. Every staff session needs a password and a 2-factor code (TOTP).
// English only for now (decision P-D8 in docs/decisions.md).
import { createContext, lazy, Suspense, useContext, useEffect, useState, type ReactNode } from "react";
import type { StaffRole, StaffUser } from "../backend/types.ts";
import { navigate } from "../lib/router.ts";
import { useApp } from "../state.tsx";
import { ErrorText, Field, Loading } from "../ui/kit.tsx";
import { Inbox } from "./Inbox.tsx";

const StaffFileView = lazy(() => import("./StaffFile.tsx"));
const Catalogue = lazy(() => import("./Catalogue.tsx"));
const Admin = lazy(() => import("./Admin.tsx"));
const Finance = lazy(() => import("./Finance.tsx"));
const Analytics = lazy(() => import("./Analytics.tsx"));

const StaffCtx = createContext<{ me: StaffUser; staff: StaffUser[] } | null>(null);
export const useStaff = () => useContext(StaffCtx)!;

const NAV: { path: string; label: string; roles: StaffRole[] }[] = [
  { path: "/staff/inbox", label: "Requests", roles: ["admin", "dri", "counsellor"] },
  { path: "/staff/alerts", label: "Alerts", roles: ["admin", "dri", "counsellor"] },
  { path: "/staff/catalogue", label: "Catalogue", roles: ["admin", "dri", "counsellor"] },
  { path: "/staff/professions", label: "Professions", roles: ["admin", "dri"] },
  { path: "/staff/slots", label: "Consultation times", roles: ["admin", "dri", "counsellor"] },
  { path: "/staff/settings", label: "Matching settings", roles: ["admin", "dri"] },
  { path: "/staff/content", label: "Content", roles: ["admin", "dri"] },
  { path: "/staff/payments", label: "Payments", roles: ["admin", "dri", "finance"] },
  { path: "/staff/analytics", label: "Analytics", roles: ["admin", "dri", "counsellor", "finance"] },
];

function Login({ onDone }: { onDone: (u: StaffUser) => void }) {
  const { backend } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"password" | "mfa">("password");
  const [qr, setQr] = useState<string | undefined>();
  const [secret, setSecret] = useState<string | undefined>();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (stage === "password") {
        const r = await backend.staffSignIn(email, password);
        setQr(r.enrolQr);
        setSecret(r.enrolSecret);
        setStage("mfa");
      } else onDone(await backend.staffVerifyMfa(code));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="main">
      <h1>TUSOME staff sign-in</h1>
      <form onSubmit={submit} className="card">
        {stage === "password" ? (
          <>
            <Field label="Email">
              <input className="input" type="email" inputMode="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            <Field label="Password">
              <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required={backend.mode === "live"} />
            </Field>
            {backend.mode === "demo" && <p className="small muted">DEMO accounts: admin@demo, dri@demo, asha@demo (counsellor), baraka@demo (counsellor), finance@demo. Any password.</p>}
          </>
        ) : (
          <>
            {qr && (
              <>
                <p>Set up 2-factor authentication: scan this code with an authenticator app (e.g. Google Authenticator), then enter the 6-digit code.</p>
                <img src={qr} alt="Authenticator QR code" width={200} height={200} />
                {secret && (
                  <p className="small">
                    Cannot scan? Enter this key in the app: <code data-testid="totp-secret">{secret}</code>
                  </p>
                )}
              </>
            )}
            <Field label="6-digit code from your authenticator app">
              <input className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            </Field>
            {backend.mode === "demo" && <p className="small muted">DEMO code: 123456</p>}
          </>
        )}
        <ErrorText error={error} />
        <button className="btn primary block" disabled={busy}>
          {stage === "password" ? "Continue" : "Verify"}
        </button>
      </form>
    </main>
  );
}

export default function StaffApp({ path }: { path: string }) {
  const { backend } = useApp();
  const [me, setMe] = useState<StaffUser | null | undefined>(undefined);
  const [staff, setStaff] = useState<StaffUser[]>([]);

  useEffect(() => {
    backend.staffMe().then(setMe).catch(() => setMe(null));
  }, [backend]);
  useEffect(() => {
    if (me) backend.listStaff().then(setStaff).catch(() => undefined);
  }, [backend, me]);

  if (me === undefined) return <Loading />;
  if (!me) return <Login onDone={setMe} />;

  const nav = NAV.filter((n) => n.roles.includes(me.role));
  const sub = path.replace(/^\/staff\/?/, "");
  if (!sub) {
    setTimeout(() => navigate(nav[0].path), 0);
    return null;
  }
  const [section, id] = sub.split("/");
  const allowed = section === "file" ? me.role !== "finance" : nav.some((n) => n.path === `/staff/${section}`);

  let content: ReactNode;
  if (!allowed) content = <p>Your role ({me.role}) does not have access to this page.</p>;
  else if (section === "inbox") content = <Inbox />;
  else if (section === "alerts") content = <Inbox alertsOnly />;
  else if (section === "file") content = <StaffFileView id={id} />;
  else if (section === "catalogue") content = <Catalogue />;
  else if (["professions", "settings", "content", "slots"].includes(section)) content = <Admin page={section as "professions" | "settings" | "content" | "slots"} />;
  else if (section === "payments") content = <Finance />;
  else if (section === "analytics") content = <Analytics />;
  else content = <p>Not found.</p>;

  return (
    <StaffCtx.Provider value={{ me, staff }}>
      <div className="shell">
        <header className="topbar">
          <a className="brand" href="#/staff">
            <span className="logo" aria-hidden>
              T
            </span>
            <span>
              TUSOME Pathways — staff
              <small>
                {me.name} · {me.role}
              </small>
            </span>
          </a>
          <button
            className="btn small"
            onClick={async () => {
              await backend.staffSignOut();
              setMe(null);
            }}
          >
            Sign out
          </button>
        </header>
        <nav className="staff-nav" aria-label="Staff">
          {nav.map((n) => (
            <a key={n.path} href={`#${n.path}`} aria-current={path.startsWith(n.path) ? "page" : undefined}>
              {n.label}
            </a>
          ))}
        </nav>
        <main className="main wide">
          <Suspense fallback={<Loading />}>{content}</Suspense>
        </main>
      </div>
    </StaffCtx.Provider>
  );
}
