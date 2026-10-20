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
const StaffAdmin = lazy(() => import("./StaffAdmin.tsx"));
const Callbacks = lazy(() => import("./Callbacks.tsx"));
const Launch = lazy(() => import("./Launch.tsx"));

const StaffCtx = createContext<{ me: StaffUser; staff: StaffUser[] } | null>(null);
export const useStaff = () => useContext(StaffCtx)!;

const NAV: { path: string; label: string; roles: StaffRole[] }[] = [
  { path: "/staff/inbox", label: "Requests", roles: ["admin", "dri", "counsellor"] },
  { path: "/staff/alerts", label: "Alerts", roles: ["admin", "dri", "counsellor"] },
  { path: "/staff/callbacks", label: "Callbacks", roles: ["admin", "dri", "counsellor"] },
  { path: "/staff/catalogue", label: "Catalogue", roles: ["admin", "dri", "counsellor"] },
  { path: "/staff/professions", label: "Professions", roles: ["admin", "dri"] },
  { path: "/staff/slots", label: "Consultation times", roles: ["admin", "dri", "counsellor"] },
  { path: "/staff/settings", label: "Matching settings", roles: ["admin", "dri"] },
  { path: "/staff/content", label: "Content", roles: ["admin", "dri"] },
  { path: "/staff/payments", label: "Payments", roles: ["admin", "dri", "finance"] },
  { path: "/staff/analytics", label: "Analytics", roles: ["admin", "dri", "counsellor", "finance"] },
  { path: "/staff/team", label: "Staff", roles: ["admin"] },
  { path: "/staff/launch", label: "Launch checklist", roles: ["admin", "dri"] },
];

/** First visit from an invitation or password-reset email: choose a password. */
function Welcome() {
  const { backend } = useApp();
  const [ok, setOk] = useState<boolean | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    backend.staffAcceptInvite().then(setOk).catch(() => setOk(false));
  }, [backend]);
  const strong = pw.length >= 10 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await backend.staffSetPassword(pw);
      setDone(true);
    } catch (err) {
      setError(err);
    }
  };
  if (ok === null) return <Loading />;
  return (
    <main className="main">
      <h1>Welcome to TUSOME Pathways</h1>
      {done ? (
        <div className="card">
          <p>Your password is set. Sign in now; you will then set up an authenticator app (for example Google Authenticator) for 2-factor sign-in.</p>
          <a className="btn primary" href="#/staff">
            Sign in
          </a>
        </div>
      ) : !ok ? (
        <p>This link has expired or was already used. Ask an Admin to resend your invitation.</p>
      ) : (
        <form className="card" onSubmit={save}>
          <Field label="Choose a password" hint="At least 10 characters, with letters and numbers.">
            <input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </Field>
          <Field label="Repeat the password" error={pw2 && pw2 !== pw ? "The passwords do not match." : null}>
            <input className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </Field>
          <ErrorText error={error} />
          <button className="btn primary" disabled={!strong || pw !== pw2}>
            Set password
          </button>
        </form>
      )}
    </main>
  );
}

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

  if (path === "/staff/welcome") return <Welcome />;
  if (me === undefined) return <Loading />;
  if (!me) return <Login onDone={setMe} />;

  // Scholarship editors (decision P-D19) get the Catalogue whatever their role.
  const nav = NAV.filter((n) => n.roles.includes(me.role) || (n.path === "/staff/catalogue" && me.scholarshipEditor));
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
  else if (section === "team") content = <StaffAdmin />;
  else if (section === "callbacks") content = <Callbacks />;
  else if (section === "launch") content = <Launch />;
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
