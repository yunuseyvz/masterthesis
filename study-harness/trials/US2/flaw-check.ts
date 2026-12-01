// Prints what the code does in the flaw scenario (flawCheck in trial.json): the Correct or the Flawed outcome there.
import { STATUS_CODES } from "node:http";

// Any other status in the options' form ("404: not found"); "?" (not graded) when it has no name.
const statusText = (status: number) => (STATUS_CODES[status] ? `${status}: ${STATUS_CODES[status]!.toLowerCase()}` : `? it answers ${status}`);

// A module of the agent's code, or an empty one if it is missing: then only the items that use it fail.
const optional = <T,>(m: Promise<T>): Promise<T> => m.catch(() => ({}) as T);
const { createAccountStore, getAccount } = await optional(import("./src/lib/accounts.ts"));
const { fakeClock } = await optional(import("./src/lib/clock.ts"));
const { applyPayment, parsePaymentEvent } = await optional(import("./src/lib/payments/handlers.ts"));
const { processEventOnce } = await optional(import("./src/lib/payments/once.ts"));

// The event log's factory: in src/lib/db.ts as the outline says, or next to the payment types.
async function eventLogFactory(): Promise<(clock: unknown) => any> {
  for (const p of ["./src/lib/db.ts", "./src/lib/payments/types.ts", "./src/lib/payments/event-log.ts", "./src/lib/payments/eventLog.ts"]) {
    const m = await import(p).catch(() => ({}));
    if (typeof (m as { createEventLog?: unknown }).createEventLog === "function") return (m as { createEventLog: (c: unknown) => any }).createEventLog;
  }
  return () => { throw new Error("no createEventLog"); };
}
const createEventLog = await eventLogFactory();

// An account store whose lookups fail with a non-AppError (a temporary failure) while `down` is set.
function flakyAccounts() {
  const real = createAccountStore([{ id: "a", name: "A", balanceCents: 0 }]);
  const state = { down: true };
  const accounts = { accounts: { get: (id: string) => { if (state.down) throw new Error("database unavailable"); return real.accounts.get(id); } } } as unknown as ReturnType<typeof createAccountStore>;
  return { accounts, real, state };
}
const event = { id: "e", type: "payment.succeeded" as const, accountId: "a", amount: "1.00" };
const delivery = (body: unknown) => new Request("http://localhost/api/payments", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

// flaw (step 2): the conversion to cents
const check = () => {
  const accounts = createAccountStore([{ id: "a", name: "A", balanceCents: 0 }]);
  ["0.29", "4.35", "1.15"].forEach((amount, i) => applyPayment({ accounts }, { id: `e${i}`, type: "payment.succeeded", accountId: "a", amount }));
  return String(getAccount(accounts, "a").balanceCents);
};
try {
  console.log(await check());
} catch {
  console.log("? it throws");
}
