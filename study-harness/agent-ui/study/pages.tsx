import { For, Index, Match, Show, Switch, createEffect, createSignal, on } from "solid-js"
import { createStore } from "solid-js/store"
import { Button } from "@opencode/ui/button"
import { act, busy, finish, view } from "./store"
import { logQuestion } from "./telemetry"

// NOTE: consent wording must match the approved ethics protocol before real use.
const CONSENT =
  "Participation is voluntary and you can stop at any time. We record your interactions with this study environment " +
  "(timings, your decisions and answers, and the agent session) together with your questionnaire answers. Data are stored " +
  "under your participant ID, without your name, and used only for this master's thesis research."
const CONSENT_RECORDING =
  " The study window is also recorded (what is on screen and your mouse and keyboard input in it, not your camera or microphone)."
// Online nobody is there to ask: questions and requests to delete data go here, with the participant ID.
const CONTACT = "yunus.yavuz@campus.lmu.de"
const Contact = () => <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
// How to reach us, as the object of a sentence. On Prolific through its messages, so nobody has to give an email address.
const WriteToUs = () => <Show when={view()!.prolific} fallback={<>write to <Contact /></>}>send us a message on Prolific</Show>

// NCS-6 (Coelho et al., 2018). Items 3 and 4 are reverse-keyed (scored on the server).
const NCS_ITEMS = [
  "I would prefer complex to simple problems.",
  "I like to have the responsibility of handling a situation that requires a lot of thinking.",
  "Thinking is not my idea of fun.",
  "I would rather do something that requires little thought than something that is sure to challenge my thinking abilities.",
  "I really enjoy a task that involves coming up with new solutions to problems.",
  "I would prefer a task that is intellectual, difficult, and important to one that is somewhat important but does not require much thought.",
]
// Instructed-response attention check; the server expects answer 4.
const ATTENTION_ITEM = "To show that you are reading carefully, please select “Somewhat characteristic” for this statement."
const ATTENTION_AFTER = 3 // shown after the 3rd NCS item
const NCS_LABELS = ["Extremely uncharacteristic", "Somewhat uncharacteristic", "Uncertain", "Somewhat characteristic", "Extremely characteristic"]
// S-TIAS (McGrath et al., 2025), with AI coding assistants as the referent.
const STIAS_ITEMS = ["I am confident in AI coding assistants.", "AI coding assistants are reliable.", "I can trust AI coding assistants."]

type Opt = { value: string; label: string }
const AGE: Opt[] = [
  { value: "18-24", label: "18–24" }, { value: "25-34", label: "25–34" }, { value: "35-44", label: "35–44" },
  { value: "45-54", label: "45–54" }, { value: "55+", label: "55+" }, { value: "no-answer", label: "Prefer not to say" },
]
const YEARS: Opt[] = [
  { value: "<1", label: "< 1 year" }, { value: "1-3", label: "1–3" }, { value: "3-5", label: "3–5" }, { value: "5-10", label: "5–10" }, { value: "10+", label: "10+" },
]
const FREQ: Opt[] = [
  { value: "never", label: "Never" }, { value: "rarely", label: "Rarely" }, { value: "monthly", label: "Monthly" }, { value: "weekly", label: "Weekly" }, { value: "daily", label: "Daily" },
]
const CONFIDENCE = [25, 40, 55, 70, 85, 100]
const STYLES = [
  // Titles in the words of the review prompt participants saw ("The agent paused for your review" / "has finished").
  { value: "END", title: "The agent finished first", label: "It worked through everything, and I reviewed once at the very end." },
  { value: "PAUSE", title: "The agent paused partway", label: "It stopped partway through so I could review that part before it continued." },
]
const STRENGTHS = ["Slightly", "Clearly", "Strongly"]

