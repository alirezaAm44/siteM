<?php
namespace App\Services;

use App\Models\MediaAsset;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * Secure upload pipeline (parity with the original media.service, audit F-01):
 *  - type detection from MAGIC BYTES (finfo + getimagesize), never from the
 *    client-supplied name/extension or $_FILES mime;
 *  - images are re-encoded through GD when available, which strips appended
 *    polyglot payloads (PNG+script) and metadata;
 *  - SVG is rejected (scriptable image format);
 *  - files are stored under server-generated UUID names on public/private
 *    disks; private files are never web-accessible directly;
 *  - any rejection is a clean ValidationException (HTTP 422), never a 500.
 */
class MediaService
{
    public const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

    private const IMAGE_MIMES = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];

    public function __construct(private readonly AuditService $audit)
    {
    }

    /**
     * @param  array{alt_fa?:?string,alt_en?:?string,alt_ar?:?string}  $alt
     * @throws ValidationException
     */
    public function store(UploadedFile $file, string $visibility, ?int $campaignId, ?User $uploader, array $alt = []): MediaAsset
    {
        if (!$file->isValid()) {
            throw ValidationException::withMessages([
                'file' => ['The uploaded file could not be processed.'],
            ]);
        }
        if ($file->getSize() > self::MAX_BYTES) {
            throw ValidationException::withMessages([
                'file' => ['File exceeds the 10 MB limit.'],
            ]);
        }

        $path = $file->getRealPath();
        $bytes = file_get_contents($path);
        if ($bytes === false || $bytes === '') {
            throw ValidationException::withMessages([
                'file' => ['The uploaded file is empty or unreadable.'],
            ]);
        }

        // Strip any bytes appended after the PNG IEND chunk (polyglot
        // payloads) before detection/GD decoding, so strict libpng
        // builds cannot reject or mis-handle trailing garbage.
        if (str_starts_with($bytes, "\x89PNG\r\n\x1a\n")) {
            $bytes = $this->truncatePngAfterIend($bytes);
        }

        $finfoMime = function_exists('mime_content_type') ? mime_content_type($path) : $file->getMimeType();

        $isPdf = $finfoMime === 'application/pdf' && str_starts_with(substr($bytes, 0, 1024), '%PDF-');
        $imageInfo = @getimagesizefromstring($bytes);
        $detectedImageMime = $imageInfo['mime'] ?? null;

        $isImage = $detectedImageMime !== null
            && isset(self::IMAGE_MIMES[$detectedImageMime])
            && $finfoMime === $detectedImageMime;

        if (!$isImage && !$isPdf) {
            throw ValidationException::withMessages([
                'file' => ['Unsupported file type. Images (JPEG/PNG/WebP/GIF) and PDF only.'],
            ]);
        }

        $width = $isImage ? (int) $imageInfo[0] : null;
        $height = $isImage ? (int) $imageInfo[1] : null;
        if ($isImage && $width !== null && $height !== null && $width * $height > 25_000_000) {
            throw ValidationException::withMessages([
                'file' => ['Image dimensions are too large.'],
            ]);
        }
        $storedBytes = $bytes;

        if ($isImage && extension_loaded('gd')) {
            $storedBytes = $this->reEncodeImage($bytes, $detectedImageMime);
        }

        $ext = $isPdf ? 'pdf' : self::IMAGE_MIMES[$detectedImageMime];
        $mime = $isPdf ? 'application/pdf' : $detectedImageMime;
        $disk = $visibility === 'private' ? 'private_media' : 'public_media';
        $storagePath = $visibility.'/'.\Illuminate\Support\Str::uuid().'.'.$ext;

        Storage::disk($disk)->put($storagePath, $storedBytes);

        $asset = MediaAsset::create([
            'visibility' => $visibility,
            'disk' => $disk,
            'path' => $storagePath,
            'original_name' => mb_substr(basename((string) $file->getClientOriginalName()), 0, 255),
            'mime' => $mime,
            'size_bytes' => strlen($storedBytes),
            'width' => $width,
            'height' => $height,
            'alt_fa' => $alt['alt_fa'] ?? null,
            'alt_en' => $alt['alt_en'] ?? null,
            'alt_ar' => $alt['alt_ar'] ?? null,
            'campaign_id' => $campaignId,
            'uploaded_by' => $uploader?->id,
        ]);

        $this->audit->log('media.uploaded', MediaAsset::class, $asset->id, [
            'visibility' => $visibility,
            'mime' => $mime,
            'size_bytes' => $asset->size_bytes,
            'campaign_id' => $campaignId,
        ], $campaignId);

        return $asset;
    }

    public function delete(MediaAsset $asset): void
    {
        Storage::disk($asset->disk)->delete($asset->path);
        $asset->delete();
        $this->audit->log('media.deleted', MediaAsset::class, $asset->id, [
            'path' => $asset->path,
            'visibility' => $asset->visibility,
        ], $asset->campaign_id);
    }

    /**
     * Re-encode an image through GD, dropping any appended payload and
     * metadata. Throws ValidationException when decoding fails (audit F-01:
     * polyglot/corrupt images are rejected cleanly, never a 500).
     */
    /**
     * Return the PNG stream up to and including the IEND chunk, dropping
     * any trailing bytes (e.g. an appended PHP polyglot payload).
     */
    private function truncatePngAfterIend(string $bytes): string
    {
        $offset = 8; // PNG signature
        $length = strlen($bytes);
        while ($offset + 12 <= $length) {
            $chunkLength = unpack('N', substr($bytes, $offset, 4))[1];
            $type = substr($bytes, $offset + 4, 4);
            $end = $offset + 12 + $chunkLength; // length + type + data + CRC
            if ($end > $length) {
                break;
            }
            if ($type === 'IEND') {
                return substr($bytes, 0, $end);
            }
            $offset = $end;
        }
        return $bytes;
    }

    private function reEncodeImage(string $bytes, string $mime): string
    {
        try {
            $image = @imagecreatefromstring($bytes);
        } catch (\Throwable) {
            $image = false;
        }
        if ($image === false) {
            throw ValidationException::withMessages([
                'file' => ['The image file is corrupt and cannot be processed.'],
            ]);
        }
        $ok = false;
        $encoded = false;
        ob_start();
        try {
            $ok = match ($mime) {
                'image/jpeg' => imagejpeg($image, null, 90),
                'image/png' => imagepng($image),
                'image/webp' => imagewebp($image, null, 90),
                'image/gif' => imagegif($image),
                default => false,
            };
        } catch (\Throwable) {
            $ok = false;
        } finally {
            // Always close the buffer we opened (no leaked output buffers).
            $encoded = ob_get_clean();
            imagedestroy($image);
        }
        if (!$ok || $encoded === false || $encoded === '') {
            throw ValidationException::withMessages([
                'file' => ['The image file could not be processed safely.'],
            ]);
        }
        return $encoded;
    }
}
