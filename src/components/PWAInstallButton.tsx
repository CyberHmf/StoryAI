import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Installer StoryAI en application sur cet appareil"
        className="px-3 py-2 rounded-lg text-xs font-semibold story-accent-soft border hover:brightness-115 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden md:inline">Installer l’app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Installer StoryAI sur l’écran d’accueil iOS"
          className="px-3 py-2 rounded-lg text-xs font-semibold story-surface border hover:brightness-125 text-slate-200 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5 story-accent-text" />
          <span className="hidden md:inline">Installer iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="story-surface-alt border rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b story-border pb-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/logo.png"
                    alt="StoryAI"
                    className="w-8 h-8 rounded-lg object-cover border border-white/10"
                  />
                  <h3 className="text-sm font-bold text-white">Installer StoryAI sur iPhone / iPad</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-xs text-slate-300 space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Appuyez sur le bouton <strong>Partager</strong> dans la barre de Safari.
                </li>
                <li>
                  Faites défiler puis appuyez sur <strong>Sur l’écran d’accueil</strong>.
                </li>
                <li>
                  Confirmez en appuyant sur <strong>Ajouter</strong> : StoryAI s’ouvrira en plein écran avec son icône dédiée.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 story-accent-btn rounded-xl text-xs font-semibold cursor-pointer"
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-950/90 border border-amber-700/70 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-xl backdrop-blur-md">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Mode hors ligne — Données locales disponibles</span>
    </div>
  );
};
