// A copy whose text is made after the click (SE-03.3, CM-11.1): Safari takes only a write that begins
// while the click is handled.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { writeLaterTexts } from "./write-later-texts.ts";

class FakeClipboardItem {
  readonly files: Record<string, Promise<Blob>>;
  constructor(files: Record<string, Promise<Blob>>) {
    this.files = files;
  }
}

describe("a copy whose text comes later", () => {
  const writtenTexts: string[] = [];
  const write = vi.fn(async ([item]: FakeClipboardItem[]) => {
    writtenTexts.push(await (await item!.files["text/plain"]!).text());
  });
  beforeEach(() => {
    vi.stubGlobal("ClipboardItem", FakeClipboardItem);
    vi.stubGlobal("navigator", { clipboard: { write } });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    write.mockClear();
    writtenTexts.length = 0;
  });

  test("SE-03.3 the write begins at once and gets the text when it is there", async () => {
    const later = Promise.withResolvers<string | null>();
    const writing = writeLaterTexts({ "text/plain": later.promise });
    expect(write).toHaveBeenCalledTimes(1);
    later.resolve("Table users {}");
    expect(await writing).toBe(true);
    expect(writtenTexts).toEqual(["Table users {}"]);
  });

  test("CM-11.1 when there is nothing to copy nothing is written, and that is no refusal", async () => {
    expect(await writeLaterTexts({ "text/plain": Promise.resolve(null) })).toBe(false);
    expect(writtenTexts).toEqual([]);
  });

  test("SE-03.3 a browser that refuses is heard", async () => {
    write.mockRejectedValueOnce(new DOMException("No", "NotAllowedError"));
    await expect(writeLaterTexts({ "text/plain": Promise.resolve("a") })).rejects.toThrow("No");
  });
});
