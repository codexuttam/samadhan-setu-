export interface CompressImageResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  wasCompressed: boolean;
}

const SKIP_THRESHOLD_BYTES = 400 * 1024; // Leave images <= 400 KB untouched
const MAX_DIMENSION_PX = 1600;
const JPEG_QUALITY = 0.82;

/**
 * Compresses large camera photos in the browser using HTML5 Canvas before upload
 * or offline IndexedDB queueing. Non-images and small files pass through unchanged.
 */
export async function compressImageForUpload(file: File): Promise<CompressImageResult> {
  const originalBytes = file.size;

  if (
    typeof window === 'undefined' ||
    !file.type.startsWith('image/') ||
    file.type === 'image/gif' ||
    file.type === 'image/svg+xml' ||
    originalBytes <= SKIP_THRESHOLD_BYTES
  ) {
    return { file, originalBytes, compressedBytes: originalBytes, wasCompressed: false };
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Image decode failed'));
        image.src = objectUrl;
      });

      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h) {
        return { file, originalBytes, compressedBytes: originalBytes, wasCompressed: false };
      }

      const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { file, originalBytes, compressedBytes: originalBytes, wasCompressed: false };
      }

      ctx.drawImage(img, 0, 0, targetW, targetH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY),
      );

      if (!blob || blob.size >= originalBytes) {
        return { file, originalBytes, compressedBytes: originalBytes, wasCompressed: false };
      }

      const baseName = file.name.replace(/\.[^.]+$/, '');
      const compressedFile = new File([blob], `${baseName}.jpg`, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });

      return {
        file: compressedFile,
        originalBytes,
        compressedBytes: compressedFile.size,
        wasCompressed: true,
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return { file, originalBytes, compressedBytes: originalBytes, wasCompressed: false };
  }
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
