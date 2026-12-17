"use client";

import { useEffect, useMemo, useState } from "react";
import { UploadCloud } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet } from "@/components/game/bits";
import { formatBytes, uploadVideo, VIDEO_CATEGORIES } from "@/lib/videos";

function defaultTitle(file: File) {
  const base = file.name.replace(/\.[^.]+$/, "");
  // Phone names (IMG_1234, trim.ABC…) say nothing – use the date instead.
  if (
    /^(img|mov|vid|trim|rpreplay|pxl)[_.\-\d]/i.test(base) ||
    base.length > 40
  ) {
    return `Swing ${new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
  }
  return base.slice(0, 80);
}

/**
 * Title, category and note for a picked video, then the upload with progress.
 * `playerId` is set when a coach uploads into a player's folder.
 */
export default function VideoUploadSheet({
  file,
  playerId,
  maxBytes,
  onClose,
  onUploaded,
}: {
  file: File;
  playerId: string | null;
  maxBytes?: number;
  onClose: () => void;
  onUploaded: (videoId: string, title: string) => void;
}) {
  const [title, setTitle] = useState(() => defaultTitle(file));
  const [category, setCategory] = useState("OTHER");
  const [note, setNote] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const preview = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(preview), [preview]);
  const tooLarge = maxBytes !== undefined && file.size > maxBytes;
  const uploading = progress !== null;

  async function upload() {
    setError(null);
    setProgress(0);
    try {
      const id = await uploadVideo(
        file,
        {
          playerId,
          title: title.trim() || "Video",
          category,
          note: note.trim() || null,
        },
        (fraction) => setProgress(fraction),
      );
      onUploaded(id, title.trim() || "Video");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setProgress(null);
    }
  }

  return (
    <Sheet
      title="New video"
      onClose={uploading ? () => undefined : onClose}
      footer={
        <div className="space-y-2">
          {error ? (
            <p className="text-sm font-medium text-rose-700">{error}</p>
          ) : null}
          {uploading ? (
            <div className="space-y-1">
              <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.round((progress ?? 0) * 100)}%` }}
                />
              </div>
              <p className="text-center text-xs text-slate-500">
                {progress !== null && progress >= 0.999
                  ? "Finishing…"
                  : `Uploading ${Math.round((progress ?? 0) * 100)}% – keep this screen open`}
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void upload()}
              disabled={tooLarge}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-base font-bold text-white disabled:opacity-50"
            >
              <UploadCloud className="h-5 w-5" /> Upload video
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <video
          src={preview}
          className="max-h-56 w-full rounded-2xl bg-black object-contain"
          playsInline
          muted
          controls
        />
        <p
          className={cn(
            "text-xs",
            tooLarge ? "font-semibold text-rose-700" : "text-slate-500",
          )}
        >
          {formatBytes(file.size)}
          {tooLarge && maxBytes
            ? ` – too large (max ${formatBytes(maxBytes)}). Trim the video on your phone first.`
            : ""}
        </p>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-500">
            Title
          </span>
          <input
            value={title}
            maxLength={80}
            disabled={uploading}
            onChange={(event) => setTitle(event.target.value)}
            className="h-12 w-full rounded-xl border border-slate-200 px-3 text-[16px] outline-none focus:border-emerald-500"
          />
        </label>
        <div>
          <span className="mb-1 block text-xs font-semibold text-slate-500">
            What is it?
          </span>
          <div className="flex flex-wrap gap-2">
            {VIDEO_CATEGORIES.map((item) => (
              <button
                key={item.key}
                type="button"
                disabled={uploading}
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
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-500">
            Note (optional)
          </span>
          <textarea
            value={note}
            maxLength={1000}
            rows={2}
            disabled={uploading}
            placeholder="e.g. 7-iron, face-on, feels like I'm coming over the top"
            onChange={(event) => setNote(event.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[16px] outline-none focus:border-emerald-500"
          />
        </label>
      </div>
    </Sheet>
  );
}
