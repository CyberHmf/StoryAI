import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';

export interface LightboxPayload {
  url: string;
  title?: string;
  subtitle?: string;
  prompt?: string;
  tags?: string[];
}

interface ImageLightboxContextValue {
  openLightbox: (payload: LightboxPayload) => void;
  closeLightbox: () => void;
}

const ImageLightboxContext = createContext<ImageLightboxContextValue>({
  openLightbox: () => {},
  closeLightbox: () => {},
});

export const useImageLightbox = () => useContext(ImageLightboxContext);

export const ImageLightboxProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [item, setItem] = useState<LightboxPayload | null>(null);

  const openLightbox = useCallback((payload: LightboxPayload) => {
    if (!payload?.url || !payload.url.trim()) return;
    setItem(payload);
  }, []);

  const closeLightbox = useCallback(() => {
    setItem(null);
  }, []);

  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeLightbox();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [item, closeLightbox]);

  return (
    <ImageLightboxContext.Provider value={{ openLightbox, closeLightbox }}>
      {children}
      {item &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={item.title || 'Aperçu image'}
            onClick={closeLightbox}
            className="fixed inset-0 z-[100] bg-black/92 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="story-surface border story-border rounded-2xl max-w-6xl w-full max-h-[94vh] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b story-border shrink-0">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {item.title || 'Aperçu grand format'}
                  </div>
                  {item.subtitle && (
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{item.subtitle}</div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={item.url}
                    download={`storyai-${Date.now()}.png`}
                    className="p-2 text-slate-300 hover:text-white rounded-lg bg-black/45 border story-border cursor-pointer"
                    title="Télécharger l'image"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={closeLightbox}
                    className="p-2 text-slate-300 hover:text-white rounded-lg bg-black/45 border story-border cursor-pointer"
                    title="Fermer (Échap)"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 bg-black/95 flex items-center justify-center p-3 sm:p-5 min-h-0 overflow-hidden">
                <img
                  src={item.url}
                  alt={item.title || 'Aperçu image'}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[78vh] object-contain rounded-lg shadow-xl"
                />
              </div>

              {(item.prompt || (item.tags && item.tags.length > 0)) && (
                <div className="px-5 py-3.5 border-t story-border space-y-1 text-xs text-slate-300 shrink-0 max-h-32 overflow-y-auto">
                  {item.tags && item.tags.length > 0 && (
                    <div className="story-accent-text font-medium">
                      Tags : {item.tags.join(' · ')}
                    </div>
                  )}
                  {item.prompt && <p className="italic text-slate-400">{item.prompt}</p>}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </ImageLightboxContext.Provider>
  );
};
