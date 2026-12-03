import { expect, it } from "vitest";
import { readImage, IMAGE_LIMIT } from "@/lib/backend/images";
function request(bytes: Uint8Array, type = "image/png") { return new Request("http://localhost", { method: "POST", headers: { "Content-Type": type }, body: Buffer.from(bytes) }); }
it("accepts a PNG header", async () => {
  const bytes = Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0]);
  expect((await readImage(request(bytes))).extension).toBe("png");
});
it("rejects spoofed MIME and SVG", async () => {
  await expect(readImage(request(new TextEncoder().encode('<svg onload="alert(1)"/>')))).rejects.toMatchObject({ status: 400 });
  await expect(readImage(request(new Uint8Array(12), "image/svg+xml"))).rejects.toMatchObject({ status: 415 });
});
it("caps streamed uploads even without Content-Length", async () => {
  await expect(readImage(request(new Uint8Array(IMAGE_LIMIT + 1)))).rejects.toMatchObject({ status: 413 });
});
