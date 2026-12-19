"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CalendarPlus,
  Check,
  ListPlus,
  MessageCircle,
  Play,
  Video,
} from "lucide-react";
import { Sheet } from "./bits";
import { openMission } from "./MissionPlayer";
import VideoUploadSheet from "@/components/videos/VideoUploadSheet";
import type { GamePath } from "@/lib/game";

const TILE =
  "flex min-w-0 flex-col items-center gap-1.5 rounded-2xl py-1 text-center active:scale-95 transition-transform";
const ICON =
  "flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm";
const LABEL = "line-clamp-2 text-[11px] font-semibold leading-tight text-slate-700";

function Tile({
  icon,
  label,
  tint,
  href,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  tint: string;
  href?: string;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className={`${ICON} ${tint}`}>{icon}</span>
      <span className={LABEL}>{label}</span>
    </>
  );
  return href ? (
    <Link href={href} className={TILE}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={TILE}>
      {body}
    </button>
  );
}

/**
 * The player's most used actions in one row below the header: record a
 * swing, add a round, play the next lesson, new to-do, plan practice, chat.
 */
export default function QuickActions({ path }: { path: GamePath | null }) {
  const router = useRouter();
  const camera = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploaded, setUploaded] = useState<{ id: string; title: string } | null>(
    null,
  );
  const next = path?.next ?? null;

  return (
    <section aria-label="Quick actions" className="rounded-3xl bg-white p-3 shadow-sm">
      {/* Opens the camera straight away on the phone. */}
      <input
        ref={camera}
        type="file"
        accept="video/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = "";
          if (picked) setFile(picked);
        }}
      />
      <div className="grid grid-cols-6 gap-1">
        <Tile
          icon={<Video className="h-6 w-6" />}
          label="Record swing"
          tint="bg-rose-100 text-rose-700"
          onClick={() => camera.current?.click()}
        />
        <Tile
          icon={<BarChart3 className="h-6 w-6" />}
          label="Add round"
          tint="bg-sky-100 text-sky-700"
          href="/rounds?new=1"
        />
        <Tile
          icon={<Play className="h-6 w-6 fill-current" />}
          label={next ? "Play lesson" : "Lessons"}
          tint="bg-emerald-100 text-emerald-700"
          onClick={() => (next ? openMission(next.id) : router.push("/player"))}
        />
        <Tile
          icon={<ListPlus className="h-6 w-6" />}
          label={"New to\u2011do"}
          tint="bg-amber-100 text-amber-700"
          href="/todos?new=1"
        />
        <Tile
          icon={<CalendarPlus className="h-6 w-6" />}
          label="Plan practice"
          tint="bg-violet-100 text-violet-700"
          href="/calendar?practice=1"
        />
        <Tile
          icon={<MessageCircle className="h-6 w-6" />}
          label="Chat coach"
          tint="bg-slate-100 text-slate-700"
          href="/messages"
        />
      </div>

      {file ? (
        <VideoUploadSheet
          file={file}
          playerId={null}
          onClose={() => setFile(null)}
          onUploaded={(id, title) => {
            setFile(null);
            setUploaded({ id, title });
          }}
        />
      ) : null}

      {uploaded ? (
        <Sheet
          title="Video saved"
          onClose={() => setUploaded(null)}
          footer={
            <div className="grid gap-2">
              <button
                type="button"
                onClick={() =>
                  router.push(`/messages?video=${encodeURIComponent(uploaded.id)}`)
                }
                className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-600 font-bold text-white"
              >
                <MessageCircle className="h-5 w-5" /> Send to my coach
              </button>
              <button
                type="button"
                onClick={() =>
                  router.push(`/videos?open=${encodeURIComponent(uploaded.id)}`)
                }
                className="min-h-12 rounded-2xl bg-slate-100 font-semibold text-slate-700"
              >
                Open video
              </button>
            </div>
          }
        >
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <Check className="h-5 w-5 text-emerald-600" />
            “{uploaded.title}” is in your video folder.
          </p>
        </Sheet>
      ) : null}
    </section>
  );
}