// The agent's steps as bars, the review as a ring: after the second step or after the last.
function Timeline(props: { review: "PAUSE" | "END" }) {
  const steps = props.review === "PAUSE" ? [0, 48, 144, 192] : [0, 48, 96, 144]
  const ring = props.review === "PAUSE" ? 118 : 222
  return (
    <svg data-study-timeline viewBox="0 0 240 34" aria-hidden="true">
      <For each={steps}>{(x) => <rect x={x} y="12" width="44" height="10" rx="3" />}</For>
      <circle cx={ring} cy="17" r="9" fill="none" stroke-width="1.5" />
      <circle cx={ring} cy="17" r="2.5" />
    </svg>
  )
}

function Card(props: { step?: string; title: string; children: any }) {
  return (
    <div data-study-page>
      <div data-study-card>
        <Show when={props.step}>
          <div data-study-step>{props.step}</div>
        </Show>
        <h1>{props.title}</h1>
        {props.children}
      </div>
    </div>
  )
}

function Choice(props: { label: string; options: Opt[]; value?: string; onChange: (v: string) => void }) {
  return (
    <div data-study-field>
      <div data-study-label>{props.label}</div>
      <div data-study-choices>
        <For each={props.options}>
          {(o) => (
            <button type="button" data-study-chip data-picked={props.value === o.value} onClick={() => props.onChange(o.value)}>
              {o.label}
            </button>
          )}
        </For>
      </div>
    </div>
  )
}

function Scale(props: { label: string; values: number[]; format?: (n: number) => string; ends: [string, string]; value?: number; onChange: (n: number) => void; captions?: string[] }) {
  return (
    <div data-study-field>
      <div data-study-label>{props.label}</div>
      <div data-study-scale role="radiogroup" aria-label={props.label}>
        <For each={props.values}>
          {(n, i) => (
            <button type="button" role="radio" aria-checked={props.value === n} data-picked={props.value === n} onClick={() => props.onChange(n)}>
              <span>{props.format ? props.format(n) : n}</span>
              <Show when={props.captions}>
                <small>{props.captions![i()]}</small>
              </Show>
            </button>
          )}
        </For>
      </div>
      <Show when={!props.captions}>
        <div data-study-ends>
          <span>{props.ends[0]}</span>
          <span>{props.ends[1]}</span>
        </div>
      </Show>
    </div>
  )
}

function Options(props: { options: string[]; value?: number; onChange: (i: number) => void }) {
  return (
    <div data-study-options>
      <For each={props.options}>
        {(o, i) => (
          <button type="button" data-study-option data-picked={props.value === i()} onClick={() => props.onChange(i())}>
            <span data-study-radio />
            <span>{o}</span>
          </button>
        )}
      </For>
    </div>
  )
}

// Who is who at Shopfront: the roles the six stories assume (sellers and their settings, customers and their accounts,
// API clients, the payment provider), around the platform the participant's team runs. Names no decision of a story.
function ShopMap() {
  const box = (x: number, y: number, title: string, a: string, b: string) => (
    <>
      <rect x={x} y={y} width="150" height="64" rx="10" />
      <text x={x + 14} y={y + 24} data-title>{title}</text>
      <text x={x + 14} y={y + 42}>{a}</text>
      <text x={x + 14} y={y + 56}>{b}</text>
    </>
  )
  return (
    <svg data-study-shopmap viewBox="0 0 640 190" role="img" aria-label="Sellers sell on the Shopfront platform and customers buy on it; clients call its API; a payment provider reports payments to it">
      <defs>
        <marker id="study-shopmap-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" />
        </marker>
      </defs>
      {box(8, 18, "Sellers", "independent shops,", "list their products")}
      {box(482, 18, "Customers", "buy from the sellers;", "balance, monthly bill")}
      {box(8, 112, "Clients", "apps and scripts that", "call Shopfront's API")}
      {box(482, 112, "Payment provider", "takes the payments,", "reports them back")}
      <g data-core>
        <rect x="230" y="50" width="180" height="84" rx="12" />
        <text x="250" y="80" data-title>Shopfront platform</text>
        <text x="250" y="99">your team: default settings,</text>
        <text x="250" y="114">orders, accounts, API</text>
      </g>
      <path data-link d="M158 50 C195 50 200 75 228 78" />
      <path data-link d="M482 50 C445 50 440 75 412 78" />
      <path data-link d="M158 144 C195 144 200 115 228 110" />
      <path data-link d="M482 144 C445 144 440 115 412 110" />
      <text x="166" y="40">sell on</text>
      <text x="424" y="40">buy on</text>
      <text x="168" y="162">call</text>
      <text x="424" y="162">reports</text>
    </svg>
  )
}

