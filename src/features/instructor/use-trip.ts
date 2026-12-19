import { useEffect, useState } from "react";

type Ride = { state: "Picked up" | "Driving" | "Finished" | "Dropped off"; end?: number };
type Rides = Record<string, Ride>;

export function useTrip(key: string) {
  const [rides, setRides] = useState<Rides>({});
  const [now, setNow] = useState(0);
  const [ready, setReady] = useState(false);
  const active = Object.keys(rides).find(id => rides[id]?.state === "Driving");
  useEffect(() => {
    function restore() {
      setRides(JSON.parse(localStorage.getItem(key) || "{}"));
      setNow(Date.now());
      setReady(true);
    }
    const frame = requestAnimationFrame(restore);
    window.addEventListener("storage", restore);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("storage", restore); };
  }, [key]);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);

  function update(id: string, state: Ride["state"], minutes = 0) {
    const latest: Rides = JSON.parse(localStorage.getItem(key) || "{}");
    if (state === "Driving" && Object.values(latest).some(r => r.state === "Driving")) return;
    const start = Date.now();
    const next = { ...latest, [id]: { state, end: start + minutes * 60000 } };
    localStorage.setItem(key, JSON.stringify(next));
    setNow(start);
    setRides(next);
  }
  const seconds = Math.max(0, Math.ceil(((active && rides[active]?.end || 0) - now) / 1000));
  const clock = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
  return { rides, update, active, clock, ready, reset: () => { localStorage.removeItem(key); setRides({}); } };
}
