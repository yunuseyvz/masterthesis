import { createSignal } from "solid-js"
import { logA11y } from "./telemetry"

// Accessibility settings from the help window. Text size enlarges the study's own text (questions, study pages, guide,
// help window; --study-text in study.css), not opencode's: for the code the help window points to the browser zoom,
// which, unlike a CSS zoom, lays opencode out anew. Contrast makes
// the study's grey text white and its borders stronger; the theme is opencode's own (set in the help window). Kept in
// localStorage, which is cleared for each new participant (store.ts). Every change is logged: text size can change
// reading times.
export const TEXT_SIZES = [
  { value: "100", label: "A" },
  { value: "115", label: "A+" },
  { value: "130", label: "A++" },
] as const
type Settings = { textSize: string; contrast: "normal" | "high" }

const KEY = "beacon.a11y"
const read = (): Settings => {
  try {
    return { textSize: "100", contrast: "normal", ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }
  } catch {
    return { textSize: "100", contrast: "normal" }
  }
}
const [settings, setSettings] = createSignal<Settings>(read())
export { settings }

function apply(s: Settings) {
  document.documentElement.style.setProperty("--study-text", `${Number(s.textSize) / 100}`)
  document.documentElement.dataset.studyContrast = s.contrast
}

export function startA11y() {
  apply(settings())
}

export function setA11y<K extends keyof Settings>(key: K, value: Settings[K]) {
  const next = { ...settings(), [key]: value }
  setSettings(next)
  apply(next)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* private mode: the setting lasts until reload */
  }
  logA11y(key, value)
}
