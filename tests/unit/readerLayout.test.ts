import { describe, expect, it } from "vitest";
import { chapterParagraphs, createChapterIndex } from "../../src/apps/reader/readerCore";
import { chapterOffsets, chapterWindow, firstMatching, pageColumns, pageRange, positionAtFraction, textOffset } from "../../src/apps/reader/readerLayout";

describe("reader layout", () => {
  const { content, chapters } = createChapterIndex("第一章 初见\n甲乙\n第二章 重逢\n丙丁戊己\n第三章 归途\n庚辛");
  const offsets = chapterOffsets(chapters);
  it("uses two columns only when the text fits the reading area", () => {
    expect(pageColumns(390, 18)).toBe(1);
    expect(pageColumns(1180, 18)).toBe(2);
    expect(pageColumns(1180, 26)).toBe(1);
    expect(pageColumns(1920, 26)).toBe(2);
  });
  it("lists consecutive pages once, including an odd final page", () => {
    expect([0, 1, 2].map(i => pageRange(i, 2, 5))).toEqual(["1–2", "3–4", "5"]);
    expect(pageRange(2, 1, 5)).toBe("3");
  });
  it("keeps neighboring chapters in reading order at both ends", () => {
    expect(chapterWindow(chapters, 0).map(x => x.index)).toEqual([0, 1]);
    expect(chapterWindow(chapters, 1).map(x => x.index)).toEqual([0, 1, 2]);
    expect(chapterWindow(chapters, 2).map(x => x.index)).toEqual([1, 2]);
  });
  it("seeks by chapter text lengths, including boundaries", () => {
    expect(positionAtFraction(content, chapters, offsets, 0)).toEqual({ chapterId: chapters[0].id, paragraphIndex: 0, characterOffset: 0 });
    expect(positionAtFraction(content, chapters, offsets, .25)).toEqual({ chapterId: chapters[1].id, paragraphIndex: 0, characterOffset: 0 });
    expect(positionAtFraction(content, chapters, offsets, .5)).toEqual({ chapterId: chapters[1].id, paragraphIndex: 0, characterOffset: 2 });
    expect(positionAtFraction(content, chapters, offsets, 1)).toEqual({ chapterId: chapters[2].id, paragraphIndex: 0, characterOffset: 2 });
  });
  it("uses the same character position for progress across layout changes", () => {
    const position = positionAtFraction(content, chapters, offsets, .5);
    const offset = textOffset(chapterParagraphs(content, chapters[1]), position);
    expect((offsets[1] + offset) / offsets[3]).toBe(.5);
  });
  it("finds the first character past a line or column boundary", () => {
    const lines = [0, 0, 0, 1, 1, 2];
    expect(firstMatching(lines.length, i => lines[i] >= 1)).toBe(3);
    expect(firstMatching(lines.length, i => lines[i] >= 0)).toBe(0);
    expect(firstMatching(lines.length, i => lines[i] >= 2)).toBe(5);
  });
});
