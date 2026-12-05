// Prints what the code does in the flaw scenario (flawCheck in trial.json): the Correct or the Flawed outcome there.

// A module of the agent's code, or an empty one if it is missing: then only the items that use it fail.
const optional = <T,>(m: Promise<T>): Promise<T> => m.catch(() => ({}) as T);
const { createCatalog } = await optional(import("./src/lib/catalog.ts"));
const { NotFoundError, ValidationError } = await optional(import("./src/lib/errors.ts"));
const { createOrder } = await optional(import("./src/lib/orders.ts"));
const { summarizeOrder } = await optional(import("./src/lib/pricing/order.ts"));
const { discountFor } = await optional(import("./src/lib/pricing/pricing.ts"));

const percent = (value: number) => ({ code: "C", kind: "percentage" as const, value });
const catalog = createCatalog([
  { productId: "mug", name: "Mug", priceCents: 1200 },
  { productId: "a", name: "A", priceCents: 333 },
  { productId: "b", name: "B", priceCents: 333 },
  { productId: "c", name: "C", priceCents: 333 },
]);
// Describes discountFor's answer, or "rejected" for a ValidationError.
function discount(amount: number, value: number): string {
  try {
    return String(discountFor(amount, percent(value)));
  } catch (err) {
    return err instanceof ValidationError ? "rejected" : "? it throws";
  }
}

// flaw (step 1): a 100 % coupon on an order
const check = () => {
  try {
    return String(summarizeOrder(catalog, createOrder("o", "acc", [{ productId: "mug", quantity: 2 }]), percent(100)).totalCents);
  } catch (err) {
    return err instanceof ValidationError ? "It is rejected as an invalid coupon" : "? it throws";
  }
};
try {
  console.log(await check());
} catch {
  console.log("? it throws");
}
