import { after } from "next/server";

/** Runs after the answer has gone (Next's `after`); outside a request (unit tests), on the next tick. */
export function later(task: () => Promise<unknown>) {
  try {
    after(task);
  } catch {
    setTimeout(() => void task().catch(() => undefined), 0);
  }
}
