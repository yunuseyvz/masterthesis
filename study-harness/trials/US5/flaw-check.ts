// Prints what the code does in the flaw scenario (flawCheck in trial.json): the Correct or the Flawed outcome there.

// A module of the agent's code, or an empty one if it is missing: then only the items that use it fail.
const optional = <T,>(m: Promise<T>): Promise<T> => m.catch(() => ({}) as T);
const { fakeClock } = await optional(import("./src/lib/clock.ts"));
const { createLimiter } = await optional(import("./src/lib/ratelimit/limiter.ts"));

// flaw (step 3): retrying while limited
const check = () => {
  const clock = fakeClock(0);
  const limiter = createLimiter(clock, { limit: 3, windowMs: 1000 });
  for (let i = 0; i < 3; i++) limiter.check("c");
  for (let t = 100; t <= 3000; t += 100) {
    clock.advance(100);
    if (limiter.check("c").allowed) return t === 1000 ? "Once its oldest accepted request leaves the window" : t === 100 ? "On its very next request" : `? ${t}`;
  }
  return "Only after it has stopped retrying for a full window";
};
try {
  console.log(await check());
} catch {
  console.log("? it throws");
}
