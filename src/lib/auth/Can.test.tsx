// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { mockStaff } from "../api/mock/session";
import { Can } from "./Can";
import { SessionProvider } from "./SessionProvider";

it("shows an element only to people with the permission", () => {
  const [admin, staff] = mockStaff;
  const refund = <Can permission="payments.refund">Refund</Can>;
  const { rerender } = render(<SessionProvider session={staff}>{refund}</SessionProvider>);
  expect(screen.queryByText("Refund")).toBeNull();
  rerender(<SessionProvider session={admin}>{refund}</SessionProvider>);
  expect(screen.queryByText("Refund")).not.toBeNull();
});
