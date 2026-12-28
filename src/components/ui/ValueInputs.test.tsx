// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { MoneyInput } from "./ValueInputs";

afterEach(cleanup);

function Example({ initial = null }: { initial?: number | null }) {
  const [value, setValue] = useState<number | null>(initial);
  return (
    <>
      <MoneyInput label="Amount" value={value} onValueChange={setValue} />
      <output>{String(value)}</output>
    </>
  );
}

it("gives piastres and tidies the text on blur", async () => {
  render(<Example />);
  await userEvent.type(screen.getByLabelText("Amount"), "14500.5");
  expect(screen.getByRole("status").textContent).toBe("1450050");
  await userEvent.tab();
  expect(screen.getByLabelText<HTMLInputElement>("Amount").value).toBe("14,500.50");
});

it("keeps bad text on screen and explains it", async () => {
  render(<Example initial={100} />);
  const input = screen.getByLabelText<HTMLInputElement>("Amount");
  await userEvent.clear(input);
  await userEvent.type(input, "12x");
  await userEvent.tab();
  expect(input.value).toBe("12x");
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByRole("status").textContent).toBe("null");
});
