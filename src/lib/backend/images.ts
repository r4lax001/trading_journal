import { ApiError } from "./http";
export const IMAGE_LIMIT = 3 * 1024 * 1024;
export async function readImage(request: Request) {
  const type = request.headers.get("content-type");
  if (!["image/png", "image/jpeg", "image/webp"].includes(type ?? "")) throw new ApiError(415, "INVALID_IMAGE", "Use PNG, JPEG or WebP");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "INVALID_IMAGE", "Image required");
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) {
    const { value, done } = await reader.read(); if (done) break;
    size += value.length;
    if (size > IMAGE_LIMIT) { await reader.cancel(); throw new ApiError(413, "IMAGE_TOO_LARGE", "Maximum image size is 3 MiB"); }
    chunks.push(value);
  }
  const bytes = Buffer.concat(chunks);
  const png = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp = bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (bytes.length < 12 || !(type === "image/png" && png || type === "image/jpeg" && jpeg || type === "image/webp" && webp)) throw new ApiError(400, "INVALID_IMAGE", "File does not match image type");
  return { bytes, type: type!, extension: png ? "png" : jpeg ? "jpg" : "webp" };
}
