'use client';

import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/library';
import { sound } from '@/lib/utils/audio';
import { Button } from '@/components/ui/button';
import { Camera, X, AlertCircle } from 'lucide-react';

interface CameraBarcodeScannerProps {
  onDetected: (code: string) => void;
  onClose: () => void;
}

export function CameraBarcodeScanner({ onDetected, onClose }: CameraBarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(true);

  useEffect(() => {
    const reader = new BrowserMultiFormatReader();
    let cancelled = false;
    let detectedOnce = false;

    const startScanner = async () => {
      if (!videoRef.current) return;
      try {
        await reader.decodeFromVideoDevice(null, videoRef.current, (result, err) => {
          if (cancelled || detectedOnce) return;
          if (result) {
            const text = result.getText()?.trim();
            if (text) {
              detectedOnce = true;
              sound.playSuccess();
              onDetected(text);
              onClose();
            }
          } else if (err && err.name !== 'NotFoundException') {
            // Frame without barcode is expected continuously
          }
        });
        if (!cancelled) setIsStarting(false);
      } catch (err) {
        if (cancelled) return;
        setIsStarting(false);
        setErrorMsg(
          err instanceof Error
            ? `Não foi possível acessar a câmera: ${err.message}`
            : 'Permissão de câmera negada ou nenhuma câmera disponível.'
        );
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      reader.reset();
    };
  }, [onDetected, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Camera className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            Leitor Óptico por Câmera (EAN-13 / ISBN)
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {errorMsg ? (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-800 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : (
            <div className="relative rounded-xl overflow-hidden bg-black aspect-video border border-slate-200 dark:border-slate-700">
              <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
              <div className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 h-0.5 bg-emerald-400/80 shadow-[0_0_8px_#34d399]" />
              {isStarting && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs text-slate-300">
                  Iniciando câmera...
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-600 dark:text-slate-400 text-center">
            Aponte o código de barras do livro para a linha central.
          </p>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Fechar
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
