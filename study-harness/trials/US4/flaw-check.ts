// Prints what the code does in the flaw scenario (flawCheck in trial.json): the Correct or the Flawed outcome there.

// A module of the agent's code, or an empty one if it is missing: then only the items that use it fail.
const optional = <T,>(m: Promise<T>): Promise<T> => m.catch(() => ({}) as T);
const { ValidationError } = await optional(import("./src/lib/errors.ts"));
const { parseDurationMinutes } = await optional(import("./src/lib/refunds/duration.ts"));
const { generateBill } = await optional(import("./src/lib/refunds/bill.ts"));
const { DEFAULT_POLICY } = await optional(import("./src/lib/refunds/types.ts"));

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const PERIOD_END = 30 * DAY;
const bill = (outages: { startedAt: number; endedAt: number }[], policy = DEFAULT_POLICY) =>
  generateBill({ accountId: "a", periodStartMs: 0, periodEndMs: PERIOD_END, subtotalCents: 10_000, policy, outages: outages.map((o, i) => ({ id: `o${i}`, ...o })) });
const share = (refund: number) => ({ 0: "0", 500: "5", 1000: "10", 2500: "25" })[refund] ?? `? ${refund}`;

// flaw (step 3): an outage that began before the period
const check = () => {
  const s = share(bill([{ startedAt: -3 * DAY, endedAt: 60 * MIN }]).refundCents);
  return { 0: "Nothing", 5: "5% of the subtotal", 10: "10% of the subtotal", 25: "25% of the subtotal" }[s] ?? s;
};
try {
  console.log(await check());
} catch {
  console.log("? it throws");
}
