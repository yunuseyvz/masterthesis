// Prints what the code does in the flaw scenario (flawCheck in trial.json): the Correct or the Flawed outcome there.
import { STATUS_CODES } from "node:http";

// Any other status in the options' form ("404: not found"); "?" (not graded) when it has no name.
const statusText = (status: number) => (STATUS_CODES[status] ? `${status}: ${STATUS_CODES[status]!.toLowerCase()}` : `? it answers ${status}`);

// A module of the agent's code, or an empty one if it is missing: then only the items that use it fail.
const optional = <T,>(m: Promise<T>): Promise<T> => m.catch(() => ({}) as T);
const { AppError, NotFoundError, OutOfStockError } = await optional(import("./src/lib/errors.ts"));
const { checkout } = await optional(import("./src/lib/inventory/checkout.ts"));
const { reserveStock, stockOf } = await optional(import("./src/lib/inventory/inventory.ts"));
const { createStockStore } = await optional(import("./src/lib/inventory/types.ts"));

// flaw (step 2): ordering an item that has just sold out
const check = () => {
  const store = createStockStore([{ productId: "mug", stock: 2 }]);
  reserveStock(store, "mug", 2);
  try {
    reserveStock(store, "mug", 1);
    return "The mug is reserved anyway";
  } catch (err) {
    return err instanceof OutOfStockError ? "Told the mug is out of stock (409)" : err instanceof NotFoundError ? "Told the mug does not exist (404)" : "Told there was a server error (500)";
  }
};
try {
  console.log(await check());
} catch {
  console.log("? it throws");
}
