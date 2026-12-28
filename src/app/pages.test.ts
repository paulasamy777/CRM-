import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(process.cwd(), "src/app/(dashboard)");
const pages = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith("page.tsx"));
// These two hold no data.
const OPEN = ["no-access/page.tsx", "[...missing]/page.tsx"];

describe("dashboard pages", () => {
  it.each(pages.filter((page) => !OPEN.includes(page)))("%s checks a permission", (page) => {
    expect(readFileSync(join(root, page), "utf8")).toMatch(/await requirePermission\("[a-z.]+"\)/);
  });
});
