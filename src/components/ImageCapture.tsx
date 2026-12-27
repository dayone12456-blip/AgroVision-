import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, RefreshCw, Trash2, X } from 'lucide-react';
import type { ImagePayload } from '../types';
import type { TranslationKey } from '../data/translations';
import { compressDataUrl, compressImageFile } from '../utils/image';

interface ImageCaptureProps {
  image: ImagePayload | null;
  onImageChange: (payload: ImagePayload | null) => void;
  t: (key: TranslationKey) => string;
}

export function ImageCapture({ image, onImageChange, t }: ImageCaptureProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mobileCameraRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleFile = async (file?: File) => {
    if (!file) return;
    setError(null);
    setProcessing(true);
    try {
      const payload = await compressImageFile(file);
      onImageChange(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (mobileCameraRef.current) mobileCameraRef.current.value = '';
    }
  };

  const openCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      mobileCameraRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      // Fall back smoothly to native Android/iOS camera input when permission or API is unavailable
      setError('Live camera access was unavailable. Opening device camera picker instead.');
      mobileCameraRef.current?.click();
    }
  };

  const captureSnapshot = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    setProcessing(true);
    setError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to capture frame.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      stopCamera();
      const payload = await compressDataUrl(dataUrl, `field-capture-${Date.now()}.jpg`);
      onImageChange(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Capture failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Hidden native inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <input
        ref={mobileCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {cameraActive ? (
        <div className="rounded-xl overflow-hidden border border-[#2E7D4F] bg-black">
          <div className="relative aspect-[4/3] w-full">
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          </div>
          <div className="p-4 bg-[#143628] flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={captureSnapshot}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#D4A017] text-[#14201A] font-semibold text-sm hover:bg-[#E5B942] transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              {t('captureFrame')}
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-white/30 text-white text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
              {t('closeCamera')}
            </button>
          </div>
        </div>
      ) : image ? (
        <div className="rounded-xl overflow-hidden border border-[#CFD8D1] dark:border-[#24372D] bg-white dark:bg-[#111B16]">
          <div className="relative max-h-[380px] overflow-hidden bg-[#EFF3EE] dark:bg-[#0E1712] flex items-center justify-center">
            <img
              src={image.previewUrl}
              alt="Selected crop specimen"
              className="max-h-[380px] w-auto object-contain"
            />
          </div>
          <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E3E8E4] dark:border-[#1E2E26]">
            <div className="text-xs text-[#4F6258] dark:text-[#9EB0A6] truncate max-w-xs">
              <span className="font-medium text-[#143628] dark:text-[#ECF2EE]">{image.fileName}</span>
              <span className="mx-2">·</span>
              <span className="tabular-nums">{image.sizeKB} KB</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#CFD8D1] dark:border-[#2A3F34] text-[#143628] dark:text-[#ECF2EE] hover:bg-[#F2F6F3] dark:hover:bg-[#18261E] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t('replacePhoto')}
              </button>
              <button
                type="button"
                onClick={() => onImageChange(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#E5C5C1] dark:border-[#55312D] text-[#8F2D22] dark:text-[#F09A90] hover:bg-[#FDF2F1] dark:hover:bg-[#2A1715] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t('removePhoto')}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            disabled={processing}
            onClick={openCamera}
            className="flex flex-col items-center justify-center gap-3 p-8 rounded-xl border border-dashed border-[#2E7D4F] bg-[#F1F7F3] dark:bg-[#13231A] hover:bg-[#E5F1E8] dark:hover:bg-[#192E22] transition-colors cursor-pointer min-h-[172px]"
          >
            <span className="w-12 h-12 rounded-full bg-[#143628] dark:bg-[#2E7D4F] text-white flex items-center justify-center">
              <Camera className="w-6 h-6" />
            </span>
            <span className="text-sm font-semibold text-[#143628] dark:text-[#ECF2EE]">
              {t('takePhoto')}
            </span>
          </button>

          <button
            type="button"
            disabled={processing}
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center gap-3 p-8 rounded-xl border border-dashed border-[#A5B8AC] dark:border-[#324B3E] bg-white dark:bg-[#111B16] hover:border-[#2E7D4F] hover:bg-[#F7FAF7] dark:hover:bg-[#16231C] transition-colors cursor-pointer min-h-[172px]"
          >
            <span className="w-12 h-12 rounded-full bg-[#E6ECE7] dark:bg-[#1D2E25] text-[#143628] dark:text-[#9FD3B2] flex items-center justify-center">
              <ImagePlus className="w-6 h-6" />
            </span>
            <span className="text-sm font-semibold text-[#143628] dark:text-[#ECF2EE]">
              {t('uploadPhoto')}
            </span>
          </button>
        </div>
      )}

      <p className="text-xs text-[#54675D] dark:text-[#9EB0A6]">{t('supportedFormats')}</p>

      {processing && (
        <div className="text-xs font-medium text-[#2E7D4F] dark:text-[#7CD09E]">
          Optimizing photograph for fast upload...
        </div>
      )}

      {error && (
        <div className="text-xs font-medium text-[#8F2D22] dark:text-[#F09A90] bg-[#FDF2F1] dark:bg-[#291715] border border-[#EBC6C1] dark:border-[#55312D] rounded-lg px-3.5 py-2.5">
          {error}
        </div>
      )}
    </div>
  );
}
