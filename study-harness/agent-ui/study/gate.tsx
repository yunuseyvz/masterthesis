import { For, Match, Show, Switch, createEffect, createSignal, onCleanup, onMount, type ParentProps } from "solid-js"
import { useLocation, useNavigate } from "@solidjs/router"
import { useLanguage } from "@/runtime/i18n/language"
import { ServerConnection } from "@/runtime/server/registry"
import { sessionHref } from "@/shell/routes/session"
import { Scenario, StudyPage, Words } from "./pages"
import { PracticeTour } from "./tour"
import { startProgress } from "./progress"
import { active, afk, busy, error, load, stillHere, view, withdraw } from "./store"
import { TEXT_SIZES, setA11y, settings, startA11y } from "./a11y"
import { useTheme } from "@opencode/ui/theme/context"
import { Button } from "@opencode/ui/button"
import { logA11y, logInfo, markRecording, resetCoverage, startRecording, startTelemetry } from "./telemetry"
import "./study.css"

const timeline = () => document.querySelector<HTMLElement>('[data-slot="session-timeline-scroll"] > .scroll-view__viewport')

// The help window, behind the question mark at the top right: the role-play from the welcome page, accessibility
// settings, the contacts, and ending the study. From the first feature on; before that the welcome page shows the scenario.
const HELP_HIDDEN = ["presurvey", "intro", "debrief", "finished", "abandoned"]

// The investigators, as on the consent page (conditioner/studies/agentic-coding/consent.html).
const CONTACTS = [
  { name: "Yunus Emre Yavuz", mail: "yunus.yavuz@campus.lmu.de" },
  { name: "Dr. Thomas Weber", mail: "thomas.weber@ifi.lmu.de" },
  { name: "Isabel Wanderwitz", mail: "isabel.wanderwitz@ifi.lmu.de" },
]

function Segmented(props: { label: string; options: readonly { value: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div data-study-a11y-group role="radiogroup" aria-label={props.label}>
      <span>{props.label}</span>
      <div data-study-segmented>
        <For each={props.options}>
          {(o) => (
            <button type="button" role="radio" aria-checked={props.value === o.value} data-picked={props.value === o.value} onClick={() => props.onChange(o.value)}>
              {o.label}
            </button>
          )}
        </For>
      </div>
    </div>
  )
}

function HelpButton() {
  const theme = useTheme()
  const [open, setOpen] = createSignal(false)
  const [ending, setEnding] = createSignal(false)
  const [contact, setContact] = createSignal(false)
  let dialog: HTMLDivElement | undefined
  let confirm: HTMLDivElement | undefined
  let contacts: HTMLDivElement | undefined
  const toggle = (on: boolean) => {
    setOpen(on)
    setEnding(false)
    setContact(false)
    logInfo(on)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && open()) {
      e.stopPropagation()
      ending() ? setEnding(false) : contact() ? setContact(false) : toggle(false)
    }
  }
  onMount(() => document.addEventListener("keydown", onKey, true))
  onCleanup(() => document.removeEventListener("keydown", onKey, true))
  createEffect(() => open() && queueMicrotask(() => dialog?.focus()))
  createEffect(() => ending() && queueMicrotask(() => confirm?.focus()))
  createEffect(() => contact() && queueMicrotask(() => contacts?.focus()))
  const scheme = () => (theme.colorScheme() === "light" ? "light" : theme.colorScheme() === "dark" ? "dark" : theme.mode())
  return (
    <>
      <button type="button" data-study-help title="Help: your role, settings" aria-label="Help: your role at Shopfront, accessibility settings, contact, end the study" aria-haspopup="dialog" onClick={() => toggle(true)}>
        ?
      </button>
      <Show when={open()}>
        <div data-study-help-backdrop onClick={(e) => e.target === e.currentTarget && toggle(false)}>
          <div data-study-help-dialog ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="study-help-title">
            {/* Only this part scrolls, so the settings and buttons below stay in view on a small screen. */}
            <div data-study-help-body>
              <h1 id="study-help-title">Your role at Shopfront</h1>
              <Scenario columns />
              <Words />
            </div>
            <footer>
              <div data-study-a11y>
                <Segmented label="Text size" options={TEXT_SIZES} value={settings().textSize} onChange={(v) => setA11y("textSize", v)} />
                <Segmented label="Contrast" options={[{ value: "normal", label: "Normal" }, { value: "high", label: "High" }]} value={settings().contrast} onChange={(v) => setA11y("contrast", v as "normal" | "high")} />
                <Segmented
                  label="Theme"
                  options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }]}
                  value={scheme()}
                  onChange={(v) => {
                    theme.setColorScheme(v as "light" | "dark")
                    logA11y("theme", v)
                  }}
                />
              </div>
              <div data-study-actions>
                <Button variant="outline" size="large" data-study-end onClick={() => setEnding(true)}>End the study…</Button>
                <Button variant="neutral" size="large" onClick={() => setContact(true)}>Contact…</Button>
                <Button variant="submit" size="large" onClick={() => toggle(false)}>Close</Button>
              </div>
            </footer>
          </div>
        </div>
      </Show>
      <Show when={open() && ending()}>
        <div data-study-confirm-backdrop onClick={(e) => e.target === e.currentTarget && setEnding(false)}>
          <div data-study-confirm ref={confirm} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby="study-end-title" aria-describedby="study-end-text">
            <h2 id="study-end-title">End the study now?</h2>
            <p id="study-end-text">
              You can stop at any time, without giving a reason, and are compensated for the time so far. The session
              closes and cannot be resumed. What you have done so far is kept; to have it deleted, {view()!.prolific ? "send us a message on Prolific" : "write to the contact on the next page"} with your participant ID,{" "}
              <code>{view()!.participantId}</code>.
            </p>
            <div data-study-actions>
              <Button variant="neutral" size="large" onClick={() => setEnding(false)}>Go back</Button>
              <Button variant="danger" size="large" data-study-danger disabled={busy()} onClick={() => void withdraw()}>End the study</Button>
            </div>
          </div>
        </div>
      </Show>
      <Show when={open() && contact()}>
        <div data-study-confirm-backdrop onClick={(e) => e.target === e.currentTarget && setContact(false)}>
          <div data-study-confirm ref={contacts} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="study-contact-title">
            <h2 id="study-contact-title">Contact</h2>
            <Show when={view()!.prolific} fallback={
              <p>If you have questions or concerns about the study, write to any of us (the same contacts as on the consent page):</p>
            }>
              <p>
                If you have questions or concerns about the study, send us a message on Prolific, so that you don't have to share
                your email address. You can also write to any of us (the same contacts as on the consent page):
              </p>
            </Show>
            <ul data-study-contacts>
              <For each={CONTACTS}>
                {(c) => (
                  <li>
                    {c.name}: <a href={`mailto:${c.mail}`}>{c.mail}</a>
                  </li>
                )}
              </For>
            </ul>
            <p>
              Please give your participant ID, <code>{view()!.participantId}</code>.
            </p>
            <div data-study-actions>
              <Button variant="submit" size="large" onClick={() => setContact(false)}>Close</Button>
            </div>
          </div>
        </div>
      </Show>
    </>
  )
}

