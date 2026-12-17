"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MessageCircle,
  Pause,
  Pencil,
  Play,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { personName, timeAgo } from "@/lib/game";
import { Overlay, PersonAvatar, Sheet } from "@/components/game/bits";
import {
  categoryMeta,
  formatStamp,
  VIDEO_CATEGORIES,
  videosApi,
  videoUrl,
  type VideoDetail,
} from "@/lib/videos";

const SPEEDS = [0.25, 0.5, 1];
const FRAME = 1 / 30;

/**
 * Full-screen player with slow motion, frame steps and comments at a point
 * in time. Coach and player see the same comments.
 */
export default function VideoViewer({
  videoId,
  onClose,
  onChanged,
}: {
  videoId: string;
  onClose: () => void;
  /** After edit/delete/comment, so lists can refresh. */
  onChanged?: () => void;
}) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [detail, setDetail] = useState<VideoDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [draft, setDraft] = useState("");
  const [atTime, setAtTime] = useState(true);
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    try {
      setDetail(await videosApi.detail(videoId));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Video could not be loaded",
      );
    }
  }, [videoId]);

  useEffect(() => {
    let active = true;
    videosApi
      .detail(videoId)
      .then((data) => active && setDetail(data))
      .catch(
        (err: unknown) =>
          active &&
          setError(
            err instanceof Error ? err.message : "Video could not be loaded",
          ),
      );
    return () => {
      active = false;
    };
  }, [videoId]);

  const seek = (seconds: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.pause();
    el.currentTime = Math.max(0, Math.min(el.duration || seconds, seconds));
    setTime(el.currentTime);
  };
  const toggle = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  };
  const changeSpeed = (value: number) => {
    setSpeed(value);
    if (videoRef.current) videoRef.current.playbackRate = value;
  };

  async function send() {
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    try {
      const comment = await videosApi.comment(
        videoId,
        body,
        atTime ? (videoRef.current?.currentTime ?? time) : null,
      );
      setDetail((current) =>
        current
          ? {
              ...current,
              comments: [...current.comments, comment].sort(
                (a, b) =>
                  (a.atSeconds ?? Number.MAX_VALUE) -
                    (b.atSeconds ?? Number.MAX_VALUE) ||
                  a.createdAt.localeCompare(b.createdAt),
              ),
            }
          : current,
      );
      setDraft("");
      onChanged?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Comment could not be sent",
      );
    } finally {
      setSending(false);
    }
  }

  async function removeComment(id: string) {
    try {
      await videosApi.removeComment(id);
      setDetail((current) =>
        current
          ? {
              ...current,
              comments: current.comments.filter((item) => item.id !== id),
            }
          : current,
      );
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete");
    }
  }

  async function removeVideo() {
    try {
      await videosApi.remove(videoId);
      onChanged?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete");
    }
  }

  const meta = categoryMeta(detail?.category);
  const length = duration || detail?.durationSec || 0;

  return (
    <Overlay label="Video" onClose={onClose} className="bg-slate-950">
      <div className="flex h-full flex-col lg:flex-row">
        {/* Video + controls */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            className="flex items-center gap-2 px-2 py-2 text-white"
            style={{ paddingTop: "calc(0.5rem + env(safe-area-inset-top))" }}
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"
            >
              <X className="h-6 w-6" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">
                {detail?.title ?? "Video"}
              </p>
              {detail ? (
                <p className="truncate text-xs text-white/60">
                  {meta.emoji} {meta.label} · {personName(detail.uploadedBy)} ·{" "}
                  {timeAgo(detail.createdAt)}
                </p>
              ) : null}
            </div>
            {detail ? (
              <button
                type="button"
                onClick={() =>
                  router.push(
                    detail.viewerRole === "COACH"
                      ? `/messages?with=${encodeURIComponent(detail.player.id)}&video=${encodeURIComponent(detail.id)}`
                      : `/messages?video=${encodeURIComponent(detail.id)}`,
                  )
                }
                className="flex min-h-11 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-bold hover:bg-white/20"
              >
                <MessageCircle className="h-4 w-4" />
                <span className="hidden sm:inline">Send in chat</span>
                <span className="sm:hidden">Chat</span>
              </button>
            ) : null}
            {detail?.canEdit ? (
              <>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  aria-label="Edit video"
                  className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"
                >
                  <Pencil className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Delete video"
                  className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              </>
            ) : null}
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center bg-black">
            <video
              ref={videoRef}
              src={videoUrl(videoId)}
              playsInline
              preload="metadata"
              className="max-h-full max-w-full"
              onClick={toggle}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
              onLoadedMetadata={(event) => {
                event.currentTarget.playbackRate = speed;
                if (Number.isFinite(event.currentTarget.duration)) {
                  setDuration(event.currentTarget.duration);
                }
              }}
            />
          </div>

          {/* Scrubber with comment markers */}
          <div className="px-4 pt-3">
            <div className="relative">
              <input
                type="range"
                min={0}
                max={length || 1}
                step={0.01}
                value={time}
                aria-label="Position"
                onChange={(event) => seek(Number(event.target.value))}
                className="h-8 w-full accent-emerald-400"
              />
              {detail && length
                ? detail.comments
                    .filter((comment) => comment.atSeconds !== null)
                    .map((comment) => (
                      <span
                        key={comment.id}
                        className="pointer-events-none absolute -top-1 h-2 w-2 -translate-x-1/2 rounded-full bg-amber-400"
                        style={{
                          left: `${Math.min(100, ((comment.atSeconds ?? 0) / length) * 100)}%`,
                        }}
                      />
                    ))
                : null}
            </div>
          </div>
          <div
            className="flex items-center justify-center gap-2 px-3 pb-3 text-white"
            style={{
              paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))",
            }}
          >
            <button
              type="button"
              onClick={() => seek((videoRef.current?.currentTime ?? 0) - FRAME)}
              aria-label="One frame back"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={toggle}
              aria-label={playing ? "Pause" : "Play"}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white"
            >
              {playing ? (
                <Pause className="h-7 w-7" />
              ) : (
                <Play className="h-7 w-7 translate-x-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => seek((videoRef.current?.currentTime ?? 0) + FRAME)}
              aria-label="One frame forward"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
            <span className="w-16 text-center font-mono text-xs text-white/70">
              {formatStamp(time)}
            </span>
            <div className="flex rounded-full bg-white/10 p-1">
              {SPEEDS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => changeSpeed(value)}
                  className={cn(
                    "h-10 min-w-11 rounded-full px-2 text-xs font-bold",
                    speed === value
                      ? "bg-white text-slate-900"
                      : "text-white/80",
                  )}
                >
                  {value === 1 ? "1×" : `${value}×`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Comments */}
        <div className="flex max-h-[45dvh] min-h-0 flex-col bg-white lg:max-h-none lg:w-[380px]">
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {error ? <p className="text-sm text-rose-700">{error}</p> : null}
            {!detail ? (
              <p className="flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading…
              </p>
            ) : (
              <>
                {detail.note ? (
                  <p className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-700">
                    {detail.note}
                  </p>
                ) : null}
                {detail.comments.length === 0 ? (
                  <p className="flex items-center gap-2 text-sm text-slate-500">
                    <MessageCircle className="h-4 w-4" /> No comments yet. Pause
                    at a moment and comment on it.
                  </p>
                ) : null}
                {detail.comments.map((comment) => (
                  <div key={comment.id} className="flex gap-2.5">
                    <PersonAvatar person={comment.author} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-slate-500">
                        <span className="font-semibold text-slate-800">
                          {personName(comment.author)}
                        </span>
                        {comment.author.role && comment.author.role !== "PLAYER"
                          ? " · Coach"
                          : ""}
                        {" · "}
                        {timeAgo(comment.createdAt)}
                      </p>
                      <p className="whitespace-pre-wrap break-words text-sm text-slate-800">
                        {comment.atSeconds !== null ? (
                          <button
                            type="button"
                            onClick={() => seek(comment.atSeconds ?? 0)}
                            className="mr-1.5 inline-flex min-h-7 items-center gap-1 rounded-full bg-amber-100 px-2 align-middle text-xs font-bold text-amber-900"
                          >
                            <Clock className="h-3 w-3" />{" "}
                            {formatStamp(comment.atSeconds)}
                          </button>
                        ) : null}
                        {comment.body}
                      </p>
                    </div>
                    {comment.mine ? (
                      <button
                        type="button"
                        onClick={() => void removeComment(comment.id)}
                        aria-label="Delete comment"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </>
            )}
          </div>
          <form
            className="border-t border-slate-100 p-2"
            style={{
              paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom))",
            }}
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <button
              type="button"
              onClick={() => setAtTime((value) => !value)}
              aria-pressed={atTime}
              className={cn(
                "mb-1.5 inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold",
                atTime
                  ? "bg-amber-100 text-amber-900"
                  : "bg-slate-100 text-slate-500",
              )}
            >
              <Clock className="h-3.5 w-3.5" />
              {atTime ? `At ${formatStamp(time)}` : "Whole video"}
            </button>
            <div className="flex items-end gap-2">
              <textarea
                value={draft}
                rows={1}
                maxLength={1000}
                placeholder="Comment…"
                onFocus={() => videoRef.current?.pause()}
                onChange={(event) => setDraft(event.target.value)}
                className="max-h-28 min-h-11 flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[16px] leading-snug outline-none focus:border-emerald-400 focus:bg-white md:text-sm"
              />
              <button
                type="submit"
                disabled={!draft.trim() || sending}
                aria-label="Send comment"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white disabled:opacity-40"
              >
                {sending ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Send className="h-5 w-5" />
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {editing && detail ? (
        <EditSheet
          detail={detail}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            void load();
            onChanged?.();
          }}
        />
      ) : null}
      {confirmDelete ? (
        <Sheet
          title="Delete this video?"
          onClose={() => setConfirmDelete(false)}
          footer={
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-12 flex-1 rounded-2xl bg-slate-100 font-bold text-slate-700"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={() => void removeVideo()}
                className="min-h-12 flex-1 rounded-2xl bg-rose-600 font-bold text-white"
              >
                Delete
              </button>
            </div>
          }
        >
          <p className="text-sm text-slate-600">
            The video and its comments are removed for everyone. This cannot be
            undone.
          </p>
        </Sheet>
      ) : null}
    </Overlay>
  );
}

function EditSheet({
  detail,
  onClose,
  onSaved,
}: {
  detail: VideoDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(detail.title);
  const [category, setCategory] = useState(detail.category);
  const [note, setNote] = useState(detail.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    setSaving(true);
    try {
      await videosApi.update(detail.id, {
        title,
        category,
        note: note.trim() || null,
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
      setSaving(false);
    }
  }
  return (
    <Sheet
      title="Edit video"
      onClose={onClose}
      footer={
        <div className="space-y-2">
          {error ? <p className="text-sm text-rose-700">{error}</p> : null}
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="min-h-12 w-full rounded-2xl bg-emerald-600 font-bold text-white disabled:opacity-50"
          >
            Save
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <input
          value={title}
          maxLength={80}
          onChange={(event) => setTitle(event.target.value)}
          className="h-12 w-full rounded-xl border border-slate-200 px-3 text-[16px] outline-none focus:border-emerald-500"
        />
        <div className="flex flex-wrap gap-2">
          {VIDEO_CATEGORIES.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setCategory(item.key)}
              className={cn(
                "min-h-10 rounded-full px-3 text-sm font-semibold",
                category === item.key
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 text-slate-700",
              )}
            >
              {item.emoji} {item.label}
            </button>
          ))}
        </div>
        <textarea
          value={note}
          maxLength={1000}
          rows={3}
          placeholder="Note"
          onChange={(event) => setNote(event.target.value)}
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[16px] outline-none focus:border-emerald-500"
        />
      </div>
    </Sheet>
  );
}
