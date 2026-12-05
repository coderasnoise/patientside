/** 25 MB: larger files stay on the phone; the panel shows a note instead. Same as the bucket limit. */
export const MAX_MEDIA_BYTES = 25 * 1024 * 1024;

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "application/pdf": "pdf",
};

export function extensionFor(mime: string): string {
  const base = mime.split(";")[0].trim().toLowerCase();
  return EXT[base] ?? "bin";
}

/** Storage path inside the private 'wa-media' bucket. Ids only: no names or phone numbers in paths. */
export function mediaPath(numberId: string, waMessageId: string, mime: string, at: Date = new Date()): string {
  const month = at.toISOString().slice(0, 7);
  const safeId = waMessageId.replace(/[^A-Za-z0-9_-]/g, "_");
  return `${numberId}/${month}/${safeId}.${extensionFor(mime)}`;
}
