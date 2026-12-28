import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");

function tokens(after: string): Record<string, string> {
  const start = css.indexOf("{", css.indexOf(after)) + 1;
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
}

const light = tokens("\n:root {");
const dark = tokens('\n[data-theme="dark"] {');
const system = tokens(":root:not([data-theme]) {");

function contrast(a: string, b: string): number {
  const luminance = (hex: string) =>
    [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

it("gives the system dark theme the same values as the chosen one", () => {
  expect(system).toEqual(dark);
  expect(Object.keys(light)).toEqual(Object.keys(dark));
});

it.each([
  ["light", light],
  ["dark", dark],
])("meets WCAG AA in the %s theme", (_name, t) => {
  const surfaces = ["canvas", "panel", "subtle", "selected"];
  const pairs = [
    ...surfaces.flatMap((s) => [["text", s], ["muted", s]]),
    ...["success", "warning", "danger", "neutral"].flatMap((tone) => [[tone, `${tone}-bg`]]),
    ...["canvas", "selected"].map((s) => ["danger", s]),
    ["on-primary", "primary"],
    ["on-primary", "primary-hover"],
    ["on-strong", "strong"],
    ["on-strong", "strong-hover"],
  ];
  for (const [front, back] of pairs) {
    expect(contrast(t[front], t[back]), `${front} on ${back}`).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrast(t["control-line"], t.canvas), "control border").toBeGreaterThanOrEqual(3);
});
