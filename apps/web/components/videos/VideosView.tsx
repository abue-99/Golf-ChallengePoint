"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Camera, MessageCircle, Play, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { personName, timeAgo } from "@/lib/game";
import {
  categoryMeta,
  formatBytes,
  formatDuration,
  thumbUrl,
  videosApi,
  type VideoFolder,
  type VideoSummary,
} from "@/lib/videos";
import VideoUploadSheet from "./VideoUploadSheet";
import VideoViewer from "./VideoViewer";

/** Hidden file input: on the iPhone it offers camera, photo library and files. */
export function useVideoPicker(onPick: (file: File) => void) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="video/*"
      className="hidden"
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) onPick(file);
      }}
    />
  );
  return { input, open: () => inputRef.current?.click() };
}

export function VideoThumb({
  video,
  className,
}: {
  video: Pick<VideoSummary, "id" | "hasThumbnail" | "category" | "durationSec">;
  className?: string;
}) {
  const meta = categoryMeta(video.category);
  return (
    <div
      className={cn(
        "relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-emerald-700 to-slate-900",
        className,
      )}
    >
      {video.hasThumbnail ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={thumbUrl(video.id)}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          loading="lazy"
        />
      ) : (
        <span className="text-4xl">{meta.emoji}</span>
      )}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white">
          <Play className="h-5 w-5 translate-x-0.5" />
        </span>
      </span>
      {video.durationSec ? (
        <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold text-white">
          {formatDuration(video.durationSec)}
        </span>
      ) : null}
    </div>
  );
}

/**
 * The video folder of a player: players at `/videos`, coaches at
 * `/videos?player=<id>`. `?open=<videoId>` opens a video directly.
 */
export default function VideosView() {
  const router = useRouter();
  const params = useSearchParams();
  const playerId = params.get("player");
  const openId = params.get("open");
  const [data, setData] = useState<VideoFolder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const picker = useVideoPicker(setFile);

  const load = useCallback(async () => {
    try {
      setData(await videosApi.list(playerId));
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Videos could not be loaded",
      );
    }
  }, [playerId]);

  useEffect(() => {
    let active = true;
    videosApi
      .list(playerId)
      .then((result) => active && setData(result))
      .catch(
        (err: unknown) =>
          active &&
          setError(
            err instanceof Error ? err.message : "Videos could not be loaded",
          ),
      );
    return () => {
      active = false;
    };
  }, [playerId]);

  const setOpen = (id: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (id) next.set("open", id);
    else next.delete("open");
    router.replace(`/videos${next.toString() ? `?${next}` : ""}`, {
      scroll: false,
    });
  };

  if (error && !data) {
    return (
      <p className="mx-auto max-w-lg rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">
        {error}
      </p>
    );
  }
  if (!data) {
    return (
      <div className="mx-auto h-[420px] max-w-lg animate-pulse rounded-3xl bg-slate-200" />
    );
  }

  const isCoach = data.viewerRole === "COACH";
  const categories = [...new Set(data.videos.map((video) => video.category))];
  const shown = filter
    ? data.videos.filter((video) => video.category === filter)
    : data.videos;

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-8">
      {picker.input}
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-black text-slate-900">
            {isCoach ? `${personName(data.player)} · Videos` : "My videos"}
          </h1>
          <p className="text-xs text-slate-500">
            {data.videos.length} video{data.videos.length === 1 ? "" : "s"} ·{" "}
            {formatBytes(data.usedBytes)}
          </p>
        </div>
        <button
          type="button"
          onClick={picker.open}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm"
        >
          <Camera className="h-4 w-4" /> Add video
        </button>
      </header>

      {data.videos.length === 0 ? (
        <section className="rounded-3xl bg-white p-6 text-center shadow-sm">
          <Video className="mx-auto h-10 w-10 text-emerald-600" />
          <p className="mt-2 font-bold text-slate-900">No videos yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
            {isCoach
              ? `Upload a video for ${data.player.firstName ?? "the player"} – or ask for a swing video in the chat.`
              : "Film your swing or pick a video from your photos. Your coach can watch it, slow it down and comment on the exact moment."}
          </p>
          <button
            type="button"
            onClick={picker.open}
            className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-emerald-600 px-5 font-bold text-white"
          >
            <Camera className="h-5 w-5" />{" "}
            {isCoach ? "Upload a video" : "Record or choose a video"}
          </button>
        </section>
      ) : (
        <>
          {categories.length > 1 ? (
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              <Chip active={!filter} onClick={() => setFilter(null)}>
                All
              </Chip>
              {categories.map((key) => {
                const meta = categoryMeta(key);
                return (
                  <Chip
                    key={key}
                    active={filter === key}
                    onClick={() => setFilter(key)}
                  >
                    {meta.emoji} {meta.label}
                  </Chip>
                );
              })}
            </div>
          ) : null}
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {shown.map((video) => (
              <li key={video.id}>
                <button
                  type="button"
                  onClick={() => setOpen(video.id)}
                  className="block w-full overflow-hidden rounded-2xl bg-white text-left shadow-sm"
                >
                  <VideoThumb video={video} className="aspect-[4/5] w-full" />
                  <div className="space-y-0.5 p-2.5">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {video.title}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {timeAgo(video.createdAt)}
                      {video.uploadedBy.id !== video.playerId
                        ? ` · from ${video.uploadedBy.firstName ?? "coach"}`
                        : ""}
                    </p>
                    {video.commentCount > 0 ? (
                      <p className="flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                        <MessageCircle className="h-3 w-3" />{" "}
                        {video.commentCount} comment
                        {video.commentCount === 1 ? "" : "s"}
                      </p>
                    ) : null}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {file ? (
        <VideoUploadSheet
          file={file}
          playerId={isCoach ? data.player.id : null}
          maxBytes={data.maxBytes}
          onClose={() => setFile(null)}
          onUploaded={(id) => {
            setFile(null);
            void load();
            setOpen(id);
          }}
        />
      ) : null}
      {openId ? (
        <VideoViewer
          videoId={openId}
          onClose={() => setOpen(null)}
          onChanged={() => void load()}
        />
      ) : null}
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold",
        active
          ? "bg-slate-900 text-white"
          : "bg-white text-slate-700 shadow-sm",
      )}
    >
      {children}
    </button>
  );
}
