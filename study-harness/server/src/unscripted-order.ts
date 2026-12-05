// Pure order rule for unscripted runs, so it can be tested without running a model.
export type OrderCall = { index: number; finish: string | null; tools: unknown[]; main: boolean };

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
