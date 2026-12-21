import { chapterParagraphs, locationForOffset, type ReaderChapter, type ReaderLocation, type ReaderParagraph } from "./readerCore";

type Anchor = Pick<ReaderLocation, "paragraphIndex" | "characterOffset">;

export function chapterWindow(chapters: ReaderChapter[], index: number) {
  const start = Math.max(0, index - 1);
  return chapters.slice(start, index + 2).map((chapter, offset) => ({ chapter, index: start + offset }));
}

export function chapterOffsets(chapters: ReaderChapter[]) {
  const offsets = [0];
  for (const chapter of chapters) offsets.push(offsets[offsets.length - 1] + chapter.characterCount);
  return offsets;
}

export function textOffset(paragraphs: ReaderParagraph[], anchor: Anchor) {
  return paragraphs.length ? paragraphs[anchor.paragraphIndex].start + anchor.characterOffset : 0;
}

export function positionAtFraction(content: string, chapters: ReaderChapter[], offsets: number[], fraction: number) {
  const target = Math.floor(offsets[chapters.length] * fraction);
  const index = firstMatching(chapters.length, i => offsets[i + 1] > target);
  const offset = target - offsets[index];
  const chapter = chapters[index];
  return { chapterId: chapter.id, ...locationForOffset(chapterParagraphs(content, chapter), offset) };
}

// Paragraphs may span columns. Search the actual fragments in reading order.
export function firstMatching(length: number, matches: (index: number) => boolean) {
  let low = 0, high = length - 1;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (matches(mid)) high = mid;
    else low = mid + 1;
  }
  return low;
}

export function characterRect(paragraph: Element, offset: number) {
  const text = paragraph.firstChild!;
  const range = document.createRange();
  range.setStart(text, offset);
  range.setEnd(text, Math.min(offset + 1, text.textContent!.length));
  return range.getBoundingClientRect();
}

export function visibleAnchor(root: Element, axis: "right" | "bottom", edge: number): Anchor {
  const items = root.getElementsByTagName("p");
  const index = firstMatching(items.length, i => items[i].getBoundingClientRect()[axis] > edge);
  const paragraph = items[index];
  const characterOffset = firstMatching(paragraph.textContent!.length, i => characterRect(paragraph, i)[axis] > edge);
  return { paragraphIndex: Number(paragraph.getAttribute("data-reader-paragraph")), characterOffset };
}

export function pageForAnchor(flow: HTMLElement, anchor: Anchor, stride: number) {
  if (anchor.paragraphIndex === 0 && anchor.characterOffset === 0) return 0;
  const paragraph = flow.querySelector(`[data-reader-paragraph="${anchor.paragraphIndex}"]`)!;
  return Math.floor((characterRect(paragraph, anchor.characterOffset).left - flow.getBoundingClientRect().left) / stride);
}

// Leave room for two readable lines of at least 24 full-width characters
// plus the gutter and outer margins.
export function pageColumns(width: number, fontSize: number) {
  return width >= Math.max(960, fontSize * 56) ? 2 : 1;
}

export function spreadPages(index: number, columns: number, total: number) {
  const first = index * columns + 1;
  return { first, last: Math.min(first + columns - 1, total) };
}

export function pageRange(index: number, columns: number, total: number) {
  const { first, last } = spreadPages(index, columns, total);
  return first === last ? String(first) : `${first}–${last}`;
}

export function countTextPages(flow: HTMLElement, stride: number, columns: number) {
  // scrollWidth includes the unused right column on a one-page chapter.
  const fragments = flow.lastElementChild!.getClientRects();
  const end = fragments[fragments.length - 1].left - flow.getBoundingClientRect().left;
  return Math.round(end * columns / stride) + 1;
}