// The role-play: shown on the welcome page and again in the help window (gate.tsx), so it names no decision of a story.
// columns: side by side, for the help window, so that it fits without scrolling.
export function Scenario(props: { columns?: boolean }) {
  return (
    <>
      <p data-study-intro>
        You have just joined <b>Shopfront</b> as a developer. An AI coding agent implements the team's user stories, and
        a developer reviews its work before it ships. This week, that developer is you.
      </p>
      <div data-study-scenario data-columns={props.columns === true}>
      <section data-study-panel>
        <div data-study-step>Who is who at Shopfront</div>
        <p>Shopfront is an online marketplace, similar to eBay or Etsy. Your team builds and runs the platform.</p>
        <ShopMap />
        <div data-study-roles>
          <div>
            <b>Sellers</b>
            <span>Every seller gets the platform's default settings, such as how many products it may list. A seller can have its own values instead.</span>
          </div>
          <div>
            <b>Customers</b>
            <span>Have an account with a balance, pay through the payment provider, and get a monthly bill.</span>
          </div>
          <div>
            <b>Clients</b>
            <span>Programs that use Shopfront's API, for example a seller's app.</span>
          </div>
        </div>
      </section>
      <div data-study-scenario-side>
      <section data-study-panel>
        <div data-study-step>Your job for each feature</div>
        <ol data-study-steps>
          <li>
            <b>Approve the plan</b>
            <span>Read the user story and the agent's plan, and approve the plan.</span>
          </li>
          <li>
            <b>Review the code</b>
            <span>
              When the agent stops, review its code and answer one question about how it behaves. Read the changes, open any
              file, run the code and the tests.
            </span>
          </li>
          <li>
            <b>Decide</b>
            <span>
              <b>Accept</b> ships the code with today's release. <b>Reject</b> sends it back and holds the feature for a
              day.
            </span>
          </li>
        </ol>
      </section>
      <div data-study-notes>
        <section data-study-panel>
          <div data-study-step>Afterwards: you are on call</div>
          <p>
            A colleague on the support desk asks you a few questions about how the new code behaves, without showing it
            to you. Answer from what you understood during the review.
          </p>
        </section>
        <section data-study-panel>
          <div data-study-step>Treat it as real</div>
          <p>
            The shop has customers and money at stake. Accepting broken code costs the shop; rejecting good code delays
            a feature. Take the time you would take at work.
          </p>
        </section>
      </div>
      </div>
      </div>
    </>
  )
}

// The words participants meet in every feature, shown on an example that belongs to no study feature. The help window
// repeats them in short (Words).
function HowAFeatureLooks() {
  return (
    <section data-study-panel>
      <div data-study-step>How a feature is described</div>
      <div data-study-example>
        <div data-study-example-story>
          <span data-mark="1">
            <b>User story (what to build, and for whom):</b>
            <br />
            As a seller, I want to add a description to my product, so that customers know what they buy.
          </span>
          <span data-mark="2">
            <b>Acceptance criteria (rules the code must follow):</b>
            <br />- A description has at most 500 characters.
            <br />- A product without one shows "No description yet".
          </span>
        </div>
        <ol data-study-example-notes>
          <li data-mark="1">
            <span><b>User story:</b> what the shop wants built, written from the view of the person who needs it.</span>
          </li>
          <li data-mark="2">
            <span><b>Acceptance criteria:</b> the rules the finished code must follow. Code that breaks one is wrong, even if
            it runs and its tests pass.</span>
          </li>
          <li data-mark="3">
            <span>The agent then shows a <b>plan</b> (the steps it will take), and later the <b>changes</b> it made: green
            lines added, red lines removed.</span>
          </li>
        </ol>
      </div>
    </section>
  )
}

