"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { COMPACT_DESKTOP_QUERY, isCompactDesktopViewport } from "../../../app/desktopIconInteraction";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./icons";
import {
  initialPreferences,
  lyricCandidates,
  timeLabel,
  type CatalogTrack,
  type LooseLyric,
  type Preferences,
  type PlaybackBookmark,
  type Track,
} from "./model";
import {
  readLibrary,
  removeTrack,
  saveLyrics,
  savePreferences,
  saveTracks,
} from "./storage";
import { importMusic } from "./importMusic";
import { catalogTrackInLibrary } from "./deduplication";
import { lyricExtensions, lyricTypeLabel, parseLyrics } from "./lyrics";
import { usePlayer } from "./usePlayer";
import { useMusicShortcuts } from "./useMusicShortcuts";
import { useWindowRuntime } from "../../platform/windows/WindowRuntime";
import { FloatingLyrics, LyricView } from "./LyricViews";
import { LyricSearch } from "./LyricSearch";
import { findTrackLyrics } from "./lrclib";
import { FavoriteButton } from "./FavoriteButton";
import { musicShareUrl, shareableSong } from "./sharing";
import { copyShareLink } from "../../platform/apps/appShare";
import { PosterStudio } from "./PosterStudio";
import { ImmersiveStage } from "./ImmersiveStage";
import { ListeningStudio } from "./ListeningStudio";
import { ShowStudio } from "./ShowStudio";
import { openingView, readSharedStage, type StageScore } from "./performance";
import { MonthlyReport } from "./MonthlyReport";
import { musicDesktopSession, useMusicDesktopSession } from "./musicDesktopSession";
import MusicDesktopCard from "./MusicDesktopCard";
import "./music.css";
function useBlobUrl(blob: Blob | null | undefined) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}
function Artwork({
  track,
  size = "",
}: {
  track: Pick<Track, "cover" | "title">;
  size?: string;
}) {
  const url = useBlobUrl(track.cover);
  return (
    <span className={`nm-art ${size}`}>
      {url ? (
        <img src={url} alt={`${track.title} 封面`} />
      ) : (
        <Icon name="music" size={size === "large" ? 90 : 26} />
      )}
    </span>
  );
}
type Page =
  | "library"
  | "favorites"
  | "albums"
  | "catalog"
  | "now"
  | "report"
  | "poster"
  | "lyrics"
  | "show"
  | `playlist:${string}`;
