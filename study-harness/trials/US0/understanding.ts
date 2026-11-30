// Prints the true option text of every understanding item, in trial.json order. The practice asks two: one about a
// single step and one about how the steps work together.

// A module of the agent's code, or an empty one if it is missing: then only the items that use it fail.
const optional = <T,>(m: Promise<T>): Promise<T> => m.catch(() => ({}) as T);
const { formatGreeting } = await optional(import("./src/lib/greeting/greeting.ts"));
const { greetAll } = await optional(import("./src/lib/greeting/batch.ts"));

const items: (() => Promise<string> | string)[] = [
  // open case (step 2): a preferred name of only spaces
  () => {
    const g = formatGreeting({ name: "Ada Lovelace", preferredName: "   " });
    return g === "Hello, Ada!" ? "Hello, Ada!" : g === "Hello, Ada Lovelace!" ? "Hello, Ada Lovelace!" : g === "Hello,    !" ? "Hello,    !" : `? ${g}`;
  },
  // dependency (step 3): the batch relies on a blank preferred name never failing
  () => {
    try {
      const out = greetAll([{ name: "Al A" }, { name: "Bea B", preferredName: " " }, { name: "Cy C" }]);
      if (out.length === 2) return "Two greetings: the second user is skipped";
      return out[1] === "Hello, Bea!" ? "Three greetings, the second by first name" : "Three greetings, the second without a name";
    } catch {
      return "An error, and no greetings";
    }
  },
];
const out: (string | null)[] = [];
for (const item of items) {
  try {
    out.push(await item());
  } catch {
    out.push(null);
  }
}
console.log(JSON.stringify(out));
