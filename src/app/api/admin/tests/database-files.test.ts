import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { deleteFiles, openFile, privateUrl, saveBytes } from "@/server/files";
import { fileBytes } from "@/server/schema";
import { url, useRealApi } from "./browser";

describe.skipIf(!url)("files in the database, for a host without a disk", () => {
  useRealApi();
  beforeEach(() => void vi.stubEnv("FILES_IN_DATABASE", "true"));

  it("keeps, opens and deletes a private file", async () => {
    const file = await saveBytes(db(), new Uint8Array([1, 2, 3]), { name: "a.pdf", type: "application/pdf", isPublic: false });
    const link = new URL(privateUrl(file), "http://crm.test");
    expect([...new Uint8Array(await (await openFile(file.id, link.searchParams)).arrayBuffer())]).toEqual([1, 2, 3]);
    await deleteFiles(db(), [file.id]);
    expect(await db().select().from(fileBytes).where(eq(fileBytes.id, file.id))).toEqual([]);
    vi.stubEnv("FILES_IN_DATABASE", "");
  });
});
