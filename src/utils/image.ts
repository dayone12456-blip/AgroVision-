import type { ImagePayload } from '../types';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_RAW_BYTES = 12 * 1024 * 1024; // Accept up to 12MB raw phone photo before compressing
const MAX_DIM = 768; // Crisp leaf lesions + ultra-fast mobile upload & AI inference

export async function compressImageFile(file: File): Promise<ImagePayload> {
  const rawMime = file.type?.toLowerCase() || '';
  if (!ALLOWED_TYPES.has(rawMime)) {
    throw new Error('Unsupported format. Please choose a JPG, JPEG, PNG, or WEBP image.');
  }
  if (file.size > MAX_RAW_BYTES) {
    throw new Error('File is too large (max 12 MB). Please select a smaller image.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  return compressDataUrl(dataUrl, file.name || 'crop-photo.jpg');
}

export async function compressDataUrl(dataUrl: string, fileName = 'camera-capture.jpg'): Promise<ImagePayload> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not process image. Please try another photograph.'));
    image.src = dataUrl;
  });

  let { width, height } = img;
  if (width > MAX_DIM || height > MAX_DIM) {
    const scale = MAX_DIM / Math.max(width, height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processing is unavailable in this browser.');
  }

  ctx.drawImage(img, 0, 0, width, height);
  const outputMime = 'image/jpeg';
  const compressedUrl = canvas.toDataURL(outputMime, 0.78);
  const commaIdx = compressedUrl.indexOf(',');
  const base64Data = commaIdx >= 0 ? compressedUrl.slice(commaIdx + 1) : compressedUrl;
  const approxBytes = Math.round((base64Data.length * 3) / 4);

  if (approxBytes > 3 * 1024 * 1024) {
    throw new Error('Compressed image still exceeds 3 MB. Please crop closer and try again.');
  }

  return {
    base64Data,
    mimeType: outputMime,
    previewUrl: compressedUrl,
    sizeKB: Math.max(1, Math.round(approxBytes / 1024)),
    fileName,
  };
}
