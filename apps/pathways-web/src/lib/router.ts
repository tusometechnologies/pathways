// Hash router: works from any static host and inside the installed PWA.
import { useEffect, useState } from "react";

export const currentPath = () => (location.hash.replace(/^#/, "") || "/").split("?")[0];

export const navigate = (path: string) => {
  if (currentPath() !== path) location.hash = path;
  window.scrollTo(0, 0);
};

export const usePath = () => {
  const [path, setPath] = useState(currentPath());
  useEffect(() => {
    const on = () => setPath(currentPath());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return path;
};
