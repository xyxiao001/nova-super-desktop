import { memo, useMemo } from "react";
import { chapterParagraphs, type ReaderChapter } from "./readerCore";

export default memo(function ScrollChapter({ content, chapter, index }: {
  content: string;
  chapter: ReaderChapter;
  index: number;
}) {
  const segments = useMemo(() => {
    const paragraphs = chapterParagraphs(content, chapter);
    const result = [];
    for (let i = 0; i < paragraphs.length; i += 24) result.push(paragraphs.slice(i, i + 24));
    return result;
  }, [content, chapter]);
  return <section className="reader-scroll-chapter" data-reader-chapter={chapter.id} data-index={index}>
    <h1>{chapter.title}</h1>
    {segments.map((segment, i) => <div className="reader-paragraph-segment" key={i}>
      {segment.map(p => <p key={p.index} data-reader-paragraph={p.index}>{p.text}</p>)}
    </div>)}
  </section>;
});
