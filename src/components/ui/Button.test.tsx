// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { Button } from "./Button";

afterEach(cleanup);

it("sends once on a double click, and again on a later click", async () => {
  const onClick = vi.fn();
  render(
    <Button loading={false} onClick={onClick}>
      Accept
    </Button>,
  );
  await userEvent.dblClick(screen.getByRole("button"));
  expect(onClick).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole("button"));
  expect(onClick).toHaveBeenCalledTimes(2);
});

it("submits a form once on a double click", async () => {
  const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
  render(
    <form onSubmit={onSubmit}>
      <Button type="submit" loading={false}>
        Save
      </Button>
    </form>,
  );
  await userEvent.dblClick(screen.getByRole("button"));
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

it("counts every click on a button that sends nothing", async () => {
  const onClick = vi.fn();
  render(<Button onClick={onClick}>Zoom in</Button>);
  await userEvent.dblClick(screen.getByRole("button"));
  expect(onClick).toHaveBeenCalledTimes(2);
});
