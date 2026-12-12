import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, RefreshCw, X, AlertCircle } from 'lucide-react';
import { TranslationDict } from '../i18n/translations';

interface CameraModalProps {
  t: TranslationDict;
  onCapture: (dataUrl: string) => void;
  onClose: () => void;
}

export const CameraModal: React.FC<CameraModalProps> = ({ t, onCapture, onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };

    const startCamera = async () => {
      setError(null);
      setReady(false);
      stopStream();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError(t.scan.cameraDenied);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          if (active) setReady(true);
        }
      } catch {
        if (active) setError(t.scan.cameraDenied);
      }
    };

    startCamera();
    return () => {
      active = false;
      stopStream();
    };
  }, [facingMode, t.scan.cameraDenied]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      onCapture(canvas.toDataURL('image/jpeg', 0.92));
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.scan.cameraModalTitle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700 overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <h3 className="text-base font-semibold text-white">{t.scan.cameraModalTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative bg-black flex-1 min-h-[300px] flex items-center justify-center overflow-hidden">
          {error ? (
            <div className="p-6 text-center max-w-sm">
              <AlertCircle className="w-10 h-10 text-amber-400 mx-auto mb-3" />
              <p className="text-sm text-slate-200 leading-relaxed">{error}</p>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full max-h-[64vh] object-contain"
              />
              {/* Subtle framing corner guides */}
              <div className="pointer-events-none absolute inset-6 border border-white/25 rounded-lg">
                <span className="absolute -top-0.5 -left-0.5 w-6 h-6 border-t-3 border-l-3 border-[#F59E0B] rounded-tl" />
                <span className="absolute -top-0.5 -right-0.5 w-6 h-6 border-t-3 border-r-3 border-[#F59E0B] rounded-tr" />
                <span className="absolute -bottom-0.5 -left-0.5 w-6 h-6 border-b-3 border-l-3 border-[#F59E0B] rounded-bl" />
                <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 border-b-3 border-r-3 border-[#F59E0B] rounded-br" />
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-4 bg-slate-900 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
            disabled={!!error}
            className="min-h-[46px] px-4 rounded-xl bg-slate-800 text-slate-100 text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-700 disabled:opacity-40 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span className="hidden sm:inline">{t.scan.switchCamera}</span>
          </button>

          <button
            type="button"
            onClick={handleSnap}
            disabled={!ready || !!error}
            className="min-h-[48px] px-6 rounded-xl bg-[#F59E0B] text-slate-950 text-sm font-bold inline-flex items-center gap-2 hover:bg-amber-400 active:scale-[0.98] disabled:opacity-40 transition-all"
          >
            <Camera className="w-5 h-5" />
            <span>{t.scan.takePhoto}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl text-slate-300 text-sm font-medium hover:bg-slate-800 transition-colors"
          >
            {t.common.done}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