const modes: Preferences["mode"][] = ["order", "repeat", "one", "shuffle"];
const modeLabels = {
  order: "顺序播放",
  repeat: "列表循环",
  one: "单曲循环",
  shuffle: "随机播放",
};
export default function MusicSession() {
  const { surface, pinned } = useMusicDesktopSession();
  const { isAppActive } = useWindowRuntime();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loose, setLoose] = useState<LooseLyric[]>([]);
  const [prefs, setPrefs] = useState(initialPreferences);
  const [ready, setReady] = useState(false);
  const [lastPlayback, setLastPlayback] = useState<PlaybackBookmark>();
  const [catalog, setCatalog] = useState<CatalogTrack[]>([]);
  const [sharedSongId, setSharedSongId] = useState<string | null>(null);
  const sharedDownloadStarted = useRef(false);
  const sharedPlaybackStarted = useRef(false);
  const [shareSong, setShareSong] = useState<CatalogTrack | null>(null);
  const [copyResult, setCopyResult] = useState<"copied" | "manual" | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [page, setPage] = useState<Page>("library");
  const [compact, setCompact] = useState(isCompactDesktopViewport);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const previousPage = useRef<Page>("library");
  useEffect(() => {
    const media = window.matchMedia(COMPACT_DESKTOP_QUERY);
    const resize = () => setCompact(media.matches);
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  const [concert, setConcert] = useState(false);
  const [stageScore, setStageScore] = useState<StageScore>({ view: openingView });
  const [shareStage, setShareStage] = useState<StageScore | undefined>();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("added");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [downloads, setDownloads] = useState<Record<string, number>>({});
  const [floating, setFloating] = useState(false);
  const [mini, setMini] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [lyricSearchId, setLyricSearchId] = useState<string | null>(null);
  const searchedLyrics = useRef(new Set<string>());
  const [playlistName, setPlaylistName] = useState("");
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [album, setAlbum] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const library = useRef({ tracks, loose, prefs });
  library.current = { tracks, loose, prefs };
  const controllers = useRef(new Map<string, AbortController>());
  const notify = useCallback((text: string) => setMessage(text), []);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 2000);
    return () => window.clearTimeout(timer);
  }, [message]);
  const player = usePlayer(tracks, prefs, notify, pinned);
  const current = tracks.find((t) => t.id === player.id);
  const resumeTrack = tracks.find((t) => t.id === lastPlayback?.trackId);
  const ambientCoverUrl = useBlobUrl(current?.cover);
  const parsed = useMemo(
    () => parseLyrics(current?.lyrics ?? "", current?.duration),
    [current?.lyrics, current?.duration],
  );
  const lyricTime = player.time + parsed.offset + (current?.offset ?? 0);
  useEffect(() => {
    if (!current) return;
    const linkedStage = readSharedStage(location.hash);
    const isSharedTrack = current.audioHash === catalog.find((item) => item.id === sharedSongId)?.audioHash;
    setStageScore(isSharedTrack && linkedStage ? linkedStage : current.performance ? { view: current.performance.view } : { view: openingView });
  }, [current?.id]);
  const parsedDraft = useMemo(() => parseLyrics(draft), [draft]);
  useEffect(() => {
    let active = true;
    const songId = new URLSearchParams(location.search).get("song");
    const linkedStage = readSharedStage(location.hash);
    if (songId && linkedStage) {
      setStageScore(linkedStage);
      setConcert(true);
    }
    setSharedSongId(songId);
    if (songId) setPage("now");
    const controller = new AbortController();
    void readLibrary()
      .then((d) => {
        if (active) {
          setTracks(d.tracks);
          setLoose(d.lyrics);
          setPrefs(d.prefs);
          setLastPlayback(d.playback);
          setPage(songId ? "now" : d.tracks.length ? "library" : "catalog");
          setReady(true);
        }
      })
      .catch((e) => notify(`曲库读取失败：${e.message}`));
    void fetch("/music/catalog.json", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<CatalogTrack[]>;
      })
      .then((d) => {
        if (active) setCatalog(d);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setCatalogError(`目录加载失败：${e.message}`);
      });
    return () => {
      active = false;
      controller.abort();
      for (const c of controllers.current.values()) c.abort();
    };
  }, [notify]);
  useEffect(() => {
    const reload = () => {
      player.stop();
      void readLibrary()
        .then((d) => {
          setTracks(d.tracks);
          setLoose(d.lyrics);
          setPrefs(d.prefs);
          setLastPlayback(d.playback);
        })
        .catch((e) => notify(e.message));
    };
    window.addEventListener("nova-music-storage-changed", reload);
    return () =>
      window.removeEventListener("nova-music-storage-changed", reload);
  }, []);
  const updatePrefs = (value: Preferences) => {
    setPrefs(value);
    void savePreferences(value).catch((e) =>
      notify(`设置保存失败：${e.message}`),
    );
  };
  useMusicShortcuts(isAppActive("music") && !!current && !editId && !shareSong, player, prefs.volume,
    (volume) => updatePrefs({ ...prefs, volume }));
  const updateTrack = async (track: Track) => {
    await saveTracks([track]);
    setTracks((items) => items.map((t) => (t.id === track.id ? track : t)));
  };
  useEffect(() => {
    setLyricSearchId(null);
    const track = library.current.tracks.find((t) => t.id === player.id);
    if (!track || track.lyrics.trim() || !player.playing || searchedLyrics.current.has(track.id)) return;
    const controller = new AbortController();
    let finished = false;
    searchedLyrics.current.add(track.id);
    setLyricSearchId(track.id);
    void findTrackLyrics(track, controller.signal)
      .then(async (result) => {
        if (controller.signal.aborted || !result) return;
        const latest = library.current.tracks.find((t) => t.id === track.id);
        if (!latest || latest.lyrics.trim()) return;
        await updateTrack({
          ...latest,
          lyrics: result.syncedLyrics?.trim() ? result.syncedLyrics : result.plainLyrics!,
          lyricName: `LRCLIB · ${result.trackName} · ${result.artistName}`,
        });
      })
      .catch((error) => {
        if (!controller.signal.aborted) notify(`歌词搜索失败：${error.message}`);
      })
      .finally(() => {
        finished = true;
        if (!controller.signal.aborted) setLyricSearchId(null);
      });
    return () => {
      controller.abort();
      if (!finished) searchedLyrics.current.delete(track.id);
    };
  }, [player.id, player.playing, current?.lyrics, notify]);
  async function importFiles(files: File[]) {
    setBusy(true);
    try {
      const lyrics = await Promise.all(
        files
          .filter((f) => lyricExtensions.test(f.name))
          .map(async (f) => ({
            id: crypto.randomUUID(),
            name: f.name,
            text: await f.text(),
          })),
      );
      const audioFiles = files.filter((f) =>
        /\.(mp3|m4a|aac|flac|wav|ogg|opus|webm)$/i.test(f.name),
      );
      const imported: Track[] = [];
      for (const file of audioFiles) imported.push(await importMusic(file));
      const allLyrics = [...library.current.loose, ...lyrics];
      const allTracks = [...library.current.tracks, ...imported];
      let matched = 0;
      let ambiguous = 0;
      const bound = allTracks.map((t) => {
        if (t.lyrics) return t;
        const candidates = lyricCandidates(t, allLyrics);
        if (candidates.length === 1) {
          matched++;
          return {
            ...t,
            lyrics: candidates[0].text,
            lyricName: candidates[0].name,
          };
        }
        if (candidates.length > 1) ambiguous++;
        return t;
      });
      await saveLyrics(lyrics);
      const saved = await saveTracks(bound);
      setLoose(saved.lyrics);
      setTracks(saved.tracks);
      setPrefs(saved.prefs);
      setLastPlayback(saved.playback);
      notify(
        `已导入 ${imported.length - saved.mergedCount} 首音乐、${lyrics.length} 份歌词${saved.mergedCount ? `，合并 ${saved.mergedCount} 首重复音乐` : ""}，自动关联 ${matched} 首${ambiguous ? `；${ambiguous} 首有多个候选，请在歌词管理选择` : ""}`,
      );
    } catch (e) {
      notify(`导入失败：${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }
  async function download(item: CatalogTrack) {
    const controller = new AbortController();
    controllers.current.set(item.id, controller);
    setDownloads((d) => ({ ...d, [item.id]: 0 }));
    try {
      const response = await fetch(new URL(item.audio, "https://nova-books.pages.dev"), { signal: controller.signal });
      if (!response.ok) throw new Error(`音频下载失败 (${response.status})`);
      const reader = response.body!.getReader();
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(new Uint8Array(value));
        received += value.length;
        setDownloads((d) => ({
          ...d,
          [item.id]: Math.min(99, Math.round((received / item.bytes) * 100)),
        }));
      }
      const lyricResponse = await fetch(item.lyrics, {
        signal: controller.signal,
      });
      if (!lyricResponse.ok)
        throw new Error(`歌词下载失败 (${lyricResponse.status})`);
      const lyrics = await lyricResponse.text();
      const track = await importMusic(
        new File(chunks, `${item.artist} - ${item.title}.mp3`, {
          type: "audio/mpeg",
        }),
        "catalog",
        item.id,
      );
      const complete = {
        ...track,
        title: item.title,
        artist: item.artist,
        album: item.album,
        lyrics,
        lyricName: `${item.title}.lrc`,
      };
      if (controller.signal.aborted) return;
      const saved = await saveTracks([complete]);
      setTracks(saved.tracks);
      setLoose(saved.lyrics);
      setPrefs(saved.prefs);
      setLastPlayback(saved.playback);
      notify(`「${item.title}」与歌词已下载，可离线播放`);
    } catch (e) {
      if (!controller.signal.aborted) notify((e as Error).message);
    } finally {
      controllers.current.delete(item.id);
      setDownloads((d) => {
        const next = { ...d };
        delete next[item.id];
        return next;
      });
    }
  }
  const downloadableTracks = catalog.filter(
    (item) => !catalogTrackInLibrary(item, tracks) && downloads[item.id] === undefined,
  );
  const sharedSong = catalog.find((item) => item.id === sharedSongId);
  useEffect(() => {
    if (!ready || !sharedSong || sharedPlaybackStarted.current) return;
    const local = catalogTrackInLibrary(sharedSong, tracks);
    if (local) {
      sharedPlaybackStarted.current = true;
      setPage("now");
      void player.play(local.id, [local.id]);
    } else if (!sharedDownloadStarted.current) {
      sharedDownloadStarted.current = true;
      void download(sharedSong);
    }
  }, [ready, sharedSong, tracks]);
  const openSongShare = (song: CatalogTrack, stage?: StageScore) => {
    setShareSong(song);
    setShareStage(stage);
    setCopyResult(null);
  };
  const toggleFavorite = (track: Track) => {
    void updateTrack({ ...track, favorite: !track.favorite }).catch((error) => notify(error.message));
  };
  const currentShareSong = current && shareableSong(current, catalog);
  const selectedPlaylist = prefs.playlists.find(
    (p) => page === `playlist:${p.id}`,
  );
  const visible = useMemo(
    () =>
      tracks
        .filter(
          (t) =>
            (page !== "favorites" || t.favorite) &&
            (!selectedPlaylist || selectedPlaylist.tracks.includes(t.id)) &&
            (album === null || t.album === album) &&
            `${t.title} ${t.artist} ${t.album}`
              .toLowerCase()
              .includes(query.toLowerCase()),
        )
        .sort((a, b) =>
          sort === "title"
            ? a.title.localeCompare(b.title, "zh")
            : sort === "artist"
              ? a.artist.localeCompare(b.artist, "zh")
              : b.added - a.added,
        ),
    [tracks, page, selectedPlaylist, album, query, sort],
  );
  const openPage = (next: Page) => {
    if (compact) {
      setToolsOpen(false);
      if (next === "now" && page !== "now") previousPage.current = page;
    }
    setPage(next);
    if (!compact || next !== "now") setAlbum(null);
  };
  const openEditor = (t: Track) => {
    setEditId(t.id);
    setDraft(t.lyrics);
  };
  const playVisible = (id: string) =>
    void player.play(
      id,
      visible.map((t) => t.id),
    );
  const deleteSong = async (t: Track) => {
    if (player.id === t.id) player.stop();
    setLastPlayback(await removeTrack(t.id));
    setTracks((v) => v.filter((a) => a.id !== t.id));
    player.setQueue((q) => q.filter((id) => id !== t.id));
    updatePrefs({
      ...prefs,
      playlists: prefs.playlists.map((p) => ({
        ...p,
        tracks: p.tracks.filter((id) => id !== t.id),
      })),
    });
  };
  const title =
    page === "favorites"
      ? "喜欢的音乐"
      : (selectedPlaylist?.name ?? album ?? "我的音乐");
  const navigation: { page: Page; icon: IconName; label: string }[] = [
    { page: "library", icon: "music", label: "我的音乐" },
    { page: "favorites", icon: "heart", label: "喜欢的音乐" },
    { page: "albums", icon: "album", label: "专辑" },
    { page: "catalog", icon: "download", label: "发现与下载" },
    { page: "lyrics", icon: "lyrics", label: "歌词管理" },
    { page: "poster", icon: "poster", label: "歌词海报" },
    { page: "show", icon: "queue", label: "歌单演出" },
    { page: "report", icon: "chart", label: "私人听歌月报" },
  ];
  const pinButton = <button className="nm-secondary nm-desktop-pin" aria-pressed={pinned} onClick={() => musicDesktopSession.update({ pinned: !pinned })}>⌖ {pinned ? "取消桌面固定" : "钉到桌面"}</button>;
  const importButton = (
    <button
      className="nm-secondary nm-import-action"
      aria-label="导入音乐 / 歌词"
      disabled={busy || !ready}
      onClick={() => input.current?.click()}
    >
      <Icon name="plus" size={17} />
      {busy ? "正在导入…" : compact ? "导入" : "导入音乐 / 歌词"}
    </button>
  );
  const playlists = <>
    <div className="nm-playlist-heading">
      <small className="nm-nav-label">我的歌单</small>
      <button
        aria-label="新建歌单"
        onClick={() => setShowPlaylist(!showPlaylist)}
      >
        <Icon name="plus" size={16} />
      </button>
    </div>
    {showPlaylist && (
      <form
        className="nm-new-playlist"
        onSubmit={(e) => {
          e.preventDefault();
          if (playlistName.trim()) {
            const p = {
              id: crypto.randomUUID(),
              name: playlistName.trim(),
              tracks: [],
            };
            updatePrefs({ ...prefs, playlists: [...prefs.playlists, p] });
            setPlaylistName("");
            setShowPlaylist(false);
            openPage(`playlist:${p.id}`);
          }
        }}
      >
        <input
          aria-label="歌单名称"
          placeholder="输入歌单名称"
          value={playlistName}
          onChange={(e) => setPlaylistName(e.target.value)}
        />
        <button type="submit">创建</button>
      </form>
    )}
    <nav>
      {prefs.playlists.map((p) => (
        <button
          key={p.id}
          className={page === `playlist:${p.id}` ? "selected" : ""}
          onClick={() => openPage(`playlist:${p.id}`)}
        >
          <Icon name="queue" size={18} />
          {p.name}
        </button>
      ))}
    </nav>
  </>;
  const mobilePlayer = compact && page === "now";
  return <>
    {surface && createPortal(<div
      className={`nova-music nm-glass${page === "now" ? " nm-page-now" : ""}${page === "now" && concert && current ? " nm-stage-mode" : ""}`}
      style={{
        "--nm-cover-image": ambientCoverUrl ? `url("${ambientCoverUrl}")` : "none",
      } as CSSProperties}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          e.stopPropagation();
          if (!busy) void importFiles(Array.from(e.dataTransfer.files));
        }
      }}
    >
      <input
        ref={input}
        hidden
        type="file"
        multiple
        accept="audio/*,.lrc,.txt,.srt,.vtt,.yrc,.qrc"
        onChange={(e) => {
          void importFiles(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      {!mobilePlayer && <aside className="nm-sidebar">
        <div className="nm-brand">
          <span>
            <Icon name="music" size={26} />
          </span>
          <strong>
            Music<small>BY NOVA</small>
          </strong>
        </div>
        <div className="nm-search">
          <Icon name="search" size={16} />
          <input
            aria-label="搜索音乐"
            placeholder="搜索歌曲、艺人、专辑"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!["library", "favorites"].includes(page) && !selectedPlaylist)
                openPage("library");
            }}
          />
        </div>
        {compact && importButton}
        <small className="nm-nav-label">资料库</small>
        <nav>
          {(compact ? navigation.slice(0, 4) : navigation).map((n, i) => (
            <button
              key={n.page}
              className={`${page === n.page ? "selected" : ""} ${i === 5 ? "nm-nav-break" : ""}`}
              onClick={() => openPage(n.page)}
            >
              <Icon name={n.icon} size={19} />
              {compact ? ["曲库", "喜欢", "专辑", "发现"][i] : n.label}
              {n.page === "library" && <small>{tracks.length}</small>}
            </button>
          ))}
          {compact && <button className={navigation.slice(0, 4).some(n => n.page === page) ? "" : "selected"}
            aria-expanded={toolsOpen} onClick={() => setToolsOpen(true)}>••• 更多</button>}
        </nav>
        {!compact && playlists}
        <div className="nm-sidebar-bottom">
          <small>你的音乐，留在你的设备。</small>
        </div>
      </aside>}
      {compact && toolsOpen && <>
        <button className="nm-sheet-shade" aria-label="收起更多" onClick={() => setToolsOpen(false)} />
        <aside className="nm-tools-sheet" aria-label="更多音乐功能">
          <header><strong>更多</strong><button aria-label="关闭更多" onClick={() => setToolsOpen(false)}><Icon name="close"/></button></header>
          <nav>{navigation.slice(4).map(n => <button key={n.page} className={n.page === page ? "selected" : ""}
            onClick={() => openPage(n.page)}><Icon name={n.icon}/>{n.label}</button>)}</nav>
          {playlists}
          {pinButton}
        </aside>
      </>}
      <div className="nm-main">
        {(!compact || mobilePlayer) && <header className="nm-topbar">
          {mobilePlayer && <button className="nm-collapse" aria-label="收起播放器" onClick={() => setPage(previousPage.current)}>
            <Icon name="collapse" size={24}/>
          </button>}
          {mobilePlayer && current && !concert && <div className="nm-player-tabs">
            <button aria-pressed={!lyricsOpen} onClick={() => setLyricsOpen(false)}>封面</button>
            <button aria-pressed={lyricsOpen} onClick={() => setLyricsOpen(true)}>歌词</button>
          </div>}
          <span>
            {page === "now" ? "正在播放" : "聆听你的世界"}
            <i> / </i>NOVA MUSIC
          </span>
          <div className="nm-topbar-actions">
            {!compact && pinButton}
            {page === "now" && current && (
              <button
                type="button"
                className="nm-secondary nm-concert-entry"
                aria-pressed={concert}
                onClick={() => setConcert(!concert)}
              >
                {concert ? (compact ? "返回播放" : "返回歌词") : "夜场演唱会"}
              </button>
            )}
            {page === "now" && concert && currentShareSong && (
              <button className="nm-secondary" onClick={() => openSongShare(currentShareSong, stageScore)}>分享舞台 ↗</button>
            )}
            {!compact && importButton}
            {page === "now" && current && !concert && (
              <details className="nm-now-more">
                <summary aria-label="歌曲更多操作">{compact ? "•••" : "••• 更多"}</summary>
                <div className="nm-song-menu">
                  {currentShareSong && <button onClick={() => openSongShare(currentShareSong)}>分享歌曲 ↗</button>}
                  <button onClick={() => openEditor(current)}>
                    <Icon name="edit" size={16} />
                    搜索 / 替换歌词
                  </button>
                  <label className="nm-offset">
                    歌词偏移
                    <input
                      aria-label="歌词偏移秒数"
                      type="number"
                      step="0.1"
                      value={current.offset}
                      onChange={(e) =>
                        void updateTrack({
                          ...current,
                          offset: +e.target.value,
                        }).catch((e) => notify(e.message))
                      }
                    />
                    秒
                  </label>
                  <small>
                    {parsed.lines.some((l) => l.words.length)
                      ? "逐字同步"
                      : parsed.timed
                        ? "逐行同步"
                        : "纯文本歌词"}{" "}
                    · 点击歌词跳转
                  </small>
                </div>
              </details>
            )}
          </div>
        </header>}
        {message && (
          <div className="nm-notice" role="status">
            {message}
            <button aria-label="关闭提示" onClick={() => setMessage("")}>
              <Icon name="close" size={15} />
            </button>
          </div>
        )}
        <main
          key={compact ? page : "desktop"}
          className={`nm-content ${page === "now" ? "nm-content-now" : ""}`}
        >
          {page === "library" && !current && resumeTrack && lastPlayback && (
            <section className="nm-resume" aria-label="上次听到这里">
              <Artwork track={resumeTrack} />
              <div><small>上次听到这里 · {timeLabel(lastPlayback.time)}</small><strong>{resumeTrack.title}</strong><span>{resumeTrack.artist}</span></div>
              <button className="nm-primary" aria-label={`继续听 ${resumeTrack.title}`} onClick={() => void player.resume(lastPlayback)}>
                <Icon name="play" size={17} />继续听
              </button>
            </section>
          )}
          {(["library", "favorites"].includes(page) ||
            selectedPlaylist ||
            (page === "albums" && album !== null)) && (
            <>
              {!compact && <div className="nm-library-hero">
                <div>
                  <span className="nm-eyebrow">YOUR PERSONAL SOUNDTRACK</span>
                  <h1>{title}</h1>
                  <p>
                    {tracks.length
                      ? `${visible.length} 首歌曲，每一首都是你的故事。`
                      : "从一首喜欢的歌开始，收藏属于你的声音。"}
                  </p>
                  <div className="nm-hero-actions">
                    <button
                      className="nm-primary"
                      disabled={!visible.length}
                      onClick={() => playVisible(visible[0].id)}
                    >
                      <Icon name="play" size={17} />
                      播放全部
                    </button>
                    <button
                      className="nm-secondary"
                      onClick={() => openPage("catalog")}
                    >
                      探索精选音乐
                    </button>
                  </div>
                </div>
                <div className="nm-hero-art">
                  {tracks[0] ? (
                    <Artwork track={tracks[0]} size="large" />
                  ) : (
                    <div className="nm-vinyl">
                      <div>
                        <Icon name="music" size={36} />
                      </div>
                    </div>
                  )}
                  <span className="nm-hero-caption">
                    A LITTLE MUSIC.
                    <br />A BETTER DAY.
                  </span>
                </div>
              </div>}
              {compact && (selectedPlaylist || album !== null) && <h1 className="nm-list-name">{title}</h1>}
              <div className="nm-section-heading">
                {compact ? <button className="nm-all" disabled={!visible.length} onClick={() => playVisible(visible[0].id)}>
                  <Icon name="play" size={18}/>播放全部 <small>{visible.length} 首</small>
                </button> : <h2>{selectedPlaylist ? "歌单歌曲" : "歌曲"}</h2>}
                <select
                  aria-label="排序方式"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="added">最近添加</option>
                  <option value="title">歌曲名称</option>
                  <option value="artist">艺人名称</option>
                </select>
                {selectedPlaylist && (
                  <button
                    aria-label="删除歌单"
                    onClick={() => {
                      updatePrefs({
                        ...prefs,
                        playlists: prefs.playlists.filter(
                          (p) => p.id !== selectedPlaylist.id,
                        ),
                      });
                      openPage("library");
                    }}
                  >
                    <Icon name="trash" size={17} />
                  </button>
                )}
              </div>
              <div className="nm-track-table">
                <div className="nm-table-head">
                  <span>#</span>
                  <span>歌曲 / 艺人</span>
                  <span>专辑</span>
                  <span>时长</span>
                  <span />
                </div>
                {visible.map((t, i) => (
                  <div
                    key={t.id}
                    className={`nm-track-row ${t.id === player.id ? "active" : ""}`}
                    onDoubleClick={() => playVisible(t.id)}
                  >
                    <button
                      aria-label={`播放 ${t.title}`}
                      onClick={() => playVisible(t.id)}
                    >
                      {t.id === player.id && player.playing ? (
                        <span className="nm-equalizer">
                          <i />
                          <i />
                          <i />
                        </span>
                      ) : (
                        <span>{i + 1}</span>
                      )}
                    </button>
                    <button
                      className="nm-track-title"
                      onClick={() => playVisible(t.id)}
                    >
                      <Artwork track={t} />
                      <span>
                        <strong>{t.title}</strong>
                        <small>
                          {t.artist || "未知艺人"}
                          {t.lyrics && <b>LYRICS</b>}
                        </small>
                      </span>
                    </button>
                    <span className="nm-album-cell">{t.album || "—"}</span>
                    <small>{timeLabel(t.duration)}</small>
                    <div className="nm-row-actions">
                      <FavoriteButton title={t.title} favorite={t.favorite} onToggle={() => toggleFavorite(t)} />
                      <details>
                        <summary aria-label={`${t.title} 更多操作`}>
                          •••
                        </summary>
                        <div className="nm-song-menu" onClick={compact ? event => {
                          event.currentTarget.closest("details")!.open = false;
                        } : undefined}>
                          {compact && <strong>{t.title}</strong>}
                          {shareableSong(t, catalog) && <button onClick={() => openSongShare(shareableSong(t, catalog)!)}>分享歌曲 ↗</button>}
                          <button onClick={() => openEditor(t)}>
                            编辑 / 关联歌词
                          </button>
                          <button
                            onClick={() => player.setQueue((q) => [...q, t.id])}
                          >
                            加入播放队列
                          </button>
                          {prefs.playlists.map((p) => (
                            <button
                              key={p.id}
                              disabled={p.tracks.includes(t.id)}
                              onClick={() =>
                                updatePrefs({
                                  ...prefs,
                                  playlists: prefs.playlists.map((v) =>
                                    v.id === p.id
                                      ? { ...v, tracks: [...v.tracks, t.id] }
                                      : v,
                                  ),
                                })
                              }
                            >
                              加入「{p.name}」
                            </button>
                          ))}
                          {selectedPlaylist && (
                            <button
                              onClick={() =>
                                updatePrefs({
                                  ...prefs,
                                  playlists: prefs.playlists.map((p) =>
                                    p.id === selectedPlaylist.id
                                      ? {
                                          ...p,
                                          tracks: p.tracks.filter(
                                            (id) => id !== t.id,
                                          ),
                                        }
                                      : p,
                                  ),
                                })
                              }
                            >
                              移出此歌单
                            </button>
                          )}
                          <button
                            onClick={() =>
                              void deleteSong(t).catch((e) => notify(e.message))
                            }
                          >
                            删除本地歌曲
                          </button>
                        </div>
                      </details>
                    </div>
                  </div>
                ))}
              </div>
              {!visible.length && (
                <div className="nm-empty">
                  <Icon name="music" size={40} />
                  <h3>
                    {query
                      ? "没有找到匹配的歌曲"
                      : "你的下一首心动，还在路上。"}
                  </h3>
                  <p>{compact ? "导入本地音乐，或前往「发现」下载歌曲。" : "拖入音频与歌词，或前往「发现与下载」。"}</p>
                  <button
                    className="nm-secondary"
                    onClick={() => input.current?.click()}
                  >
                    选择本地文件
                  </button>
                </div>
              )}
            </>
          )}
          {page === "albums" && album === null && (
            <>
              <span className="nm-eyebrow">ALBUM COLLECTION</span>
              <h1>{compact ? "我的专辑" : "整张听，才完整。"}</h1>
              <div className="nm-album-grid">
                {[...new Set(tracks.map((t) => t.album))].map((name) => {
                  const songs = tracks.filter((t) => t.album === name);
                  return (
                    <button key={name} onClick={() => setAlbum(name)}>
                      <Artwork track={songs[0]} size="large" />
                      <h3>{name || "未归类专辑"}</h3>
                      <p>
                        {songs[0].artist} · {songs.length} 首
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {page === "catalog" && (
            <>
              <div className="nm-catalog-heading">
                <span className="nm-eyebrow">CURATED FOR YOUR MOMENTS</span>
                <h1>{compact ? "发现音乐" : "好音乐，值得留下。"}</h1>
                <p>精选音乐与原始歌词，一起下载。离线也能完整聆听。</p>
                <button
                  className="nm-primary"
                  disabled={!downloadableTracks.length}
                  onClick={() => downloadableTracks.forEach((item) => void download(item))}
                >
                  <Icon name="download" size={17} />
                  下载全部
                </button>
              </div>
              {catalogError && <p role="alert">{catalogError}</p>}
              <div className="nm-catalog-grid">
                {catalog.map((t, i) => {
                  const exists = catalogTrackInLibrary(t, tracks);
                  return (
                    <article key={t.id}>
                      <span className="nm-catalog-index" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                      <div className="nm-catalog-info">
                        <h2 title={t.title}>{t.title}</h2>
                        <p title={`${t.artist} · ${t.album}`}>
                          {t.artist} <span>· {t.album}</span>
                        </p>
                      </div>
                      <small>
                        音频 + 逐字歌词 ·{" "}
                        {(t.bytes / 1024 / 1024).toFixed(1)} MB
                      </small>
                      <div className="nm-catalog-actions">
                      {exists ? (
                        <button
                          className="nm-secondary"
                          onClick={() =>
                            void player.play(
                              exists.id,
                              catalog.flatMap((item) => {
                                const track = catalogTrackInLibrary(
                                  item,
                                  tracks,
                                );
                                return track ? [track.id] : [];
                              }),
                            )
                          }
                        >
                          <Icon name="play" size={17} />
                          立即播放
                        </button>
                      ) : downloads[t.id] !== undefined ? (
                        <button
                          className="nm-secondary"
                          onClick={() => controllers.current.get(t.id)?.abort()}
                        >
                          下载 {downloads[t.id]}% · 取消
                        </button>
                      ) : (
                        <button
                          className="nm-primary"
                          onClick={() => void download(t)}
                        >
                          <Icon name="download" size={17} />
                          下载到资料库
                        </button>
                      )}
                      <button className="nm-secondary" aria-label={`分享 ${t.title}`} onClick={() => openSongShare(t)}>↗</button>
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="nm-catalog-note">
                <Icon name="album" />
                <p>
                  来自你提供的音乐文件。下载后保存于此设备；在系统设置中可分别管理音乐数据与资源缓存。
                </p>
              </div>
            </>
          )}
          {page === "now" && current && (
            concert ? <ListeningStudio
              key={current.id}
              analyser={player.analyser}
              playing={player.playing}
              track={current}
              cover={ambientCoverUrl}
              lyrics={parsed}
              time={lyricTime}
              songTime={player.time}
              score={stageScore}
              onChange={setStageScore}
              onSave={() => void updateTrack({ ...current, performance: stageScore }).then(() => notify("这首歌的场景已保存")).catch((error) => notify(error.message))}
              sound={player.sound}
              onSoundChange={player.setSound}
              rainVolume={player.rainVolume}
              onRainChange={player.setRainVolume}
              show={player.show}
              showFinished={player.showFinished}
              onStopShow={player.stopShow}
            /> :
            <ImmersiveStage
              analyser={player.analyser}
              playing={player.playing}
              cover={current.cover}
              spectrumVisible={prefs.spectrumVisible === true}
              onSpectrumChange={(spectrumVisible) =>
                updatePrefs({ ...prefs, spectrumVisible })
              }
            >
              <div className={mobilePlayer && !lyricsOpen ? "nm-now nm-cover-view" : "nm-now"}>
                <div className="nm-now-art">
                  <span className="nm-now-eyebrow">正在聆听</span>
                  <Artwork track={current} size="large" />
                  <h1>
                    <span>{current.title}</span>
                    <FavoriteButton title={current.title} favorite={current.favorite} onToggle={() => toggleFavorite(current)} />
                  </h1>
                  <p>
                    {current.artist} <span>· {current.album}</span>
                  </p>
                </div>
                {(!mobilePlayer || lyricsOpen) && <LyricView
                  lyrics={parsed}
                  searching={lyricSearchId === current.id}
                  time={lyricTime}
                  seek={(t) =>
                    player.seek(Math.max(0, t - parsed.offset - current.offset))
                  }
                />}
              </div>
            </ImmersiveStage>
          )}
          {page === "report" && (
            <MonthlyReport flush={player.flushListening} onError={notify} />
          )}
          {page === "show" && <ShowStudio playlists={prefs.playlists} tracks={tracks}
            onSave={(playlist) => {
              updatePrefs({ ...prefs, playlists: prefs.playlists.map((item) => item.id === playlist.id ? playlist : item) });
            }}
            onStart={(show) => { setConcert(true); setPage("now"); player.startShow(show); }}
          />}
          {page === "now" && !current && sharedSongId && (
            <div className="nm-empty" role="status">
              <Icon name="music" size={50} />
              <h2>{sharedSong?.title ?? "分享的歌曲"}</h2>
              <p>{sharedSong?.artist}</p>
              <p>{catalogError || (sharedSong && downloads[sharedSong.id] !== undefined
                ? `歌曲与歌词加载中 · ${downloads[sharedSong.id]}%`
                : "正在准备歌曲与歌词…")}</p>
              <small>加载完成后自动播放；若浏览器限制自动播放，请点击播放按钮。</small>
            </div>
          )}
          {(page === "now" || page === "poster") && !current && !(page === "now" && sharedSongId) && (
            <div className="nm-empty">
              <Icon name={page === "poster" ? "poster" : "lyrics"} size={50} />
              <h2>先选一首歌吧。</h2>
              <p>播放歌曲后，即可查看歌词、制作海报。</p>
              <button
                className="nm-primary"
                onClick={() => openPage("library")}
              >
                前往资料库
              </button>
            </div>
          )}
          {page === "poster" && current && (
            <PosterStudio
              key={current.id}
              track={current}
              lyrics={parsed}
              onError={notify}
            />
          )}
          {page === "lyrics" && (
            <>
              <span className="nm-eyebrow">WORDS THAT STAY</span>
              <h1>每一句，都有回响。</h1>
              <p className="nm-muted">
                支持 LRC 逐行 / 逐字、Enhanced LRC、TXT、SRT、WebVTT、明文 YRC /
                QRC。拖入歌词后自动匹配，重名候选手动关联。
              </p>
              <div className="nm-lyric-management">
                {tracks.map((t) => (
                  <button key={t.id} onClick={() => openEditor(t)}>
                    <Artwork track={t} />
                    <span>
                      <strong>{t.title}</strong>
                      <small>
                        {t.lyrics
                          ? `${t.lyricName || "内嵌 / 编辑歌词"} · ${parseLyrics(t.lyrics).lines.length} 行`
                          : "尚未关联歌词"}
                      </small>
                    </span>
                    <Icon name="edit" size={18} />
                  </button>
                ))}
              </div>
              <h3>已导入歌词文件 · {loose.length}</h3>
              {loose.map((l) => (
                <p className="nm-muted" key={l.id}>
                  {l.name}
                </p>
              ))}
            </>
          )}
        </main>
      </div>
      {(!compact || current || player.queue.length > 0) && <footer className="nm-player">
        {compact && !mobilePlayer && current && <progress aria-label="当前播放进度" value={player.time} max={player.duration}/> }
        <button
          className="nm-playing-track"
          disabled={!current}
          onClick={() => openPage("now")}
        >
          {current ? (
            <Artwork track={current} />
          ) : (
            <span className="nm-art">
              <Icon name="music" />
            </span>
          )}
          <span>
            <strong>{current?.title ?? "音乐，让此刻不同"}</strong>
            <small>{current?.artist ?? "选择一首歌曲开始聆听"}</small>
          </span>
        </button>
        <div className="nm-player-center">
          <div className="nm-playback-buttons">
            <button
              aria-label={modeLabels[prefs.mode]}
              title={modeLabels[prefs.mode]}
              onClick={() =>
                updatePrefs({
                  ...prefs,
                  mode: modes[(modes.indexOf(prefs.mode) + 1) % 4],
                })
              }
            >
              <Icon
                name={prefs.mode === "shuffle" ? "shuffle" : "repeat"}
                size={17}
              />
              {prefs.mode === "one" && <sup>1</sup>}
              {prefs.mode === "order" && <sup>→</sup>}
            </button>
            <button
              aria-label="上一首"
              disabled={!current}
              onClick={() => player.step(-1)}
            >
              <Icon name="previous" />
            </button>
            <button
              className="nm-play-button"
              aria-label={player.playing ? "暂停" : "播放"}
              aria-keyshortcuts="Space"
              title="播放 / 暂停（空格）；← → 跳转 5 秒；↑ ↓ 调整音量"
              disabled={!current}
              onClick={player.toggle}
            >
              <Icon name={player.playing ? "pause" : "play"} size={23} />
            </button>
            <button
              aria-label="下一首"
              disabled={!current}
              onClick={() => player.step(1)}
            >
              <Icon name="next" />
            </button>
            <button
              aria-label="显示播放队列"
              className={queueOpen ? "selected" : ""}
              onClick={() => setQueueOpen(!queueOpen)}
            >
              <Icon name="queue" size={18} />
            </button>
          </div>
          <div className="nm-seek">
            <span>{timeLabel(player.time)}</span>
            <input
              aria-label="播放进度"
              type="range"
              min="0"
              max={player.duration || 0}
              step="0.01"
              value={player.time}
              disabled={!current}
              onChange={(e) => player.seek(+e.target.value)}
            />
            <span>{timeLabel(player.duration)}</span>
          </div>
        </div>
        <div className="nm-player-right">
          <button
            aria-label="打开桌面歌词"
            disabled={!current}
            className={floating ? "selected" : ""}
            onClick={() => setFloating(!floating)}
          >
            <Icon name="lyrics" />
          </button>
          <button
            aria-label="迷你播放器"
            disabled={!current}
            onClick={() => setMini(!mini)}
          >
            <Icon name="window" />
          </button>
          <Icon name="volume" size={18} />
          <input
            aria-label="音量"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={prefs.volume}
            onChange={(e) => updatePrefs({ ...prefs, volume: +e.target.value })}
          />
        </div>
      </footer>}
      {compact && queueOpen && <button className="nm-sheet-shade" aria-label="收起队列" onClick={() => setQueueOpen(false)} />}
      {queueOpen && (
        <aside className="nm-queue">
          <header>
            <h3>接下来播放</h3>
            <button aria-label="关闭队列" onClick={() => setQueueOpen(false)}>
              <Icon name="close" />
            </button>
          </header>
          {player.queue.map((id, i) => {
            const t = tracks.find((t) => t.id === id);
            return (
              t && (
                <div
                  key={`${id}-${i}`}
                  className={id === player.id ? "selected" : ""}
                >
                  {compact && <Artwork track={t} />}
                  <button onClick={() => void player.play(id)}>
                    {t.title}
                    <small>{t.artist}</small>
                  </button>
                  <button
                    aria-label={`从队列移除 ${t.title}`}
                    onClick={() =>
                      player.setQueue((q) => q.filter((_, n) => n !== i))
                    }
                  >
                    <Icon name="close" size={15} />
                  </button>
                </div>
              )
            );
          })}
        </aside>
      )}
      {floating && current && (
        <FloatingLyrics
          lyrics={parsed}
          time={lyricTime}
          title={current.title}
          onClose={() => setFloating(false)}
          toggle={player.toggle}
          playing={player.playing}
        />
      )}
      {mini &&
        current &&
        createPortal(
          <div className="nm-mini">
            <Artwork track={current} />
            <button onClick={() => openPage("now")}>
              <strong>{current.title}</strong>
              <small>{current.artist}</small>
            </button>
            <button
              aria-label={player.playing ? "暂停" : "播放"}
              onClick={player.toggle}
            >
              <Icon name={player.playing ? "pause" : "play"} />
            </button>
            <button aria-label="下一首" onClick={() => player.step(1)}>
              <Icon name="next" />
            </button>
            <button aria-label="关闭迷你播放器" onClick={() => setMini(false)}>
              <Icon name="close" size={16} />
            </button>
          </div>,
          document.body,
        )}
      {shareSong && (
        <div className="nm-modal-backdrop" onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setShareSong(null); } }}>
          <section className="nm-editor nm-share-dialog" role="dialog" aria-modal="true" aria-label="分享歌曲">
            <header><h2>把这首歌分享给你</h2><button aria-label="关闭歌曲分享" onClick={() => setShareSong(null)}><Icon name="close" /></button></header>
            <strong>{shareSong.title} · {shareSong.artist}</strong>
            <p>{shareStage ? "打开链接，进入这首歌的专属舞台，保留场景、机位和灯色。" : "打开链接，直接进入这首歌的歌词播放页。"}</p>
            <input aria-label="歌曲分享链接" autoFocus readOnly value={musicShareUrl(shareSong.id, location.origin, shareStage)} onFocus={(event) => event.currentTarget.select()} />
            <button className="nm-primary" onClick={() => void copyShareLink(musicShareUrl(shareSong.id, location.origin, shareStage)).then(setCopyResult).catch((error) => notify(error.message))}>复制歌曲链接</button>
            {copyResult && <small role="status">{copyResult === "copied" ? "链接已复制" : "请选择上方链接，按 Ctrl / ⌘ + C 复制。"}</small>}
          </section>
        </div>
      )}
      {editId && (
        <div className="nm-modal-backdrop">
          <section
            className="nm-editor"
            role="dialog"
            aria-modal="true"
            aria-label="歌词编辑与关联"
          >
            <header>
              <h2>{tracks.find((t) => t.id === editId)?.title} · 歌词</h2>
              <button aria-label="关闭歌词编辑" onClick={() => setEditId(null)}>
                <Icon name="close" />
              </button>
            </header>
            <LyricSearch
              key={editId}
              title={tracks.find((t) => t.id === editId)!.title}
              onPreview={setDraft}
            />
            <label>
              关联已导入的歌词
              <select
                aria-label="关联歌词文件"
                value=""
                onChange={(e) => {
                  const l = loose.find((l) => l.id === e.target.value);
                  if (l) setDraft(l.text);
                }}
              >
                <option value="">选择歌词文件</option>
                {loose.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <textarea
              aria-label="歌词源文本"
              spellCheck={false}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <div className="nm-editor-footer">
              <small>
                {lyricTypeLabel(parsedDraft)} · {parsedDraft.lines.length} 行 ·
                保留原始时间戳，无长度截断
              </small>
              <button
                className="nm-secondary"
                onClick={() => {
                  const url = URL.createObjectURL(
                    new Blob([draft], { type: "text/plain;charset=utf-8" }),
                  );
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${tracks.find((t) => t.id === editId)?.title}.lrc`;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                导出歌词
              </button>
              <button
                className="nm-primary"
                onClick={() => {
                  const t = tracks.find((t) => t.id === editId)!;
                  void updateTrack({
                    ...t,
                    lyrics: draft,
                    lyricName:
                      loose.find((l) => l.text === draft)?.name ?? "编辑的歌词",
                  })
                    .then(() => {
                      setEditId(null);
                      notify("歌词已保存并关联");
                    })
                    .catch((e) => notify(e.message));
                }}
              >
                保存歌词
              </button>
            </div>
          </section>
        </div>
      )}
    </div>, surface)}
    {pinned && <MusicDesktopCard current={current} coverUrl={ambientCoverUrl} player={player} message={message} />}
  </>;
}