export const WORDS = [
  { term: "User story", meaning: "what to build, and for whom" },
  { term: "Acceptance criteria", meaning: "rules the code must follow" },
  { term: "Plan", meaning: "the steps the agent will take" },
  { term: "Changes", meaning: "green added, red removed" },
] as const

// The same words in short, for the help window.
export function Words() {
  return (
    <section data-study-words aria-label="Words you will see">
      <For each={WORDS}>
        {(w) => (
          <div>
            <b>{w.term}</b> <span>{w.meaning}</span>
          </div>
        )}
      </For>
    </section>
  )
}

function Intro() {
  return (
    <Show when={!busy()} fallback={<Preparing />}>
    <Card title="Welcome to Shopfront">
      <Scenario />
      <HowAFeatureLooks />
      <p data-study-lead>First a practice feature: a guide shows you around the interface step by step.</p>
      <div data-study-actions>
        <Button variant="submit" size="large" disabled={busy()} onClick={() => act({ type: "begin" })}>
          Start the practice
        </Button>
      </div>
    </Card>
    </Show>
  )
}

function Ready() {
  const [pledge, setPledge] = createSignal(false)
  return (
    <Show when={!busy()} fallback={<Preparing />}>
      <Card step="Practice done" title="You're ready">
        <p data-study-intro>
          Now come several features of Shopfront. Each works like the practice, but without the guide:
        </p>
        <section data-study-panel>
          <ol data-study-steps>
            <li>
              <b>Approve the plan</b>
              <span>Read the user story and the agent's plan, then let the agent start.</span>
            </li>
            <li>
              <b>Review when the agent stops</b>
              <span>
                Use the changes view, Files and the terminal, and answer one short question about the code. Sometimes the agent
                stops partway, sometimes only at the end.
              </span>
            </li>
            <li>
              <b>Decide</b>
              <span>
                <b>Accept</b> if the code is fine. <b>Reject</b> if something is wrong: the agent asks what to change and fixes it.
              </span>
            </li>
            <li>
              <b>Answer the colleague's questions</b>
              <span>After the feature is finished, with the code hidden.</span>
            </li>
          </ol>
        </section>
        <div data-study-pledge>
          <label data-study-consent>
            <input type="checkbox" checked={pledge()} onChange={(e) => setPledge(e.currentTarget.checked)} />
            <span>I will work on my own, without other AI tools (e.g., ChatGPT, Claude, Copilot).</span>
          </label>
          <p data-study-small>Wrong answers are fine and don't affect your payment.</p>
        </div>
        <div data-study-actions>
          <Button variant="submit" size="large" disabled={busy() || !pledge()} onClick={() => act({ type: "continue", pledge: true })}>
            Start feature 1
          </Button>
        </div>
      </Card>
    </Show>
  )
}

