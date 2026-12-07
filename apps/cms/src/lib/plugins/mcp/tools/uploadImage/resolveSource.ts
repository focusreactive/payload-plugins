import path from "node:path";

import { safeFetch } from "@focus-reactive/payload-plugin-guard";

import { detectMimeType } from "./detectMimeType";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const allowedHosts = () =>
  (process.env.MCP_UPLOAD_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);

async function readCapped(response: Response): Promise<Buffer> {
  if (Number(response.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES) {
    throw new Error(`The image is larger than ${MAX_UPLOAD_BYTES} bytes`);
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  for (let read = await reader?.read(); read && !read.done; read = await reader?.read()) {
    size += read.value.byteLength;
    if (size > MAX_UPLOAD_BYTES) {
      await reader?.cancel();
      throw new Error(`The image is larger than ${MAX_UPLOAD_BYTES} bytes`);
    }
    chunks.push(read.value);
  }
  return Buffer.concat(chunks);
}

export async function resolveSource(
  source: string,
  filenameOverride?: string
): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
  const hosts = allowedHosts();
  if (hosts.length === 0) {
    throw new Error("Image uploads by URL are off: set MCP_UPLOAD_ALLOWED_HOSTS on the server");
  }

  const response = await safeFetch(source, { allowedHosts: hosts });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const buffer = await readCapped(response);
  const detected = detectMimeType(buffer);
  if (!detected) {
    throw new Error("The file is not a JPEG, PNG, GIF, WebP or AVIF image");
  }

  const basename = path.basename(new URL(source).pathname);
  return {
    buffer,
    filename: filenameOverride ?? (basename || `upload-${Date.now()}.${detected.ext}`),
    mimeType: detected.mime,
  };
}
