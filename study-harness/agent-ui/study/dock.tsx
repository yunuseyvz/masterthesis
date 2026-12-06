import { For, Match, Show, Switch, createSignal } from "solid-js"
import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { IconButton } from "@opencode/ui/icon-button"
import { Keybind } from "@opencode/ui/keybind"
import { Tooltip } from "@opencode/ui/tooltip"
import { DockPrompt } from "@opencode/session-ui/dock-prompt"
import { useCommand } from "@/shell/commands/command"
import { act, busy, view } from "./store"
import { notePracticeFiles, practiceTasksDone } from "./tour"

// opencode's own terminal command (Ctrl+`, which participants would not know): opens the terminal below the right
// panel and focuses it, or closes it.
const TERMINAL = "terminal.toggle"

// The phases in which the participant looks at the code, so the tools are offered.
const reviewing = () => view()?.phase === "stage1" || view()?.phase === "reviewing"

// The terminal toggle at the top right, next to opencode's review toggle (opencode.patch,
// session-header-actions.tsx), built like that one: pressed and with the filled icon while the terminal is open.
export function StudyTerminalToggle(props: { opened: boolean }) {
  const command = useCommand()

  return (
    <Show when={reviewing()}>
      <Tooltip
        class="shrink-0"
        placement="bottom"
        value={
          <>
            Toggle terminal
            <Keybind keys={command.keybindParts(TERMINAL)} variant="neutral" />
          </>
        }
      >
        <IconButton
          type="button"
          variant="ghost-muted"
          size="large"
          class="shrink-0"
          style={{
            "--v2-overlay-simple-overlay-hover": "var(--v2-background-bg-layer-01)",
            "--v2-overlay-simple-overlay-pressed": "var(--v2-background-bg-layer-02)",
          }}
          state={props.opened ? "pressed" : undefined}
          onClick={() => command.trigger(TERMINAL)}
          aria-label="Toggle terminal"
          aria-expanded={props.opened}
          icon={<Icon name={props.opened ? "terminal-active" : "terminal"} />}
        />
      </Tooltip>
    </Show>
  )
}

function openFiles() {
  notePracticeFiles()
  const click = (label: string) => document.querySelector<HTMLElement>(`button[aria-label="${label}"]`)?.click()
  if (!document.querySelector('[data-component="session-review-v2"]')) click("Toggle review")
  // The panel renders its buttons on the next frame after it opens.
  requestAnimationFrame(() => requestAnimationFrame(() => click("Open file")))
}

function ToolButtons() {
  const command = useCommand()

  return (
    <div style={{ display: "flex", gap: "4px" }} data-study-tour="tools">
      <Button variant="ghost" size="large" icon="folder" onClick={openFiles}>
        Files
      </Button>
      <Button variant="ghost" size="large" icon="terminal" onClick={() => command.trigger(TERMINAL)}>
        Terminal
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