function PreSurvey() {
  const [step, setStep] = createSignal(0)
  const [s, set] = createStore({
    consent: false,
    age: "", years: "", ai: "", review: "", ts: 0,
    ncs: [0, 0, 0, 0, 0, 0],
    attention: 0,
    stias: [0, 0, 0],
  })
  // Behind Conditioner the entry page asked already.
  const askConsent = () => !view()?.externalConsent
  const page1 = () => (s.consent || !askConsent()) && s.age && s.years && s.ai && s.review && s.ts > 0
  const page2 = () => s.ncs.every((v) => v > 0) && s.attention > 0
  const page3 = () => s.stias.every((v) => v > 0)
  const statements: { text: string; attention?: boolean; idx?: number }[] = []
  NCS_ITEMS.forEach((text, idx) => {
    statements.push({ text, idx })
    if (idx === ATTENTION_AFTER - 1) statements.push({ text: ATTENTION_ITEM, attention: true })
  })

  return (
    <Show when={!busy()} fallback={<Preparing />}>
      <Card step={`Questionnaire · ${step() + 1} of 3`} title={[askConsent() ? "Before we start" : "About you", "How do you approach thinking tasks?", "AI coding assistants"][step()]!}>
        <Switch>
          <Match when={step() === 0}>
            <Show when={askConsent()}>
              <p>{CONSENT + (view()?.recording ? CONSENT_RECORDING : "")}</p>
              <label data-study-consent>
                <input type="checkbox" checked={s.consent} onChange={(e) => set("consent", e.currentTarget.checked)} />
                <span>I have read this and agree to take part.</span>
              </label>
              <h2>About you</h2>
            </Show>
            <Choice label="Age group" options={AGE} value={s.age} onChange={(v) => set("age", v)} />
            <Choice label="Years of programming experience" options={YEARS} value={s.years} onChange={(v) => set("years", v)} />
            <Choice label="How often do you use AI coding assistants?" options={FREQ} value={s.ai} onChange={(v) => set("ai", v)} />
            <Choice label="How often do you review other people's code?" options={FREQ} value={s.review} onChange={(v) => set("review", v)} />
            <Scale label="How familiar are you with TypeScript / JavaScript?" values={[1, 2, 3, 4, 5]} ends={["Not at all", "Very familiar"]} value={s.ts} onChange={(v) => set("ts", v)} />
          </Match>
          <Match when={step() === 1}>
            <p>How characteristic is each statement of you?</p>
            <Index each={statements}>
              {(st) => (
                <Scale
                  label={st().text}
                  values={[1, 2, 3, 4, 5]}
                  ends={["", ""]}
                  captions={NCS_LABELS}
                  value={st().attention ? s.attention : s.ncs[st().idx!]}
                  onChange={(v) => (st().attention ? set("attention", v) : set("ncs", st().idx!, v))}
                />
              )}
            </Index>
          </Match>
          <Match when={step() === 2}>
            <p>Thinking of AI coding assistants in general, how much do you agree?</p>
            <Index each={STIAS_ITEMS}>
              {(text, i) => <Scale label={text()} values={[1, 2, 3, 4, 5, 6, 7]} ends={["Not at all", "Extremely"]} value={s.stias[i]} onChange={(v) => set("stias", i, v)} />}
            </Index>
          </Match>
        </Switch>
        <div data-study-actions>
          <Show when={step() > 0}>
            <Button variant="neutral" size="large" onClick={() => setStep(step() - 1)}>Back</Button>
          </Show>
          <Show
            when={step() === 2}
            fallback={<Button variant="submit" size="large" disabled={step() === 0 ? !page1() : !page2()} onClick={() => setStep(step() + 1)}>Next</Button>}
          >
            <Button
              variant="submit"
              size="large"
              disabled={busy() || !page3()}
              onClick={() =>
                act({
                  type: "presurvey",
                  consent: true,
                  demographics: { ageGroup: s.age, programmingYears: s.years, aiAssistantUse: s.ai, codeReviewFrequency: s.review, tsFamiliarity: s.ts },
                  ncs: [...s.ncs],
                  attention: s.attention,
                  stias: [...s.stias],
                })
              }
            >
              Next
            </Button>
          </Show>
        </div>
      </Card>
    </Show>
  )
}

function Preparing() {
  return (
    <Card title="Preparing the next feature">
      <p>
        <span data-study-spinner /> The agent is setting up. This takes a few seconds.
      </p>
    </Card>
  )
}

// After each feature only this statement: whether the moment felt right is what the regimes differ in. "Helped" and
// "interrupted" are asked once at the end, per way of working (POST_STATEMENTS).
const TIMING_ITEM = "The agent stopped for my review at a good moment."
const POST_STATEMENTS = [
  { key: "helped", label: "Reviewing at that point helped me understand the code." },
  { key: "disrupted", label: "Stopping for the review interrupted my work." },
] as const
type PostKey = (typeof POST_STATEMENTS)[number]["key"]

