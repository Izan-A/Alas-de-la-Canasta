import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="px-4 py-3.5 bg-[#1F2430] hover:bg-[#2A303E] border border-[#2E7D5B]/60 text-[#F1EDE4] text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7D5B]"
      >
        <Download className="w-4 h-4 text-[#34D399]" />
        Instalar App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="px-4 py-3.5 bg-[#1F2430] hover:bg-[#2A303E] border border-white/10 text-[#F1EDE4] text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7D5B]"
      >
        <Smartphone className="w-4 h-4 text-[#34D399]" />
        Instalar en Móvil
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-xl bg-[#161922] border border-white/15 p-6 flex flex-col gap-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3
                  id="pwa-guide-title"
                  className="font-display text-2xl font-bold text-[#F1EDE4]"
                >
                  Instalar en tu Móvil
                </h3>
                <p className="text-xs text-[#A0A7B4] mt-1">
                  Juega a pantalla completa y sin conexión como una app nativa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Cerrar guía"
                className="p-1.5 rounded-lg text-[#A0A7B4] hover:text-[#F1EDE4] hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-[#D0D5DF] flex flex-col gap-3 leading-relaxed">
                <li>
                  1. Abre este enlace directamente en{' '}
                  <strong className="text-white">Safari</strong> en tu iPhone o
                  iPad.
                </li>
                <li>
                  2. Toca el botón{' '}
                  <strong className="text-white">Compartir</strong> en la barra
                  inferior.
                </li>
                <li>
                  3. Desliza hacia abajo y selecciona{' '}
                  <strong className="text-white">
                    Añadir a pantalla de inicio
                  </strong>
                  .
                </li>
              </ol>
            ) : (
              <div className="flex flex-col gap-4 text-sm text-[#D0D5DF] leading-relaxed">
                <div>
                  <p className="font-semibold text-white mb-1">
                    Android (Chrome)
                  </p>
                  <p>
                    Abre el enlace de la app en Chrome, toca el menú (tres
                    puntos arriba a la derecha) y pulsa{' '}
                    <strong className="text-white">Instalar aplicación</strong>.
                  </p>
                </div>
                <div className="pt-3 border-t border-white/10">
                  <p className="font-semibold text-white mb-1">
                    iPhone / iPad (Safari)
                  </p>
                  <p>
                    Abre el enlace en Safari, toca{' '}
                    <strong className="text-white">Compartir</strong> y elige{' '}
                    <strong className="text-white">
                      Añadir a pantalla de inicio
                    </strong>
                    .
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 px-4 bg-[#2E7D5B] hover:bg-[#25664A] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#1F2430] border border-[#EAB308]/50 px-3.5 py-2 text-xs font-medium text-[#FACC15] shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Modo sin conexión · Partida guardada localmente</span>
    </div>
  );
};
