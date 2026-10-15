// localStorage that never throws (private windows, blocked storage).
const PREFIX = "pw:";
export const store = {
  get<T>(key: string): T | null {
    try {
      const v = localStorage.getItem(PREFIX + key);
      return v === null ? null : (JSON.parse(v) as T);
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      /* storage full or blocked: the server copy still exists */
    }
  },
  remove(key: string) {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      /* ignore */
    }
  },
};
