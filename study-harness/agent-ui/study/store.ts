import { createSignal } from "solid-js"

export type StudyPhase =
  | "presurvey"
  | "intro"
  | "plan"
  | "working"
  | "stage1"
  | "feedback"
  | "reviewing"
  | "understanding"
  | "ready"
  | "postsurvey"
  | "debrief"
  | "finished"
  | "abandoned"

export interface StudyView {
  phase: StudyPhase
  demo?: boolean
  participantId: string
  trial: number
  nTrials: number
  practice: boolean
  debugTag?: string
  recording?: boolean
  externalConsent?: boolean
  // recruited on Prolific, which pays and passes on messages
  prolific?: boolean
  // the session ended in an earlier run of the pod (restarted by the platform)
  earlier?: boolean
  // the participant ended the study themselves (help window)
  withdrawn?: boolean
  // the time limit ended the features early
  timeUp?: boolean
  completionUrl?: string
  // after withdrawing: Conditioner's page that ends the run and opens the compensation form (or leads back to Prolific)
  withdrawUrl?: string
  story?: { title: string; brief: string; project: string }
  agentSessionId?: string
  finished?: boolean
  probe?: { question: string; options: string[] }
  understanding?: { items: { question: string; options: string[] }[] }
}

export const AGENT_PHASES: StudyPhase[] = ["plan", "working", "stage1", "feedback", "reviewing"]

// Block opencode's notification-permission popup; its completion sound stays.
if (typeof Notification !== "undefined") {
  try {
    Object.defineProperty(Notification, "requestPermission", { value: async () => "denied", configurable: true })
  } catch {
    /* read-only in this browser: the popup may appear */
  }
}

const [view, setView] = createSignal<StudyView | undefined>()
const [busy, setBusy] = createSignal(false)
const [error, setError] = createSignal<string | undefined>()
export { view, busy, error }

async function call<T>(path: string, body?: unknown, method = "POST"): Promise<T> {
  const res = await fetch(`/_study/${path}`, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  // Behind a study platform: it ended the session (Conditioner's dashboard), and a reload shows its end page.
  if (res.status === 401) location.reload()
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`)
  return res.json() as Promise<T>
}

const PARTICIPANT_KEY = "beacon.participant"

// Clear opencode's stored tabs, drafts and layout once, so a new participant does not inherit them.
function resetForParticipant(id: string) {
  try {
    if (localStorage.getItem(PARTICIPANT_KEY) === id) return false
    localStorage.clear()
    sessionStorage.clear()
    localStorage.setItem(PARTICIPANT_KEY, id)
    location.reload()
    return true
  } catch {
    return false
  }
}

let loading: Promise<void> | undefined
export function load() {
  loading ??= call<StudyView>("state", undefined, "GET").then(
    (v) => void (resetForParticipant(v.participantId) || setView(v)),
    (e) => void setError(String(e)),
  )
  return loading
}

export async function act(action: Record<string, unknown>) {
  if (busy()) return
  setBusy(true)
  if (action.type === "approvePlan" || (action.type === "stage1" && !view()?.finished)) setView((v) => v && { ...v, phase: "working" })
  try {
    setView(await call<StudyView>("action", action))
  } catch (e) {
    setError(String(e))
  } finally {
    setBusy(false)
  }
}

export async function finish() {
  setBusy(true)
  try {
    await call("finish", {})
  } catch (e) {
    // The server shuts down right after answering, so the connection may close mid-response.
    if (!(e instanceof TypeError)) setError(String(e))
  } finally {
    setBusy(false)
  }
  // Behind a study platform: back to it, which records the completion.
  const completion = view()?.completionUrl
  if (completion && !error()) location.assign(completion)
}

// Ends the study at the participant's request (help window, after a confirmation); the server keeps the data so far.
export async function withdraw() {
  setBusy(true)
  try {
    setView(await call<StudyView>("withdraw", {}))
  } catch (e) {
    // The server may shut down right after answering.
    if (!(e instanceof TypeError)) setError(String(e))
    else setView((v) => v && { ...v, phase: "abandoned", withdrawn: true })
  } finally {
    setBusy(false)
  }
}

export const composerOpen = () => view()?.phase === "feedback"

// The answer goes to opencode directly, so poll study state until it moves on.
setInterval(() => {
  const v = view()
  if (!v || busy() || (v.phase !== "feedback" && v.phase !== "working")) return
  call<StudyView>("state", undefined, "GET").then((next) => setView(next), () => {})
}, 1500)

// Presence: report the last input every 30 s; the server asks "Are you still there?" after a long stretch.
let lastInput = Date.now()
for (const type of ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"])
  document.addEventListener(type, () => (lastInput = Date.now()), { capture: true, passive: true })
const [afk, setAfk] = createSignal(false)
export { afk }

async function reportPresence(confirm = false) {
  const v = view()
  if (!v || v.phase === "finished" || v.phase === "abandoned") return
  try {
    const r = await call<{ prompt: boolean; ended: boolean }>("presence", { inputAgoMs: Math.max(0, Date.now() - lastInput), confirm })
    setAfk(r.prompt)
    if (r.ended) setView(await call<StudyView>("state", undefined, "GET"))
  } catch {
    /* the server may be gone after the session ended; the page stays as it is */
  }
}
setInterval(() => void reportPresence(), 30_000)

export function stillHere() {
  lastInput = Date.now()
  setAfk(false)
  void reportPresence(true)
}

export const active = () => {
  const v = view()
  return !!v && AGENT_PHASES.includes(v.phase)
}
