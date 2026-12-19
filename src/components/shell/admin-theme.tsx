"use client"

import { createContext, useContext, useState } from "react"
import {
  IconMoon as Moon,
  IconSun as Sun
} from "@tabler/icons-react"

export const ThemeContext = createContext({ dark: false, toggle: () => {} })

export function AdminTheme({ initialDark, children }: { initialDark: boolean; children: React.ReactNode }) {
  const [dark, setDark] = useState(initialDark)

  function toggle() {
    document.cookie = `admin-theme=${dark ? "light" : "dark"}; Path=/admin; Max-Age=31536000; SameSite=Lax`
    setDark(!dark)
  }

  return (
    <ThemeContext.Provider value={{ dark, toggle }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function ThemeToggle() {
  const { dark, toggle } = useContext(ThemeContext)
  const Icon = dark ? Sun : Moon
  const label = dark ? "Light mode" : "Dark mode"

  return (
    <button type="button" onClick={toggle} title={label} aria-label={label}>
      <i><Icon aria-hidden /></i>{label}
    </button>
  )
}