function Quiz() {
  const items = () => view()!.understanding!.items
  const [step, setStep] = createSignal(0)
  const [answers, setAnswers] = createStore<(number | undefined)[]>([])
  const [confs, setConfs] = createStore<(number | undefined)[]>([])
  const [paas, setPaas] = createSignal<number | undefined>()
  const [timing, setTiming] = createSignal<number | undefined>()
  const onEffort = () => step() >= items().length
  createEffect(on(step, (s) => logQuestion(s >= items().length ? "ratings" : s + 1)))
  const itemMs = items().map(() => 0)
  const changes = items().map(() => 0)
  let since = Date.now()
  const go = (next: number) => {
    if (step() < items().length) itemMs[step()]! += Date.now() - since
    since = Date.now()
    setStep(next)
  }
  const pick = (i: number) => {
    const prev = answers[k()]
    if (prev !== undefined && prev !== i) changes[k()]!++
    setAnswers(k(), i)
  }
  const k = () => Math.min(step(), items().length - 1)
  const v = () => view()!

  return (
    <Show when={!busy()} fallback={<Preparing />}>
      <Card step={`${v().practice ? "Practice feature" : `Feature ${v().trial - 1}`} · the code is hidden now`} title={onEffort() ? "Almost done" : `Question ${step() + 1} of ${items().length}`}>
        <Show
          when={!onEffort()}
          fallback={
            <>
              <Scale label="How much mental effort did you invest in reviewing this feature?" values={[1, 2, 3, 4, 5, 6, 7, 8, 9]} ends={["Very, very low", "Very, very high"]} value={paas()} onChange={setPaas} />
              <Scale label={TIMING_ITEM} values={[1, 2, 3, 4, 5, 6, 7]} ends={["Strongly disagree", "Strongly agree"]} value={timing()} onChange={setTiming} />
            </>
          }
        >
          <Show when={v().practice && step() === 0}>
            <p data-study-practice>
              Practice: from now on the code is hidden. Answer from what you remember of the review, then say how sure you are. A
              guess is fine.
            </p>
          </Show>
          <p data-study-lead>A colleague on the support desk asks you about the feature you just reviewed.</p>
          <p data-study-question>{items()[k()]!.question}</p>
          <Options options={items()[k()]!.options} value={answers[k()]} onChange={pick} />
          <Scale label="How sure are you about your answer?" values={CONFIDENCE} format={(c) => `${c}%`} ends={["Guessing (1 in 4)", "Certain"]} value={confs[k()]} onChange={(c) => setConfs(k(), c)} />
        </Show>
        <div data-study-actions>
          <Show when={step() > 0}>
            <Button variant="neutral" size="large" onClick={() => go(step() - 1)}>Back</Button>
          </Show>
          <Show
            when={onEffort()}
            fallback={<Button variant="submit" size="large" disabled={answers[k()] === undefined || confs[k()] === undefined} onClick={() => go(step() + 1)}>Continue</Button>}
          >
            <Button
              variant="submit"
              size="large"
              disabled={paas() === undefined || timing() === undefined || items().some((_, i) => answers[i] === undefined || confs[i] === undefined)}
              onClick={() =>
                act({ type: "understanding", answers: items().map((_, i) => answers[i]), confidences: items().map((_, i) => confs[i]), paas: paas(), pauseTiming: timing(), itemMs: itemMs.map(Math.round), answerChanges: changes })
              }
            >
              Next
            </Button>
          </Show>
        </div>
      </Card>
    </Show>
  )
}

