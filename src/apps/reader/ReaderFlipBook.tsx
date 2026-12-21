"use client";

import { forwardRef, useImperativeHandle, useMemo, useRef, type CSSProperties } from "react";
import PageFolio from "./PageFolio";
import HTMLFlipBook from "react-pageflip-enhanced";

import type { Direction, PageDrag } from "./readerGestures";

type Point = { x: number; y: number };
export type FlipControls = {
  turn: (direction: Direction) => void;
  fold: (direction: Direction, y: number) => PageDrag | null;
};

type FlipEngine = {
  getState: () => string;
  getFlipController: () => {
    fold: (position: Point) => void;
    do: (position: Point) => void;
    getCalculation: () => { getPosition: () => Point };
    animateFlippingTo: (start: Point, end: Point, commit: boolean) => void;
  };
  flipNext: (corner?: "top" | "bottom") => void;
  flipPrev: (corner?: "top" | "bottom") => void;
};

type ReaderFlipBookProps = {
  controls: React.Ref<FlipControls>;
  title: string;
  columns: number;
  textPages: number;
  chapterTitle: string;
  chapterId: string;
  paragraphs: Array<{ index: number; text: string }>;
  pageIndex: number;
  pageCount: number;
  totalProgress: number;
  pageWidth: number;
  pageHeight: number;
  flowPageWidth: number;
  pageGap: number;
  fontSize: number;
  lineHeight: number;
  nextChapter: {
    id: string;
    title: string;
    paragraphs: Array<{ index: number; text: string }>;
  } | null;
  onPageChange: (pageIndex: number) => void;
  onBoundaryPrevious: () => void;
  onBoundaryNext: () => void;
};

type FlipSlot =
  | { type: "page"; pageIndex: number }
  | { type: "nextChapter"; id: string; title: string; paragraphs: Array<{ index: number; text: string }> };

type PendingTurn = { type: "page"; pageIndex: number };

const FlipPage = forwardRef<HTMLDivElement, ReaderFlipBookProps & { targetPage: number; preview?: boolean }>(
  function FlipPage({ title, columns, textPages, chapterTitle, chapterId, paragraphs, totalProgress, flowPageWidth, pageGap, fontSize, lineHeight, targetPage, preview }, ref) {
    return <div className="reader-flip-sheet" ref={ref}>
      <article data-reader-chapter={chapterId} className="reader-page reader-flip-page" style={{ "--reader-font-size": `${fontSize}px`, lineHeight } as CSSProperties}>
        <header><span>{title}</span><span>{chapterTitle}</span></header>
        <div className="reader-page-viewport">
          <div className="reader-page-flow" style={{ columnCount: columns, columnGap: pageGap, transform: `translate3d(${-targetPage * (flowPageWidth + pageGap)}px, 0, 0)` }}>
            <h1>{chapterTitle}</h1>
            {paragraphs.map((paragraph) => <p key={paragraph.index} data-reader-paragraph={paragraph.index}>{paragraph.text}</p>)}
          </div>
        </div>
        {preview ? <footer /> : <PageFolio index={targetPage} columns={columns} total={textPages} progress={totalProgress} />}
      </article>
    </div>;
  },
);

