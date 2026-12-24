// Colour theme. index.html applies it before first paint; keep the two in sync.
// Without a stored choice the theme follows the system setting.

import { useEffect, useState } from "react"

export type Theme = "light" | "dark"

const KEY = "rappakalja.theme"
const query = () => window.matchMedia("(prefers-color-scheme: dark)")

function stored(): Theme | null {
  try {
    const t = localStorage.getItem(KEY)
    return t === "light" || t === "dark" ? t : null
  } catch {
    return null
  }
}

function resolve(): Theme {
  return stored() ?? (query().matches ? "dark" : "light")
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#17120d" : "#f1e6cc")
}

export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>(resolve)

  useEffect(() => {
    const mq = query()
    const onChange = () => {
      if (stored()) return
      const next = resolve()
      apply(next)
      setThemeState(next)
    }
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  const setTheme = (next: Theme) => {
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // Storage unavailable: the choice lasts until reload.
    }
    apply(next)
    setThemeState(next)
  }

  return [theme, setTheme]
}
