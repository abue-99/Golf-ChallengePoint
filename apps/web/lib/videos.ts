import type { Person } from "@/lib/game";

export const VIDEO_CATEGORIES: { key: string; label: string; emoji: string }[] =
  [
    { key: "DRIVER", label: "Driver", emoji: "🏌️" },
    { key: "WOODS", label: "Woods & hybrids", emoji: "🪵" },
    { key: "IRONS", label: "Irons", emoji: "⛳" },
    { key: "WEDGES", label: "Wedges", emoji: "🎯" },
    { key: "CHIPPING", label: "Chipping", emoji: "🟢" },
    { key: "BUNKER", label: "Bunker", emoji: "🏖️" },
    { key: "PUTTING", label: "Putting", emoji: "🕳️" },
    { key: "ON_COURSE", label: "On course", emoji: "🗺️" },
    { key: "FITNESS", label: "Fitness", emoji: "💪" },
    { key: "OTHER", label: "Other", emoji: "🎬" },
  ];

export function categoryMeta(key: string | null | undefined) {
  return (
    VIDEO_CATEGORIES.find((item) => item.key === key) ??
    VIDEO_CATEGORIES[VIDEO_CATEGORIES.length - 1]
  );
}

export type VideoPerson = Person & { role?: string };

export type VideoSummary = {
  id: string;
  playerId: string;
  uploadedById: string;
  uploadedBy: VideoPerson;
  title: string;
  note: string | null;
  category: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number | null;
  hasThumbnail: boolean;
  createdAt: string;
  commentCount: number;
  lastComment: { createdAt: string; author: VideoPerson } | null;
  canEdit: boolean;
};

export type VideoFolder = {
  player: VideoPerson;
  viewerRole: "COACH" | "PLAYER";
  maxBytes: number;
  usedBytes: number;
  videos: VideoSummary[];
};

export type VideoComment = {
  id: string;
  authorId: string;
  author: VideoPerson;
  body: string;
  atSeconds: number | null;
  createdAt: string;
  mine: boolean;
};

export type VideoDetail = Omit<VideoSummary, "commentCount" | "lastComment"> & {
  player: VideoPerson;
  viewerRole: "COACH" | "PLAYER";
  comments: VideoComment[];
};

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      (data && typeof data.message === "string" && data.message) ||
        `Request failed (${res.status})`,
    );
  }
  return data as T;
}

export const videoUrl = (id: string) =>
  `/api/videos/${encodeURIComponent(id)}/stream`;
export const thumbUrl = (id: string) =>
  `/api/videos/${encodeURIComponent(id)}/thumbnail`;

export const videosApi = {
  list: (playerId?: string | null) =>
    call<VideoFolder>(
      `/api/videos${playerId ? `?playerId=${encodeURIComponent(playerId)}` : ""}`,
    ),
  detail: (id: string) =>
    call<VideoDetail>(`/api/videos/${encodeURIComponent(id)}`),
  update: (
    id: string,
    data: { title?: string; note?: string | null; category?: string },
  ) =>
    call(`/api/videos/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  remove: (id: string) =>
    call<{ ok: true }>(`/api/videos/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  comment: (id: string, body: string, atSeconds: number | null) =>
    call<VideoComment>(`/api/videos/${encodeURIComponent(id)}/comments`, {
      method: "POST",
      body: JSON.stringify({ body, atSeconds }),
    }),
  removeComment: (commentId: string) =>
    call<{ ok: true }>(
      `/api/videos/comments/${encodeURIComponent(commentId)}`,
      {
        method: "DELETE",
      },
    ),
};

/** MIME type for the upload; iPhones sometimes leave `file.type` empty. */
export function mimeOf(file: File) {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase();
  return ext === "mov"
    ? "video/quicktime"
    : ext === "webm"
      ? "video/webm"
      : ext === "m4v"
        ? "video/x-m4v"
        : "video/mp4";
}

/** Duration and a JPEG still (about 1 s in), read in the browser. */
export function probeVideo(
  file: File,
): Promise<{ duration: number | null; thumb: Blob | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    let done = false;
    const finish = (result: {
      duration: number | null;
      thumb: Blob | null;
    }) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      resolve(result);
    };
    const timeout = setTimeout(
      () => finish({ duration: null, thumb: null }),
      8000,
    );
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : null;
      video.currentTime = Math.min(1, (duration ?? 2) / 2);
      video.onseeked = () => {
        try {
          const width = 480;
          const scale = video.videoWidth ? width / video.videoWidth : 1;
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = Math.round((video.videoHeight || 270) * scale);
          canvas
            .getContext("2d")
            ?.drawImage(video, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(
            (blob) => {
              clearTimeout(timeout);
              finish({ duration, thumb: blob });
            },
            "image/jpeg",
            0.75,
          );
        } catch {
          clearTimeout(timeout);
          finish({ duration, thumb: null });
        }
      };
    };
    video.onerror = () => {
      clearTimeout(timeout);
      finish({ duration: null, thumb: null });
    };
    video.src = url;
  });
}

function putRaw(
  url: string,
  body: Blob,
  type: string,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = `Upload failed (${xhr.status})`;
      try {
        const data = JSON.parse(xhr.responseText);
        if (typeof data?.message === "string") message = data.message;
      } catch {
        // keep the default
      }
      reject(Object.assign(new Error(message), { status: xhr.status }));
    };
    xhr.onerror = () =>
      reject(new Error("Network error – check your connection"));
    xhr.onabort = () => reject(new Error("Upload cancelled"));
    xhr.send(body);
  });
}

/** Uploads a video in three steps: metadata, file (with progress), still. */
export async function uploadVideo(
  file: File,
  meta: {
    playerId?: string | null;
    title: string;
    category: string;
    note?: string | null;
  },
  onProgress?: (fraction: number) => void,
) {
  const mimeType = mimeOf(file);
  const probe = await probeVideo(file);
  const created = await call<{ id: string; maxBytes: number }>("/api/videos", {
    method: "POST",
    body: JSON.stringify({
      ...(meta.playerId ? { playerId: meta.playerId } : {}),
      title: meta.title,
      category: meta.category,
      note: meta.note ?? null,
      mimeType,
      sizeBytes: file.size,
      durationSec: probe.duration,
    }),
  });
  const fileUrl = `/api/videos/${encodeURIComponent(created.id)}/file`;
  try {
    await putRaw(fileUrl, file, mimeType, onProgress);
  } catch (err) {
    // An expired session: a JSON call refreshes the cookie, then try once more.
    if ((err as { status?: number }).status === 401) {
      await videosApi.list(meta.playerId);
      await putRaw(fileUrl, file, mimeType, onProgress);
    } else {
      throw err;
    }
  }
  if (probe.thumb) {
    await putRaw(
      `/api/videos/${encodeURIComponent(created.id)}/thumbnail`,
      probe.thumb,
      "image/jpeg",
    ).catch(() => undefined);
  }
  return created.id;
}

export function formatDuration(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds)) return "";
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function formatStamp(seconds: number) {
  const whole = Math.floor(seconds);
  const tenth = Math.floor((seconds - whole) * 10);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}.${tenth}`;
}

export function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024 * 1024)
    return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / 1024 / 1024)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
