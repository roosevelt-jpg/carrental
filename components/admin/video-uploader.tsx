"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export function VideoUploader({
  vehicleId,
  videoUrls,
}: {
  vehicleId: string;
  videoUrls: string[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [videos, setVideos] = useState(videoUrls);
  const inputRef = useRef<HTMLInputElement>(null);

  async function onUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const form = new FormData();
      Array.from(files).forEach((file) => form.append("videos", file));
      const res = await fetch(`/api/admin/vehicles/${vehicleId}/videos`, {
        method: "POST",
        body: form,
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error ?? "The videos could not be uploaded. Please try again.");
        return;
      }
      setVideos(body.vehicle.videoUrls);
      setStatus(
        `Uploaded ${body.uploaded?.length ?? 0} video(s). ${
          body.mediaSyncQueued ? "WhatsApp media sync queued." : "WhatsApp sync will retry automatically."
        }`,
      );
      router.refresh();
    } catch {
      setError("The upload was interrupted. Please check your connection and try again.");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  return (
    <section className="rounded-xl border border-line bg-panel p-6">
      <h2 className="font-serif text-2xl">Videos</h2>
      <p className="mt-2 text-sm text-muted">
        Upload short walkthrough clips the agent can send when a customer asks to see
        the car in motion.
      </p>
      <div className="mt-4">
        <label htmlFor="videos">Add videos</label>
        <input
          ref={inputRef}
          id="videos"
          type="file"
          accept="video/mp4"
          multiple
          disabled={busy}
          onChange={onUpload}
          className="sr-only"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="mt-2 rounded-full bg-gold px-5 py-3 text-sm font-semibold text-ink transition hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? "Uploading videos…" : "Choose videos"}
        </button>
        <p className="mt-2 text-xs text-muted">MP4 only · 50 MB each · 6 videos maximum</p>
      </div>
      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      {status ? <p className="mt-3 text-sm text-ok">{status}</p> : null}
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {videos.length === 0 ? (
          <p className="col-span-full text-sm text-muted">No videos yet.</p>
        ) : (
          videos.map((url, index) => (
            <video
              key={url}
              controls
              preload="metadata"
              aria-label={`Vehicle video ${index + 1}`}
              className="aspect-video w-full rounded-lg border border-line object-cover"
              src={url}
            />
          ))
        )}
      </div>
    </section>
  );
}
