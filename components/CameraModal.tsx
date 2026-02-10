import React from 'react';
import { Camera, Check, RotateCcw, X, Loader2 } from 'lucide-react';

interface CameraModalProps {
  latestFrame: string | null;
  onCapture: () => void;
  onConfirm: (photo: string) => void;
  onRetake: () => void;
  onClose: () => void;
  capturedPhoto: string | null;
}

const CameraModal: React.FC<CameraModalProps> = ({
  latestFrame,
  onCapture,
  onConfirm,
  onRetake,
  onClose,
  capturedPhoto,
}) => {
  const isPreview = !!capturedPhoto;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 backdrop-blur-sm p-4">
      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors z-10"
      >
        <X className="w-6 h-6" />
      </button>

      {/* Title */}
      <div className="mb-4 text-center">
        <h2 className="text-lg font-bold text-white flex items-center justify-center gap-2">
          <Camera className="w-5 h-5 text-amber-400" />
          {isPreview ? 'Photo Preview' : 'Capture Customer Photo'}
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          {isPreview ? 'Use this photo or retake' : 'Position the customer and tap Capture'}
        </p>
      </div>

      {/* Image area */}
      <div className="relative w-full max-w-sm aspect-[4/3] rounded-2xl overflow-hidden border-2 border-slate-700 bg-slate-900">
        {isPreview ? (
          <img
            src={capturedPhoto}
            alt="Captured"
            className="w-full h-full object-cover"
          />
        ) : latestFrame ? (
          <img
            src={latestFrame}
            alt="Live feed"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin mb-2" />
            <p className="text-sm">Waiting for camera feed...</p>
          </div>
        )}

        {/* Live indicator */}
        {!isPreview && latestFrame && (
          <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-red-600 px-2 py-1 rounded-full">
            <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
            <span className="text-xs font-bold text-white">LIVE</span>
          </div>
        )}
      </div>

      {/* Buttons */}
      <div className="mt-6 flex gap-3 w-full max-w-sm">
        {isPreview ? (
          <>
            <button
              onClick={onRetake}
              className="flex-1 flex items-center justify-center gap-2 py-3 bg-slate-700 hover:bg-slate-600 text-white font-medium rounded-xl transition-colors"
            >
              <RotateCcw className="w-4 h-4" /> Retake
            </button>
            <button
              onClick={() => onConfirm(capturedPhoto)}
              className="flex-1 flex items-center justify-center gap-2 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl transition-colors"
            >
              <Check className="w-4 h-4" /> Use This
            </button>
          </>
        ) : (
          <button
            onClick={onCapture}
            disabled={!latestFrame}
            className="flex-1 flex items-center justify-center gap-2 py-3 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Camera className="w-4 h-4" /> Capture
          </button>
        )}
      </div>
    </div>
  );
};

export default CameraModal;
