import React, { useState } from 'react';
import { GalleryItem } from '../types';
import { useImageLightbox } from './ImageLightbox';
import { Image as ImageIcon, Trash2, Search, Download } from 'lucide-react';

interface GalleryViewProps {
  gallery: GalleryItem[];
  onDeleteGalleryItem: (id: string) => void;
}

export const GalleryView: React.FC<GalleryViewProps> = ({ gallery, onDeleteGalleryItem }) => {
  const { openLightbox } = useImageLightbox();
  const [filterText, setFilterText] = useState('');

  const filtered = gallery.filter((item) => {
    const q = filterText.toLowerCase();
    return (
      !q ||
      item.prompt.toLowerCase().includes(q) ||
      item.characterNames.some((n) => n.toLowerCase().includes(q)) ||
      (item.tags || []).some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <ImageIcon className="w-6 h-6 story-accent-text" />
            Galerie Visuelle & Scènes
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Retrouvez toutes les scènes illustrées générées avec leurs personnages et tags automatiques.
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filtrer par personnage ou tag..."
            className="story-surface border rounded-xl pl-9 pr-3 py-2 text-sm text-white focus:outline-none w-64"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-20 story-surface border rounded-2xl">
          <ImageIcon className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-300">Aucune scène illustrée</h3>
          <p className="text-xs text-slate-500 mt-1">
            Cliquez sur « Illustrer la scène » à l’intérieur d’un salon de roleplay.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="story-surface border rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div
                  onClick={() =>
                    openLightbox({
                      url: item.url,
                      title: item.characterNames.join(' · ') || 'Illustration de scène',
                      prompt: item.prompt,
                      tags: item.tags,
                    })
                  }
                  title="Cliquer pour agrandir"
                  className="relative h-64 w-full bg-black/40 overflow-hidden cursor-zoom-in"
                >
                  <img
                    src={item.url}
                    alt={item.prompt}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-4 space-y-2">
                  {item.characterNames.length > 0 && (
                    <div className="text-xs font-semibold story-accent-text">
                      {item.characterNames.join(' · ')}
                    </div>
                  )}
                  <p className="text-xs text-slate-300 line-clamp-3 italic">« {item.prompt} »</p>
                  {item.tags && item.tags.length > 0 && (
                    <div className="text-[11px] text-slate-400">
                      Tags : {item.tags.join(' · ')}
                    </div>
                  )}
                </div>
              </div>

              <div className="px-4 py-3 border-t border-slate-800/80 flex items-center justify-between">
                <span className="text-[11px] text-slate-500 font-mono-tabular">
                  {new Date(item.createdAt).toLocaleDateString('fr-FR')}
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={item.url}
                    download={`scene-${item.id}.jpg`}
                    className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs"
                    title="Télécharger"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onDeleteGalleryItem(item.id)}
                    className="p-1.5 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 rounded-lg text-xs border border-rose-900/50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
