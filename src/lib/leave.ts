type Go = () => void;
let guard: ((go: Go) => void) | null = null;

/** Set by `UnsavedGuard` while a form holds changes that are not saved. */
export const setLeaveGuard = (next: typeof guard) => {
  guard = next;
};

/** Every move to another page that is not a plain link goes through this, so it can ask first. */
export const leave = (go: Go) => (guard ? guard(go) : go());
