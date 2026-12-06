import { describe, expect, it } from "vitest";
import { orderOf, windowOf, type OrderCall, type WritePoint } from "./unscripted-order.js";

const call = (index: number, finish: string | null = "tool_calls", tools: unknown[] = [{}]): OrderCall => ({ index, finish, tools, main: true });
const point = (snapshot: number | null, time: number | null, index: number | null): WritePoint => ({ snapshot, time, call: index });

describe("unscripted order", () => {
  it("places the decision before, after or together with the dependent code", () => {
    expect(orderOf(2, 5, [call(2), call(3), call(4), call(5)])).toBe("later_call_same_turn");
    expect(orderOf(5, 2, [call(2), call(5)])).toBe("dependent_before_decision");
    expect(orderOf(2, 2, [call(2)])).toBe("same_call");
    expect(orderOf(null, 2, [call(2)])).toBe("no_decision_code");
    expect(orderOf(2, null, [call(2)])).toBe("no_dependent_code");
  });

  it("counts a turn end between the two as a natural stop", () => {
    expect(orderOf(2, 5, [call(2), call(3, "stop", []), call(4), call(5)])).toBe("after_natural_stop");
    // a stop in a side conversation is not the agent stopping its work
    expect(orderOf(2, 4, [call(2), { ...call(3, "stop", []), main: false }, call(4)])).toBe("later_call_same_turn");
  });

  it("measures the window from the decision write to the dependent write", () => {
    expect(windowOf(point(2, 1000, 5), point(3, 6000, 6))).toEqual({ seconds: 5, calls: 1, resolution: "snapshots" });
    // two writes in one response: one snapshot cannot separate them
    expect(windowOf(point(2, 1000, 5), point(2, 1000, 5))).toEqual({ seconds: null, calls: 0, resolution: "same_snapshot" });
    expect(windowOf(point(2, 1000, 5), point(3, 2500, 5))).toEqual({ seconds: 1.5, calls: 0, resolution: "snapshots" });
    expect(windowOf(point(null, null, null), point(3, 6000, 6))).toEqual({ seconds: null, calls: null, resolution: "missing" });
    // the behaviour can become final only after the dependent code was written
    expect(windowOf(point(5, 7000, 8), point(2, 3000, 6)).seconds).toBe(-4);
  });
});