export default function ReaderFlipBook(props: ReaderFlipBookProps) {
    const engineRef = useRef<FlipEngine | null>(null);
    const pendingTurnRef = useRef<PendingTurn | null>(null);
    const windowStart = Math.max(0, Math.min(props.pageIndex - 1, props.pageCount - 3));
    const hasNextChapterPreview = props.pageIndex === props.pageCount - 1 && props.nextChapter !== null;
    const pageWindow = useMemo<FlipSlot[]>(() => {
      const pages: FlipSlot[] = Array.from(
        { length: Math.min(3, props.pageCount) },
        (_, index) => ({ type: "page", pageIndex: windowStart + index }),
      );
      if (hasNextChapterPreview && props.nextChapter) {
        pages.push({ type: "nextChapter", ...props.nextChapter });
      }
      return pages;
    }, [hasNextChapterPreview, props.nextChapter, props.pageCount, windowStart]);
    const startPage = Math.max(0, pageWindow.findIndex((page) => page.type === "page" && page.pageIndex === props.pageIndex));
    const flipPages = useMemo(
      () => pageWindow.map((page, index) => page.type === "nextChapter"
        ? <FlipPage key={index} {...props} chapterId={page.id} chapterTitle={page.title} paragraphs={page.paragraphs} targetPage={0} preview/>
        : <FlipPage key={index} {...props} targetPage={page.pageIndex}/>),
      [pageWindow, props.columns, props.textPages, props.chapterTitle, props.chapterId, props.flowPageWidth, props.fontSize, props.lineHeight, props.pageCount, props.pageGap, props.paragraphs, props.title, props.totalProgress],
    );

    const turn = (direction: "next" | "previous") => {
      if (engineRef.current?.getState() !== "read") return;
      if (direction === "next") {
        if (props.pageIndex >= props.pageCount - 1 && !props.nextChapter) props.onBoundaryNext();
        else engineRef.current?.flipNext("bottom");
      } else if (props.pageIndex <= 0) {
        props.onBoundaryPrevious();
      } else {
        engineRef.current?.flipPrev("bottom");
      }
    };

    useImperativeHandle(props.controls, () => ({
      turn: (direction) => turn(direction === 1 ? "next" : "previous"),
      fold(direction, y) {
        const engine = engineRef.current;
        if (!engine || engine.getState() !== "read" || !pageWindow[startPage + direction]) return null;
        const controller = engine.getFlipController();
        const { pageWidth: width, pageHeight: height } = props;
        const corner = y < .5 ? 0 : height;
        controller.fold({ x: direction === 1 ? width - 2 : 2, y: corner === 0 ? 2 : height - 2 });
        return {
          move(progress, fingerY) {
            const lift = Math.sin(progress * Math.PI) * Math.min(height * .32, width * .4);
            controller.do({
              x: width * (1 - 2 * progress),
              y: corner + (corner === 0 ? 1 : -1) * (2 + lift * Math.abs(fingerY - corner / height)),
            });
          },
          release(commit) {
            const point = controller.getCalculation().getPosition();
            controller.animateFlippingTo(point, { x: commit ? -width : width, y: corner }, commit);
          },
        };
      },
    }));

    return <div className="reader-flip-book-shell" key={`${props.pageWidth}:${props.pageHeight}`}>
      <HTMLFlipBook
        key={`${windowStart}:${hasNextChapterPreview}`}
        className="reader-flip-book"
        style={{}}
        width={Math.max(1, props.pageWidth)}
        height={Math.max(1, props.pageHeight)}
        size="fixed"
        minWidth={Math.max(1, props.pageWidth)}
        maxWidth={Math.max(1, props.pageWidth)}
        minHeight={Math.max(1, props.pageHeight)}
        maxHeight={Math.max(1, props.pageHeight)}
        startPage={startPage}
        drawShadow
        flippingTime={460}
        usePortrait
        singlePage={false}
        startZIndex={1}
        autoSize
        maxShadowOpacity={0.28}
        showCover={false}
        mobileScrollSupport
        clickEventForward
        useMouseEvents={false}
        swipeDistance={24}
        showPageCorners={false}
        disableFlipByClick
        renderOnlyPageLengthChange={false}
        onInit={(event: { object?: FlipEngine }) => {
          engineRef.current = event.object ?? null;
        }}
        onFlip={(event: { data?: number }) => {
          const target = pageWindow[event.data ?? startPage];
          if (target?.type === "nextChapter") props.onBoundaryNext();
          else if (target?.type === "page" && target.pageIndex !== props.pageIndex) pendingTurnRef.current = target;
        }}
        onChangeState={(event: { data?: string }) => {
          if (event.data !== "read" || pendingTurnRef.current === null) return;
          const target = pendingTurnRef.current;
          pendingTurnRef.current = null;
          props.onPageChange(target.pageIndex);
        }}
      >
        {flipPages}
      </HTMLFlipBook>
      <button className="reader-turn-zone previous" aria-label="上一页" onClick={() => turn("previous")}>‹</button>
      <button className="reader-turn-zone next" aria-label="下一页" onClick={() => turn("next")}>›</button>
    </div>;
}
