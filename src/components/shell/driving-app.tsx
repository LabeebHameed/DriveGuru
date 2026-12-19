"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import "./driving-app.css";
import "./profile.css";

const Theme = createContext({ night: true, toggle: () => {} });

const key = "driveguru-appearance";
let temporary: boolean | undefined;
function readTheme() {
  if (temporary !== undefined) return temporary;
  try { return localStorage.getItem(key) !== "light"; } catch { return true; }
}
function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(key, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(key, notify);
  };
}
function toggle() {
  const night = !readTheme();
  try {
    localStorage.setItem(key, night ? "dark" : "light");
    temporary = undefined;
  } catch { temporary = night; }
  window.dispatchEvent(new Event(key));
}
export function useAppearance() {
  return useContext(Theme);
}

export function DrivingApp({ children }: { children: ReactNode }) {
  const night = useSyncExternalStore(subscribe, readTheme, () => true);
  return <Theme.Provider value={{ night, toggle }}>
    <div className={night ? "driving-app dark" : "driving-app"}>{children}</div>
  </Theme.Provider>;
}

export function useMapTheme() {
  return useContext(Theme).night ? "dark" : "light";
}

export function ThemeSwitch() {
  const { night, toggle } = useContext(Theme);
  return <button className="theme-button" aria-label={night ? "Light mode" : "Dark mode"} onClick={toggle}>
    {night ? <Sun size={18}/> : <Moon size={18}/>}
  </button>;
}
