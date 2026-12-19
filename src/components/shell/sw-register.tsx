"use client"

import { useEffect } from "react"

/** Registers the minimal service worker so the app is installable. Renders nothing. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {})
  }, [])
  return null
}
