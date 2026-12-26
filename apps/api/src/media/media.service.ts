import { createHash, randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { eq } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { ApiError } from "../lib/errors.js";
import { mediaAssets, mediaVariants } from "../db/schema/media.js";

/**
 * Media storage service (built Phase 4 for finance documents, completed
 * Phase 5 as the media library). Two storage classes (ADR-0005):
 *  - public: web-served images with resized variants (metadata stripped)
 *  - private: financial documents — original bytes preserved, NEVER
 *    web-served; downloads stream through authorised endpoints only.
 * Type detection uses magic bytes / image decoding, never client filenames.
 */

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export interface MediaRoots {
  publicRoot: string;
  privateRoot: string;
}

const IMAGE_FORMATS: Record<string, string> = {
  jpeg: "jpg",
  png: "png",
  webp: "webp",
  gif: "gif",
  avif: "avif",
  tiff: "tiff",
};

export interface DetectedMedia {
  mime: string;
  ext: string;
  isImage: boolean;
  width?: number;
  height?: number;
}

export async function detectMedia(buffer: Buffer): Promise<DetectedMedia> {
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new ApiError("VALIDATION", `File exceeds ${MAX_UPLOAD_BYTES} bytes limit.`);
  }
  // PDF magic
  if (buffer.subarray(0, 5).toString("latin1") === "%PDF-") {
    return { mime: "application/pdf", ext: "pdf", isImage: false };
  }
  try {
    const meta = await sharp(buffer).metadata();
    const ext = meta.format ? IMAGE_FORMATS[meta.format] : undefined;
    if (ext && meta.format) {
      return {
        mime: meta.format === "jpeg" ? "image/jpeg" : `image/${meta.format}`,
        ext,
        isImage: true,
        ...(meta.width ? { width: meta.width } : {}),
        ...(meta.height ? { height: meta.height } : {}),
      };
    }
  } catch {
    // fall through to rejection
  }
  throw new ApiError("VALIDATION", "Unsupported file type. Images and PDF only.");
}

function rootFor(roots: MediaRoots, storageClass: "public" | "private"): string {
  return storageClass === "public" ? roots.publicRoot : roots.privateRoot;
}

/** Traversal-safe path resolution inside a storage root. */
export function resolveStoredPath(
  roots: MediaRoots,
  storageClass: "public" | "private",
  relativePath: string,
): string {
  const root = path.resolve(rootFor(roots, storageClass));
  const resolved = path.resolve(root, relativePath);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new ApiError("VALIDATION", "Invalid media path.");
  }
  return resolved;
}

export interface StoreMediaInput {
  storageClass: "public" | "private";
  uploadedById?: string | null;
  altText?: string | null;
  /** Restrict kinds (finance documents: pdf+images; library: images+pdf). */
  allowPdf?: boolean;
}

export async function storeMedia(
  db: Database,
  roots: MediaRoots,
  buffer: Buffer,
  input: StoreMediaInput,
): Promise<typeof mediaAssets.$inferSelect> {
  const detected = await detectMedia(buffer);
  if (!detected.isImage && detected.mime === "application/pdf" && input.allowPdf === false) {
    throw new ApiError("VALIDATION", "PDF uploads are not allowed here.");
  }
  const id = randomUUID();
  const relDir = input.storageClass === "public" ? "public" : "private";
  const relativePath = `${relDir}/${id}.${detected.ext}`;
  const absPath = resolveStoredPath(roots, input.storageClass, relativePath);
  await mkdir(path.dirname(absPath), { recursive: true });

  const checksumSha256 = createHash("sha256").update(buffer).digest("hex");

  if (input.storageClass === "public" && detected.isImage) {
    // Re-encode (strips EXIF/metadata) as the stored original.
    const encoded = await sharp(buffer).rotate().jpeg({ quality: 88 }).toBuffer();
    await writeFile(absPath, encoded);
    const [asset] = await db.insert(mediaAssets).values({
      id,
      storageClass: "public",
      relativePath,
      mime: detected.mime,
      sizeBytes: encoded.length,
      width: detected.width ?? null,
      height: detected.height ?? null,
      altText: input.altText ?? null,
      checksumSha256,
      uploadedById: input.uploadedById ?? null,
    }).returning();

    // Variants: thumb/card/hero (never upscale beyond original).
    const variants: Array<[string, number]> = [["thumb", 320], ["card", 800], ["hero", 1600]];
    for (const [name, width] of variants) {
      if (detected.width && detected.width <= width && name !== "thumb") continue;
      const out = await sharp(buffer).rotate().resize({ width, withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
      const vRel = `${relDir}/${id}-${name}.jpg`;
      await writeFile(resolveStoredPath(roots, "public", vRel), out);
      const vMeta = await sharp(out).metadata();
      await db.insert(mediaVariants).values({
        assetId: id, variant: name, relativePath: vRel,
        width: vMeta.width ?? null, height: vMeta.height ?? null,
      });
    }
    return asset!;
  }

  // Private documents + public PDFs: preserve original bytes verbatim.
  await writeFile(absPath, buffer);
  const [asset] = await db.insert(mediaAssets).values({
    id,
    storageClass: input.storageClass,
    relativePath,
    mime: detected.mime,
    sizeBytes: buffer.length,
    width: detected.width ?? null,
    height: detected.height ?? null,
    altText: input.altText ?? null,
    checksumSha256,
    uploadedById: input.uploadedById ?? null,
  }).returning();
  return asset!;
}

export async function deleteMedia(
  db: Database,
  roots: MediaRoots,
  mediaId: string,
): Promise<void> {
  const [asset] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, mediaId)).limit(1);
  if (!asset) throw new ApiError("NOT_FOUND", "Media not found.");
  const variants = await db.select().from(mediaVariants).where(eq(mediaVariants.assetId, mediaId));
  await db.delete(mediaAssets).where(eq(mediaAssets.id, mediaId));
  const cls = asset.storageClass as "public" | "private";
  await rm(resolveStoredPath(roots, cls, asset.relativePath), { force: true }).catch(() => undefined);
  for (const v of variants) {
    await rm(resolveStoredPath(roots, cls, v.relativePath), { force: true }).catch(() => undefined);
  }
}