export function StudyGate(props: ParentProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const language = useLanguage()
  onMount(() => {
    document.body.dataset.study = "1"
    language.setLocale("en")
    startTelemetry()
    startA11y()
    startProgress()
    const onTab = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('[data-slot="titlebar-tab-item"]') && (e.type === "contextmenu" || e.button === 1)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    document.addEventListener("contextmenu", onTab, true)
    document.addEventListener("auxclick", onTab, true)
    document.addEventListener("mousedown", onTab, true)
    void load()
  })

  createEffect(() => {
    const phase = view()?.phase
    if (phase !== "stage1" && phase !== "reviewing") return
    resetCoverage()
    // The changes view reloads the working tree's diff (patch in review/model.ts).
    window.dispatchEvent(new Event("study:review"))
  })

  createEffect(() => {
    const v = view()
    if (!v?.recording) return
    startRecording()
    markRecording(v.phase, v.trial)
  })

  // opencode follows the newest content until upward input: fake an upward wheel to release it, then scroll to the top.
  let topFor: string | undefined
  createEffect(() => {
    const v = view()
    if (!v?.agentSessionId) return
    const id = v.agentSessionId
    if (v.phase === "working" && topFor === id) {
      topFor = undefined
      const el = timeline()
      if (el) el.scrollTop = el.scrollHeight
      return
    }
    if (v.phase !== "plan" || topFor === id) return
    const timer = setInterval(() => {
      const el = timeline()
      if (!el || el.scrollHeight - el.clientHeight <= 1) return
      el.dispatchEvent(new WheelEvent("wheel", { deltaY: -1, bubbles: true }))
      el.scrollTop = 0
      topFor = id
      clearInterval(timer)
    }, 200)
    onCleanup(() => clearInterval(timer))
  })

  createEffect(() => {
    const v = view()
    if (!v || !active() || !v.agentSessionId) return
    const href = sessionHref(ServerConnection.Key.make(window.location.origin), v.agentSessionId)
    if (location.pathname !== href) navigate(href, { replace: true })
  })

  return (
    <>
      <Show when={view() && !HELP_HIDDEN.includes(view()!.phase)}>
        <HelpButton />
      </Show>
      <Show when={afk()}>
        <div data-study-afk role="alertdialog" aria-labelledby="study-afk-title">
          <div data-study-card>
            <h1 id="study-afk-title">Are you still there?</h1>
            <p>There has been no activity for a while. Continue where you left off.</p>
            <div data-study-actions>
              <Button variant="submit" size="large" onClick={stillHere}>
                Continue
              </Button>
            </div>
          </div>
        </div>
      </Show>
      <Switch>
        <Match when={error()}>
          <pre data-study-error>{error()}</pre>
        </Match>
        <Match when={!view()}>
          <div data-study-page />
        </Match>
        <Match when={!active()}>
          <StudyPage />
        </Match>
        <Match when={active()}>
          <Show when={view()!.debugTag}>
            <div data-study-tag title="condition · variant (experimenter view)">
              {view()!.participantId} {view()!.debugTag}
            </div>
          </Show>
          {props.children}
          <Show when={view()!.practice}>
            <PracticeTour />
          </Show>
        </Match>
      </Switch>
    </>
  )
}
