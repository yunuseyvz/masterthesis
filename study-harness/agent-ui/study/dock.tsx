import { For, Match, Show, Switch, createSignal } from "solid-js"
import { Button } from "@opencode/ui/button"
import { DockPrompt } from "@opencode/session-ui/dock-prompt"
import { act, busy, view } from "./store"
import { notePracticeFiles, practiceTasksDone } from "./tour"

// Ctrl+` is opencode's terminal shortcut, which participants would not know.
function openTerminal() {
  const target = document.activeElement ?? document.body
  target.dispatchEvent(new KeyboardEvent("keydown", { key: "`", code: "Backquote", ctrlKey: true, bubbles: true, cancelable: true }))
}

function openFiles() {
  notePracticeFiles()
  const click = (label: string) => document.querySelector<HTMLElement>(`button[aria-label="${label}"]`)?.click()
  if (!document.querySelector('[data-component="session-review-v2"]')) click("Toggle review")
  // The panel renders its buttons on the next frame after it opens.
  requestAnimationFrame(() => requestAnimationFrame(() => click("Open file")))
}

function ToolButtons() {
  return (
    <div style={{ display: "flex", gap: "4px" }} data-study-tour="tools">
      <Button variant="ghost" size="large" onClick={openFiles}>
        Files
      </Button>
      <Button variant="ghost" size="large" onClick={openTerminal}>
        Terminal (Ctrl+`)
      </Button>
    </div>
  )
}

function Option(props: { label: string; picked: boolean; onClick: () => void }) {
  return (
    <button type="button" data-slot="question-option" data-picked={props.picked} role="radio" aria-checked={props.picked} onClick={props.onClick}>
      <span data-slot="question-option-check" aria-hidden="true">
        <span data-slot="question-option-box" data-type="radio" data-picked={props.picked}>
          <span data-slot="question-option-radio-dot" />
        </span>
      </span>
      <span data-slot="question-option-main">
        <span data-slot="option-label">
          <bdi>{props.label}</bdi>
        </span>
      </span>
    </button>
  )
}

function Prompt(props: { title: string; text: string; hint?: string; children?: any; footer: any }) {
  return (
    <div data-component="session-question-dock" data-study-dock>
      <DockPrompt
        kind="question"
        header={
          <>
            <div data-slot="question-header-top">
              <div data-slot="question-header-title">
                <bdi>{props.title}</bdi>
              </div>
            </div>
            <div data-slot="question-details">
              <div data-slot="question-text">
                <bdi>{props.text}</bdi>
              </div>
              <Show when={props.hint}>
                <div data-slot="question-hint">{props.hint}</div>
              </Show>
            </div>
          </>
        }
        footer={props.footer}
      >
        {props.children ?? <div />}
      </DockPrompt>
    </div>
  )
}

export function StudyDock() {
  const [probe, setProbe] = createSignal<number | undefined>()
  const v = () => view()!
  // The practice's first review waits until the participant has tried the tools (tour.tsx).
  const locked = () => v().practice && !practiceTasksDone()
  // The pause question comes first: Accept and Reject unlock once it is answered.
  const canDecide = () => !locked() && probe() !== undefined
  const decide = (decision: "accept" | "reject") => {
    const answer = probe()
    if (answer === undefined) return
    void act({ type: "stage1", probeAnswer: answer, decision }).then(() => setProbe(undefined))
  }

  return (
    <Switch>
      <Match when={v().phase === "working" || busy()}>
        <div data-study-working>
          <span data-study-spinner />
          The agent is working…
        </div>
      </Match>

      <Match when={v().phase === "plan"}>
        <Prompt
          title="Approve the plan?"
          text="The agent has answered your request with a plan. Read it above, then let the agent start."
          footer={
            <>
              <div />
              <div data-slot="question-footer-actions">
                <Button variant="submit" size="large" data-study-tour="approve" onClick={() => act({ type: "approvePlan" })}>
                  Approve plan
                </Button>
              </div>
            </>
          }
        />
      </Match>

      <Match when={v().phase === "stage1"}>
        <Prompt
          title={v().finished ? "The agent has finished" : "The agent paused for your review"}
          text={v().probe?.question ?? ""}
          // Only in the practice: from the first measured feature on, people know where to look.
          hint={v().practice ? "Review what it wrote (the changes view at the top right, Files, the terminal) and answer; you can run the code to check. Then decide." : undefined}
          footer={
            <>
              <ToolButtons />
              <div
                data-slot="question-footer-actions"
                data-study-tour="decide"
                title={locked() ? "First try the tools once (practice only)" : probe() === undefined ? "Answer the question first" : undefined}
              >
                <Button variant="neutral" size="large" disabled={!canDecide()} onClick={() => decide("reject")}>
                  Reject
                </Button>
                <Button variant="submit" size="large" disabled={!canDecide()} onClick={() => decide("accept")}>
                  Accept
                </Button>
              </div>
            </>
          }
        >
          <div data-slot="question-options" role="radiogroup" data-study-tour="question">
            <For each={[...(v().probe?.options ?? []), "I don't know"]}>
              {(label, i) => {
                const value = () => (i() === v().probe!.options.length ? -1 : i())
                return <Option label={label} picked={probe() === value()} onClick={() => setProbe(value())} />
              }}
            </For>
          </div>
        </Prompt>
      </Match>

      <Match when={v().phase === "feedback"}>
        <div data-study-working>Answer the agent in the message box below: tell it what to change.</div>
      </Match>

      <Match when={v().phase === "reviewing"}>
        <Prompt
          title="The feature is finished"
          text="Look over the finished code for as long as you like. When you're done, mark the review finished. Your access to the code ends there."
          footer={
            <>
              <ToolButtons />
              <div data-slot="question-footer-actions">
                <Button variant="submit" size="large" onClick={() => act({ type: "reviewed" })}>
                  I've finished reviewing
                </Button>
              </div>
            </>
          }
        />
      </Match>
    </Switch>
  )
}
