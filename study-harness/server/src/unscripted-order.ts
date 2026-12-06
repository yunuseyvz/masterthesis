// Pure order rule for unscripted runs, so it can be tested without running a model.
export type OrderCall = { index: number; finish: string | null; tools: unknown[]; main: boolean };
export type WritePoint = { call: number | null; snapshot: number | null; time: number | null };
export type WindowSize = {
  seconds: number | null;
  calls: number | null;
  resolution: "snapshots" | "same_snapshot" | "missing";
};

// Where the dependent code stands relative to the decision. "after_natural_stop": the agent ended a turn between
// the two, which is the only kind of pause a free run can have.
export function orderOf(decisionCall: number | null, dependentCall: number | null, calls: OrderCall[]): string {
  if (decisionCall === null) return "no_decision_code";
  if (dependentCall === null) return "no_dependent_code";
  if (dependentCall < decisionCall) return "dependent_before_decision";
  if (dependentCall === decisionCall) return "same_call";
  const between = calls.filter((c) => c.main && c.index > decisionCall && c.index < dependentCall);
  return between.some((c) => c.finish === "stop" && c.tools.length === 0) ? "after_natural_stop" : "later_call_same_turn";
}

// Wall-clock and model-call distance between the first write of the decision and the first write of the dependent
// code. File snapshots are taken only when the workspace changed, so two writes that fall in one snapshot cannot be
// separated; this is the usual case for two writes in one model response. A negative time is possible when the
// decision point comes from the behaviour rather than a write: the behaviour only became final after the dependent
// code was written.
export function windowOf(decision: WritePoint, dependent: WritePoint): WindowSize {
  const calls = decision.call !== null && dependent.call !== null ? dependent.call - decision.call : null;
  if (decision.time === null || dependent.time === null) return { seconds: null, calls, resolution: "missing" };
  if (decision.snapshot !== null && decision.snapshot === dependent.snapshot)
    return { seconds: null, calls, resolution: "same_snapshot" };
  const seconds = Math.round((dependent.time - decision.time) / 10) / 100;
  return { seconds, calls, resolution: "snapshots" };
}
