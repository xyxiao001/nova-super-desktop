type Props = {
  chapter: string;
  progress: number;
  disabled?: boolean;
  previous: () => void;
  next: () => void;
};

export default function ReaderNavigation({ chapter, progress, disabled, previous, next }: Props) {
  return <footer className="reader-navigation">
    <small>{chapter}</small>
    <button aria-label="上一页" disabled={disabled} onClick={previous}>←</button>
    <span>{progress}%</span>
    <button aria-label="下一页" disabled={disabled} onClick={next}>→</button>
    <progress aria-label="全书进度" value={progress} max={100}/>
  </footer>;
}
