import { describe, expect, it } from "vitest";
import { orderOf, type OrderCall } from "./unscripted-order.js";

const call = (index: number, finish: string | null = "tool_calls", tools: unknown[] = [{}]): OrderCall => ({ index, finish, tools, main: true });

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
});
