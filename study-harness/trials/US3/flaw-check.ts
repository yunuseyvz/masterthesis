// Prints what the code does in the flaw scenario (flawCheck in trial.json): the Correct or the Flawed outcome there.

// A module of the agent's code, or an empty one if it is missing: then only the items that use it fail.
const optional = <T,>(m: Promise<T>): Promise<T> => m.catch(() => ({}) as T);
const { LimitExceededError, ValidationError } = await optional(import("./src/lib/errors.ts"));
const { resolveSellerConfig } = await optional(import("./src/lib/sellers/config.ts"));
const { withinLimit } = await optional(import("./src/lib/sellers/limits.ts"));
const { SHOP_DEFAULTS } = await optional(import("./src/lib/sellers/types.ts"));

const seller = (overrides: unknown) => ({ id: "t", name: "T", overrides }) as never;
// Runs withinLimit and describes what happened, with the texts of `ran` and the error cases.
async function attempt(overrides: unknown, name: string, used: number, amount: number, ran: string): Promise<string> {
  let called = false;
  try {
    await withinLimit(seller(overrides), name as never, used, () => { called = true; }, amount);
    return called ? ran : "? nothing ran, but no error";
  } catch (err) {
    if (err instanceof LimitExceededError && !called) return "rejected 429";
    if (err instanceof ValidationError) return "rejected 400";
    return err instanceof TypeError ? "TypeError" : "? it throws";
  }
}

// flaw (step 3): a bulk import that does not fit
const check = async () => {
  const r = await attempt({}, "maxProducts", 98, 5, "The import runs and all 5 are added");
  return { "rejected 429": "The import is rejected (429)", "rejected 400": "The import is rejected as invalid (400)", TypeError: "The import fails with a TypeError" }[r] ?? r;
};
try {
  console.log(await check());
} catch {
  console.log("? it throws");
}
