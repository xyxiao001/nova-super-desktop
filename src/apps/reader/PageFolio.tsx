import { spreadPages } from "./readerLayout";

type Props = {
  index: number;
  columns: number;
  total: number;
  progress: number;
};

export default function PageFolio({ index, columns, total, progress }: Props) {
  const { first, last } = spreadPages(index, columns, total);
  return <footer className="reader-folio">
    <span>{columns === 2 ? `本章 ${first} / ${total}` : `全书 ${progress}%`}</span>
    <span className="reader-folio-hint">点按中间显示工具栏</span>
    <span>{(columns === 1 || last !== first) && `本章 ${last} / ${total}`}</span>
  </footer>;
}