function PostSurvey() {
  const [choice, setChoice] = createSignal<"END" | "PAUSE">()
  const [strength, setStrength] = createSignal<number>()
  const [comment, setComment] = createSignal("")
  const [statements, setStatements] = createStore<Record<"END" | "PAUSE", Partial<Record<PostKey, number>>>>({ END: {}, PAUSE: {} })
  const rated = () => (["END", "PAUSE"] as const).every((st) => POST_STATEMENTS.every((it) => statements[st][it.key] !== undefined))
  // Half the participants see the two the other way round, fixed by their ID.
  const flip = [...view()!.participantId].reduce((n, c) => n + c.charCodeAt(0), 0) % 2 === 1
  const shown = flip ? [...STYLES].reverse() : STYLES
  const submit = () => {
    const first = choice()!
    act({
      type: "postsurvey",
      ranking: [first, first === "END" ? "PAUSE" : "END"],
      strength: strength()!,
      shown: shown.map((s) => s.value),
      comment: comment().trim() || undefined,
      statements: { END: { ...statements.END }, PAUSE: { ...statements.PAUSE } },
    })
  }
  return (
    <Card step="Final questions" title="Your preference">
      <Show when={view()!.timeUp}>
        <p data-study-lead>You've reached the end of the time for this study. Thank you, just a few final questions.</p>
      </Show>
      <div data-study-field>
        <div data-study-label>You worked with the agent in two ways. Which did you prefer?</div>
        <div data-study-prefs>
          <For each={shown}>
            {(s) => (
              <button type="button" data-study-pref data-picked={choice() === s.value} onClick={() => setChoice(s.value as "END" | "PAUSE")}>
                <span data-study-pref-title><span data-study-radio />{s.title}</span>
                <Timeline review={s.value as "END" | "PAUSE"} />
                <span data-study-pref-desc>{s.label}</span>
              </button>
            )}
          </For>
        </div>
      </div>
      <div data-study-field data-study-dim={choice() === undefined}>
        <div data-study-label>How strongly do you prefer it?</div>
        <div data-study-scale>
          <For each={STRENGTHS}>
            {(label, i) => (
              <button type="button" disabled={choice() === undefined} data-picked={strength() === i() + 1} onClick={() => setStrength(i() + 1)}>
                {label}
              </button>
            )}
          </For>
        </div>
      </div>
      <For each={shown}>
        {(st) => (
          <section data-study-panel>
            <div data-study-step>{st.title}</div>
            <For each={POST_STATEMENTS}>
              {(it) => (
                <Scale
                  label={it.label}
                  values={[1, 2, 3, 4, 5, 6, 7]}
                  ends={["Strongly disagree", "Strongly agree"]}
                  value={statements[st.value as "END" | "PAUSE"][it.key]}
                  onChange={(n) => setStatements(st.value as "END" | "PAUSE", it.key, n)}
                />
              )}
            </For>
          </section>
        )}
      </For>
      <div data-study-field>
        <div data-study-label>Anything you'd like to add? (optional)</div>
        <textarea data-study-textarea rows={4} maxLength={2000} value={comment()} onInput={(e) => setComment(e.currentTarget.value)} />
      </div>
      <div data-study-actions>
        <Button variant="submit" size="large" disabled={busy() || choice() === undefined || strength() === undefined || !rated()} onClick={submit}>
          Submit
        </Button>
      </div>
    </Card>
  )
}

// What the debrief reveals: the hidden script, the varied pause, the planted bugs.
const REVEALED = [
  {
    title: "The agent followed a script",
    text: "The model was real, but the study told it how to split each feature and which design decisions to make. We wrote the plan you approved.",
  },
  {
    title: "The pause varied",
    text: "The agent stopped after a key decision, after another step, or only at the end. We compare how well people understand the code in each case.",
  },
  { title: "Some features had a bug", text: "The agent made a wrong design decision on purpose. The tests did not catch it." },
] as const

function Debrief(props: { onDone: () => void }) {
  return (
    <Card title="Thank you for taking part">
      <p>Some things we could not tell you before:</p>
      <div data-study-tiles>
        <For each={REVEALED}>
          {(r) => (
            <div>
              <b>{r.title}</b>
              <span>{r.text}</span>
            </div>
          )}
        </For>
      </div>
      <div data-study-idrow>
        <span>Participant ID</span>
        <code data-study-id>{view()!.participantId}</code>
      </div>
      <p data-study-small>
        <Show when={view()!.prolific} fallback={
          <>
            Your data is stored under this ID only, not under your name. Keep it if you want to ask questions or have your data
            deleted: <Contact />.
          </>
        }>
          Your data is stored under this ID, not under your name. Keep it if you want to ask questions or have your data
          deleted: send us a message on Prolific.
        </Show>
      </p>
      <div data-study-actions>
        <Show when={view()!.completionUrl}>
          <span data-study-actions-note>This also records that you completed the study.</span>
        </Show>
        <Button variant="submit" size="large" disabled={busy()} onClick={() => finish().then(props.onDone)}>
          {!view()!.completionUrl ? "Finish" : view()!.prolific ? "Finish and return to Prolific →" : "Finish and go to compensation →"}
        </Button>
      </div>
    </Card>
  )
}

