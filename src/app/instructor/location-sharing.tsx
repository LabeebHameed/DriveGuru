"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LocateFixed } from "lucide-react";

export function LocationSharing({ vehicleId, assigned }: { vehicleId: string; assigned: string }) {
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState("Share with the office and today’s learners");
  const router = useRouter();

  useEffect(() => {
    if (!sharing) return;
    let stopped = false;
    const controller = new AbortController();
    let pending = false;
    function pause(message: string) {
      if (stopped) return;
      setStatus(message);
      setSharing(false);
    }
    function send() {
      if (pending || document.hidden || stopped) return;
      if (!navigator.geolocation) return pause("GPS unavailable. Use HTTPS and enable location.");
      pending = true;
      navigator.geolocation.getCurrentPosition(async ({ coords, timestamp }) => {
        if (stopped || document.hidden) { pending = false; return; }
        try {
          const res = await fetch("/api/vehicles/position", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              vehicleId, assigned, lat: coords.latitude, lng: coords.longitude, accuracyM: coords.accuracy,
              heading: coords.heading ?? undefined, recordedAt: new Date(timestamp),
              speedKmh: coords.speed == null ? undefined : coords.speed * 3.6,
            }),
          });
          if (stopped) return;
          if (!res.ok) return pause("Location paused. Check your assignment and connection.");
          setStatus("Sharing GPS · Keep this screen open");
          router.refresh();
        } catch {
          pause("Location paused. Check your connection.");
        } finally { pending = false; }
      }, () => pause("Location unavailable. Check GPS permissions."), { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 });
    }
    send();
    const timer = setInterval(send, 15000);
    document.addEventListener("visibilitychange", send);
    return () => {
      stopped = true;
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", send);
    };
  }, [sharing, vehicleId, assigned, router]);

  return <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-accent-tint py-2 pr-2 pl-3 text-xs text-primary">
    <LocateFixed size={16} aria-hidden className="shrink-0" />
    <span className="flex-1" role="status">{status}</span>
    <button className="rounded-full bg-card px-3 py-2 font-medium" aria-pressed={sharing} onClick={() => {
      setStatus(sharing ? "Location sharing off" : "Finding your location…");
      setSharing(!sharing);
    }}>{sharing ? "Stop sharing" : "Share GPS"}</button>
  </div>;
}
