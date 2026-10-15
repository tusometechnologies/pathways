// App-wide state: the backend, public configuration and the student's request.
// Answers are saved locally first, then sent to the server; if the connection
// drops, changes wait in an outbox and are sent when the phone is back online.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Backend, PublicConfig, RequestPatch, StudentRequest } from "./backend/types.ts";
import { store } from "./lib/storage.ts";

interface AppState {
  backend: Backend;
  config: PublicConfig;
  request: StudentRequest | null;
  setRequest: (r: StudentRequest | null) => void;
  /** Saves a change to the student's request (local first, then server). */
  patch: (p: RequestPatch) => Promise<void>;
  saving: "idle" | "saving" | "saved" | "queued";
  reloadConfig: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

type Outbox = { id: string; patch: RequestPatch; attempts?: number } | null;

export function AppProvider({ backend, initialConfig, children }: { backend: Backend; initialConfig: PublicConfig; children: ReactNode }) {
  const [config, setConfig] = useState(initialConfig);
  const [request, setRequestState] = useState<StudentRequest | null>(() => store.get<StudentRequest>("request"));
  const [saving, setSaving] = useState<AppState["saving"]>("idle");
  const flushing = useRef(false);

  const setRequest = useCallback((r: StudentRequest | null) => {
    setRequestState(r);
    if (r) store.set("request", r);
    else store.remove("request");
  }, []);

  const flush = useCallback(async () => {
    const box = store.get<Outbox>("outbox");
    if (!box || flushing.current) return;
    flushing.current = true;
    setSaving("saving");
    try {
      await backend.updateRequest(box.id, box.patch);
      // Only clear what was sent; a newer change may have been queued meanwhile.
      const now = store.get<Outbox>("outbox");
      if (now && JSON.stringify(now.patch) === JSON.stringify(box.patch)) store.remove("outbox");
      setSaving("saved");
    } catch {
      // Offline: keep it. Online but refused five times: the server will not
      // accept it (for example a rule changed), so drop it rather than retry forever.
      const cur = store.get<Outbox>("outbox") ?? box;
      const failed = (cur.attempts ?? 0) + 1;
      if (navigator.onLine && failed >= 5) store.remove("outbox");
      else store.set("outbox", { ...cur, attempts: navigator.onLine ? failed : cur.attempts ?? 0 });
      setSaving("queued");
    } finally {
      flushing.current = false;
    }
  }, [backend]);

  // Reconcile with the server on start (another device may have moved on), then send anything queued.
  useEffect(() => {
    backend
      .myRequest()
      .then((r) => {
        const box = store.get<Outbox>("outbox");
        if (r) setRequest(box && box.id === r.id ? { ...r, ...box.patch } : r);
        else if (!box) setRequest(null);
      })
      .catch(() => undefined)
      .finally(flush);
    window.addEventListener("online", flush);
    const timer = setInterval(flush, 20_000);
    return () => {
      window.removeEventListener("online", flush);
      clearInterval(timer);
    };
  }, [backend, flush, setRequest]);

  const patch = useCallback(
    async (p: RequestPatch) => {
      const cur = store.get<StudentRequest>("request");
      if (!cur) return;
      const next = { ...cur, ...p };
      setRequest(next);
      const box = store.get<Outbox>("outbox");
      store.set("outbox", { id: cur.id, patch: { ...(box?.id === cur.id ? box.patch : {}), ...p } });
      await flush();
    },
    [flush, setRequest],
  );

  const reloadConfig = useCallback(async () => setConfig(await backend.getPublicConfig()), [backend]);

  return <Ctx.Provider value={{ backend, config, request, setRequest, patch, saving, reloadConfig }}>{children}</Ctx.Provider>;
}

export const useApp = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("AppProvider missing");
  return v;
};
