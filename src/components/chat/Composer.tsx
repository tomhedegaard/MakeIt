"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { createClient as createBrowserSupabase } from "@/lib/supabase/client";
import { sendMessageAction } from "@/app/(app)/messages/actions";
import AudioRecorder from "./AudioRecorder";
import VideoRecorder from "./VideoRecorder";
import { Camera, Mic, Video } from "lucide-react";
import { ICON } from "@/components/ui/icon";

const CHAT_MEDIA_BUCKET = "chat-media";

/**
 * Chat composer. Asymmetric capability gate:
 *   - Members:    text, image, audio
 *   - Coaches:    text, image, audio, video
 *
 * The "video" branch is ONLY rendered when `canSendVideo` is true.
 * The DB enforces the same constraint via RLS, so this is a UX
 * affordance rather than a security boundary.
 *
 * Media uploads go straight from the browser to Supabase Storage
 * with the conversation_id as the first path segment (matches the
 * RLS policy in 0018_chat_media.sql). The server action then
 * inserts the message row referencing that path. Failure modes:
 *   - Storage upload fails: surface "Upload fejlede", don't insert
 *   - Insert fails (e.g. video from non-coach): surface "Afvist",
 *     attempt to delete the orphaned upload (best-effort)
 */
export default function Composer({
  conversationId,
  canSendVideo,
}: {
  conversationId: string;
  canSendVideo: boolean;
}) {
  const t = useTranslations("Messages.composer");
  const [text, setText] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingVideo, setRecordingVideo] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  function flashError(msg: string) {
    setError(msg);
    setTimeout(() => setError(null), 4000);
  }

  /** Map a server-action reject reason to a localized error label. */
  function reasonToLabel(reason: string | undefined): string {
    const key = `errors.${reason ?? "unknown"}`;
    return t.has(key) ? t(key) : t("errors.unknown");
  }

  /* -------------------------------------------------- *
   * Text send
   * -------------------------------------------------- */

  async function handleSendText() {
    const body = text.trim();
    if (!body || pending) return;
    setText("");
    startTransition(async () => {
      const res = await sendMessageAction({
        conversationId,
        kind: "text",
        body,
      });
      if (!res.ok) {
        setText(body); // restore
        flashError(reasonToLabel(res.reason));
      }
    });
  }

  /* -------------------------------------------------- *
   * Image — file-picker upload then insert
   * -------------------------------------------------- */

  async function handleImageFile(file: File) {
    if (pending) return;

    if (!file.type.startsWith("image/")) {
      flashError(t("errors.pickImage"));
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      flashError(t("errors.fileTooLarge"));
      return;
    }

    const supabase = createBrowserSupabase();
    if (!supabase) {
      flashError(t("errors.storageUnavailableDemo"));
      return;
    }

    const ext = (file.name.split(".").pop() ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 6) || "jpg";
    const stamp = Date.now();
    const rand = Math.random().toString(36).slice(2, 8);
    const path = `${conversationId}/${stamp}-${rand}.${ext}`;

    setError(null);
    startTransition(async () => {
      const { error: upErr } = await supabase.storage
        .from(CHAT_MEDIA_BUCKET)
        .upload(path, file, {
          cacheControl: "3600",
          contentType: file.type,
          upsert: false,
        });
      if (upErr) {
        flashError(t("errors.uploadFailedWithMessage", { message: upErr.message }));
        return;
      }

      const res = await sendMessageAction({
        conversationId,
        kind: "image",
        mediaPath: path,
        mediaMime: file.type,
      });
      if (!res.ok) {
        // Clean up the orphaned upload — RLS lets the sender delete
        // their own files (matched via messages.media_path), but
        // since the row never inserted we use direct path delete.
        await supabase.storage.from(CHAT_MEDIA_BUCKET).remove([path]).catch(() => undefined);
        flashError(reasonToLabel(res.reason));
      }
    });
  }

  /* -------------------------------------------------- *
   * Audio — Blob comes from the recorder, then upload + insert
   * -------------------------------------------------- */

  async function handleAudioSubmit(blob: Blob, durationSec: number, mime: string) {
    const supabase = createBrowserSupabase();
    if (!supabase) {
      flashError(t("errors.storageUnavailable"));
      throw new Error("no_storage");
    }
    const ext = mime.includes("mp4") ? "m4a" : mime.includes("webm") ? "webm" : "ogg";
    const stamp = Date.now();
    const rand = Math.random().toString(36).slice(2, 8);
    const path = `${conversationId}/${stamp}-${rand}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from(CHAT_MEDIA_BUCKET)
      .upload(path, blob, {
        cacheControl: "3600",
        contentType: mime,
        upsert: false,
      });
    if (upErr) {
      flashError(t("errors.uploadFailed"));
      throw upErr;
    }

    const res = await sendMessageAction({
      conversationId,
      kind: "audio",
      mediaPath: path,
      mediaMime: mime,
      mediaDurationSec: durationSec,
    });
    if (!res.ok) {
      await supabase.storage.from(CHAT_MEDIA_BUCKET).remove([path]).catch(() => undefined);
      flashError(reasonToLabel(res.reason));
      throw new Error(res.reason ?? "send_failed");
    }
    setRecording(false);
  }

  /* -------------------------------------------------- *
   * Video — Blob comes from the live recorder, then upload + insert
   * -------------------------------------------------- */

  async function handleVideoSubmit(blob: Blob, durationSec: number, mime: string) {
    const supabase = createBrowserSupabase();
    if (!supabase) {
      flashError(t("errors.storageUnavailable"));
      throw new Error("no_storage");
    }
    const ext = mime.includes("mp4")
      ? "mp4"
      : mime.includes("webm")
      ? "webm"
      : "mov";
    const stamp = Date.now();
    const rand = Math.random().toString(36).slice(2, 8);
    const path = `${conversationId}/${stamp}-${rand}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from(CHAT_MEDIA_BUCKET)
      .upload(path, blob, {
        cacheControl: "3600",
        contentType: mime,
        upsert: false,
      });
    if (upErr) {
      flashError(t("errors.uploadFailed"));
      throw upErr;
    }

    const res = await sendMessageAction({
      conversationId,
      kind: "video",
      mediaPath: path,
      mediaMime: mime,
      mediaDurationSec: durationSec,
    });
    if (!res.ok) {
      await supabase.storage.from(CHAT_MEDIA_BUCKET).remove([path]).catch(() => undefined);
      flashError(reasonToLabel(res.reason));
      throw new Error(res.reason ?? "send_failed");
    }
    setRecordingVideo(false);
  }

  /* -------------------------------------------------- *
   * Render
   * -------------------------------------------------- */

  if (recording) {
    return (
      <div className="border-t hairline px-4 py-3">
        <AudioRecorder
          onCancel={() => setRecording(false)}
          onSubmit={handleAudioSubmit}
          busy={pending}
        />
        {error ? (
          <p role="alert" className="mt-2 text-meta text-danger">{error}</p>
        ) : null}
      </div>
    );
  }

  if (recordingVideo) {
    return (
      <div className="border-t hairline px-4 py-3">
        <VideoRecorder
          onCancel={() => setRecordingVideo(false)}
          onSubmit={handleVideoSubmit}
          busy={pending}
        />
        {error ? (
          <p role="alert" className="mt-2 text-meta text-danger">{error}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="border-t hairline px-3 py-3 flex items-end gap-2">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImageFile(f);
          e.target.value = "";
        }}
      />

      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={() => {
            if (!pending) imageInputRef.current?.click();
          }}
          aria-disabled={pending}
          className="btn btn-sm btn-ghost"
          aria-label={t("imageAria")}
          title={t("imageTitle")}
        >
          <Camera {...ICON} className="size-5" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (!pending) setRecording(true);
          }}
          aria-disabled={pending}
          className="btn btn-sm btn-ghost"
          aria-label={t("audioAria")}
          title={t("audioTitle")}
        >
          <Mic {...ICON} className="size-5" />
        </button>
        {canSendVideo ? (
          <button
            type="button"
            onClick={() => {
              if (!pending) setRecordingVideo(true);
            }}
            aria-disabled={pending}
            className="btn btn-sm btn-ghost"
            aria-label={t("videoAria")}
            title={t("videoTitle")}
          >
            <Video {...ICON} className="size-5" />
          </button>
        ) : null}
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSendText();
          }
        }}
        placeholder={t("placeholder")}
        rows={2}
        className="flex-1 min-w-0 resize-none rounded-tile border hairline px-3 py-2 text-copy bg-bg focus:outline-none focus:border-line-bright"
        readOnly={pending}
      />

      <button
        type="button"
        onClick={handleSendText}
        disabled={!text.trim()}
        aria-disabled={pending}
        className="btn btn-primary btn-sm self-end"
      >
        {pending ? t("sending") : t("send")}
      </button>

      {error ? (
        <p role="alert" className="absolute mt-2 text-meta text-danger">{error}</p>
      ) : null}
    </div>
  );
}