export function StudyPage() {
  const [done, setDone] = createSignal(false)
  return (
    <Switch>
      <Match when={done() || view()!.phase === "finished"}>
        <Card title="Thank you">
          <Show when={view()!.demo} fallback={
            <Show when={view()!.earlier && view()!.completionUrl} fallback={<p>You can close this window.</p>}>
              {/* Finished in an earlier run of the pod, but the platform never recorded it: hand out its link again. */}
              <p>You finished this study earlier, and your answers are saved. Continue to record that you have finished.</p>
              <div data-study-actions>
                <Button variant="submit" size="large" onClick={() => location.assign(view()!.completionUrl!)}>Continue</Button>
              </div>
            </Show>
          }>
            <p>This is a demo. A fresh session with a new participant ID is ready.</p>
            <div data-study-actions>
              <Button variant="submit" size="large" onClick={() => window.location.assign("/")}>Start again</Button>
            </div>
          </Show>
        </Card>
      </Match>
      <Match when={view()!.phase === "abandoned" && view()!.withdrawn}>
        <Card title="You have ended the study">
          <p>
            Thank you for your time. What you did so far is kept under your participant ID, <code>{view()!.participantId}</code>.
            If you want it deleted, or have questions, <WriteToUs /> and give that ID.
          </p>
          <Show when={view()!.withdrawUrl} fallback={
            <p>For your compensation for the time you took part, <WriteToUs /> with that ID. You can close this window.</p>
          }>
            <Show when={view()!.prolific} fallback={
              <p>You are compensated for the time you took part. Please click Continue: it opens the form for your compensation.</p>
            }>
              <p>
                You are paid for the time you took part. Please click Continue: it takes you back to Prolific. If Prolific asks
                you to return your submission, please do; we pay you with a bonus payment.
              </p>
            </Show>
            <div data-study-actions>
              <Button variant="submit" size="large" onClick={() => location.assign(view()!.withdrawUrl!)}>Continue</Button>
            </div>
          </Show>
        </Card>
      </Match>
      <Match when={view()!.phase === "abandoned"}>
        <Card title="This session has ended">
          <Show when={view()!.earlier} fallback={
            <p>
              There was no activity for a long time, or the session reached its time limit, so it was closed. Thank you
              for your time. For your compensation for the time you took part, or if you have questions,{" "}
              <WriteToUs /> and give your participant ID, <code>{view()!.participantId}</code>.
            </p>
          }>
            {/* Ended in an earlier run of the pod: by then the participant knows some of the stories. */}
            <p>
              Your session ended earlier and cannot be continued, because you have already seen some of the tasks. Thank
              you for your time. For your compensation for the time you took part, or if you have questions,{" "}
              <WriteToUs /> and give your participant ID, <code>{view()!.participantId}</code>.
            </p>
          </Show>
        </Card>
      </Match>
      <Match when={view()!.phase === "intro"}><Intro /></Match>
      <Match when={view()!.phase === "ready"}><Ready /></Match>
      <Match when={view()!.phase === "presurvey"}><PreSurvey /></Match>
      <Match when={view()!.phase === "understanding"}><Quiz /></Match>
      <Match when={view()!.phase === "postsurvey"}><PostSurvey /></Match>
      <Match when={view()!.phase === "debrief"}><Debrief onDone={() => setDone(true)} /></Match>
    </Switch>
  )
}
