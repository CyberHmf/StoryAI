import React, { useState } from 'react';
import { LoreEntry, WorldBook } from '../types';
import {
  Globe,
  Plus,
  Trash2,
  Edit3,
  X,
  Check,
  BookOpen,
  Pin,
  KeyRound,
  MessageSquare,
  ScanSearch,
  Eye,
  Search,
} from 'lucide-react';
import { ExpandableTextarea } from './ExpandableTextarea';

interface WorldLoreListProps {
  worlds: WorldBook[];
  onSaveWorld: (world: WorldBook) => void;
  onDeleteWorld: (id: string) => void;
}

export const WorldLoreList: React.FC<WorldLoreListProps> = ({
  worlds,
  onSaveWorld,
  onDeleteWorld,
}) => {
  const [editingWorld, setEditingWorld] = useState<WorldBook | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectedEntry, setInspectedEntry] = useState<{
    world: WorldBook;
    entry: LoreEntry;
  } | null>(null);

  const handleOpenCreate = () => {
    setEditingWorld({
      id: 'world-' + Date.now(),
      name: '',
      description: '',
      entries: [],
    });
    setIsCreating(true);
  };

  const handleOpenEdit = (w: WorldBook) => {
    setEditingWorld({
      ...w,
      entries: w.entries.map((e) => ({ ...e })),
    });
    setIsCreating(false);
  };

  const handleOpenAddEntryDirect = (w: WorldBook) => {
    const newEntry: LoreEntry = {
      id: 'lore-' + Date.now(),
      title: 'Nouvelle entrée',
      keys: ['mot-clé'],
      content: '',
      constant: false,
      minMessages: 0,
      scanDepth: 4,
    };
    setEditingWorld({
      ...w,
      entries: [...w.entries.map((e) => ({ ...e })), newEntry],
    });
    setIsCreating(false);
  };

  const handleAddEntry = () => {
    if (!editingWorld) return;
    const newEntry: LoreEntry = {
      id: 'lore-' + Date.now(),
      title: 'Nouvelle entrée',
      keys: ['mot-clé'],
      content: '',
      constant: false,
      minMessages: 0,
      scanDepth: 4,
    };
    setEditingWorld({
      ...editingWorld,
      entries: [...editingWorld.entries, newEntry],
    });
  };

  const handleUpdateEntry = (index: number, updated: LoreEntry) => {
    if (!editingWorld) return;
    const entries = [...editingWorld.entries];
    entries[index] = updated;
    setEditingWorld({ ...editingWorld, entries });
  };

  const handleDeleteEntry = (index: number) => {
    if (!editingWorld) return;
    setEditingWorld({
      ...editingWorld,
      entries: editingWorld.entries.filter((_, i) => i !== index),
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWorld || !editingWorld.name.trim()) return;
    onSaveWorld(editingWorld);
    setEditingWorld(null);
  };

  const q = searchQuery.trim().toLowerCase();

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-20">
      {/* En-tête de section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <Globe className="w-6 h-6 story-accent-text" />
            Mondes & Lorebooks
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Fiches de contexte conditionnelles : elles s’injectent uniquement lorsque leurs mots-clés apparaissent après le seuil défini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {worlds.length > 0 && (
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer fiches ou mots-clés…"
                className="bg-black/35 border story-border rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-white/30 w-56 sm:w-64"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white cursor-pointer"
                  aria-label="Effacer le filtre"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2.5 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-lg shadow-black/25"
          >
            <Plus className="w-4 h-4" /> Nouveau Monde
          </button>
        </div>
      </div>

      {/* État vide */}
      {worlds.length === 0 && (
        <div className="story-surface border rounded-2xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl story-accent-soft border flex items-center justify-center mx-auto">
            <Globe className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">Aucun monde ou lorebook enregistré</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Créez un univers avec ses règles, factions et lieux clés pour enrichir automatiquement la mémoire de vos salons.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2 story-accent-btn rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Créer un Monde
          </button>
        </div>
      )}

      {/* Liste des Mondes + Grille horizontale de cartes de Lore */}
      <div className="space-y-7">
        {worlds.map((w) => {
          const constantCount = w.entries.filter((e) => e.constant).length;
          const conditionalCount = w.entries.length - constantCount;
          const visibleEntries = q
            ? w.entries.filter(
                (entry) =>
                  w.name.toLowerCase().includes(q) ||
                  entry.title.toLowerCase().includes(q) ||
                  entry.content.toLowerCase().includes(q) ||
                  entry.keys.some((k) => k.toLowerCase().includes(q))
              )
            : w.entries;

          if (q && visibleEntries.length === 0 && !w.name.toLowerCase().includes(q)) {
            return null;
          }

          return (
            <section
              key={w.id}
              className="story-surface border rounded-2xl overflow-hidden shadow-xl shadow-black/25"
            >
              {/* Bandeau d'en-tête du Monde */}
              <div className="px-5 sm:px-6 py-5 border-b story-border bg-gradient-to-r from-white/[0.04] via-white/[0.015] to-transparent flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-11 h-11 rounded-xl story-accent-soft border flex items-center justify-center shrink-0 mt-0.5">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                        {w.name}
                      </h3>
                      <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-slate-400">
                        <span className="px-2 py-0.5 rounded-md bg-black/40 border story-border text-slate-200">
                          {w.entries.length} {w.entries.length > 1 ? 'fiches' : 'fiche'}
                        </span>
                        {constantCount > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
                            {constantCount} constante{constantCount > 1 ? 's' : ''}
                          </span>
                        )}
                        {conditionalCount > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-slate-300">
                            {conditionalCount} conditionnelle{conditionalCount > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    {w.description && (
                      <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed max-w-5xl">
                        {w.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-start lg:self-center">
                  <button
                    type="button"
                    onClick={() => handleOpenAddEntryDirect(w)}
                    className="px-3 py-1.5 story-accent-soft border hover:brightness-115 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-all"
                    title="Ajouter directement une fiche de lore à ce monde"
                  >
                    <Plus className="w-3.5 h-3.5" /> Fiche
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(w)}
                    className="px-3 py-1.5 bg-black/40 hover:bg-white/10 border story-border text-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteWorld(w.id)}
                    className="p-2 bg-rose-950/35 hover:bg-rose-900/55 text-rose-300 rounded-lg text-xs border border-rose-900/45 cursor-pointer transition-colors"
                    title="Supprimer ce monde"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Grille horizontale de cartes Lorebook */}
              <div className="p-5 sm:p-6">
                {visibleEntries.length === 0 ? (
                  <div className="rounded-xl border border-dashed story-border bg-black/20 p-6 text-center text-xs text-slate-400">
                    {w.entries.length === 0
                      ? 'Aucune fiche de lore pour le moment. Cliquez sur « + Fiche » pour enrichir ce monde.'
                      : 'Aucune fiche ne correspond à votre recherche dans ce monde.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {visibleEntries.map((entry) => {
                      const shownKeys = entry.keys.slice(0, 4);
                      const hiddenKeyCount = Math.max(0, entry.keys.length - shownKeys.length);

                      return (
                        <article
                          key={entry.id}
                          onClick={() => setInspectedEntry({ world: w, entry })}
                          className={`group relative flex flex-col justify-between rounded-xl border bg-black/35 hover:bg-black/50 transition-all duration-200 p-4 cursor-pointer hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/40 ${
                            entry.constant
                              ? 'border-emerald-500/25 hover:border-emerald-400/45'
                              : 'story-border hover:border-white/25'
                          }`}
                        >
                          {/* Barre d'accent supérieure discrète */}
                          <div
                            className={`absolute inset-x-0 top-0 h-0.5 rounded-t-xl ${
                              entry.constant
                                ? 'bg-gradient-to-r from-emerald-400/80 via-emerald-500/40 to-transparent'
                                : 'bg-gradient-to-r from-[var(--story-accent)] via-[var(--story-accent)]/40 to-transparent opacity-70 group-hover:opacity-100'
                            }`}
                          />

                          <div className="space-y-3">
                            {/* En-tête carte : Titre + Mode d'activation */}
                            <div className="flex items-start justify-between gap-2.5">
                              <h4 className="text-sm font-bold text-white leading-snug line-clamp-2 group-hover:story-accent-text transition-colors">
                                {entry.title || 'Entrée de lore'}
                              </h4>
                              {entry.constant ? (
                                <span
                                  title="Toujours injecté dans le contexte"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/12 border border-emerald-500/30 text-emerald-300 text-[10px] font-semibold uppercase tracking-wide shrink-0"
                                >
                                  <Pin className="w-2.5 h-2.5" /> Constant
                                </span>
                              ) : (
                                <span
                                  title="Activé uniquement par mots-clés"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md story-accent-soft border text-[10px] font-semibold uppercase tracking-wide shrink-0"
                                >
                                  <KeyRound className="w-2.5 h-2.5" /> Mots-clés
                                </span>
                              )}
                            </div>

                            {/* Corps narratif avec aperçu équilibré */}
                            <p className="text-xs text-slate-300/90 leading-relaxed line-clamp-4">
                              {entry.content || (
                                <span className="italic text-slate-500">Aucun contenu rédigé.</span>
                              )}
                            </p>

                            {/* Mots-clés déclencheurs */}
                            {!entry.constant && entry.keys.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {shownKeys.map((kw, idx) => (
                                  <span
                                    key={`${entry.id}-kw-${idx}`}
                                    className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[11px] font-mono-tabular text-slate-300"
                                  >
                                    {kw}
                                  </span>
                                ))}
                                {hiddenKeyCount > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-black/40 border border-white/10 text-[10px] font-mono-tabular text-slate-400">
                                    +{hiddenKeyCount}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Pied de carte technique + lecture complète */}
                          <div className="mt-4 pt-2.5 border-t border-white/[0.07] flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono-tabular">
                            <div className="flex items-center gap-3">
                              <span
                                className="inline-flex items-center gap-1"
                                title="Nombre minimum de messages avant activation"
                              >
                                <MessageSquare className="w-3 h-3 text-slate-500" />
                                Seuil {entry.minMessages || 0}
                              </span>
                              <span
                                className="inline-flex items-center gap-1"
                                title="Profondeur d’analyse dans les messages récents"
                              >
                                <ScanSearch className="w-3 h-3 text-slate-500" />
                                Prof. {entry.scanDepth || 3}
                              </span>
                            </div>

                            <span className="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-slate-400 group-hover:text-white transition-colors">
                              <Eye className="w-3 h-3" /> Lire
                            </span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Modal de lecture détaillée d'une carte Lore */}
      {inspectedEntry && (
        <div
          onClick={() => setInspectedEntry(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="story-surface border rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b story-border pb-4">
              <div className="space-y-1">
                <div className="text-[11px] font-medium story-accent-text flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  {inspectedEntry.world.name}
                </div>
                <h3 className="text-lg font-bold text-white">
                  {inspectedEntry.entry.title || 'Entrée de lore'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedEntry(null)}
                className="p-2 text-slate-400 hover:text-white rounded-lg bg-black/35 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular">
              {inspectedEntry.entry.constant ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/12 border border-emerald-500/30 text-emerald-300">
                  <Pin className="w-3 h-3" /> Toujours actif (Constant)
                </span>
              ) : (
                inspectedEntry.entry.keys.map((kw, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10 text-slate-200"
                  >
                    {kw}
                  </span>
                ))
              )}
              <span className="text-slate-400 ml-auto">
                Seuil : {inspectedEntry.entry.minMessages || 0} msg · Profondeur :{' '}
                {inspectedEntry.entry.scanDepth || 3} msg
              </span>
            </div>

            <div className="bg-black/35 border story-border rounded-xl p-4 text-sm text-slate-200 leading-relaxed whitespace-pre-wrap max-h-[50vh] overflow-y-auto">
              {inspectedEntry.entry.content || 'Aucun contenu.'}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const w = inspectedEntry.world;
                  setInspectedEntry(null);
                  handleOpenEdit(w);
                }}
                className="px-4 py-2 story-accent-btn rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Modifier dans le Lorebook
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal d'édition complète d'un Monde */}
      {editingWorld && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="story-surface border rounded-2xl max-w-4xl w-full p-6 space-y-5 my-8 shadow-2xl">
            <div className="flex items-center justify-between border-b story-border pb-4">
              <h3 className="text-lg font-bold text-white">
                {isCreating ? 'Créer un Monde / Lorebook' : `Modifier ${editingWorld.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingWorld(null)}
                className="p-2 text-slate-400 hover:text-white rounded-lg bg-black/35 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Nom du monde *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingWorld.name}
                    onChange={(e) => setEditingWorld({ ...editingWorld, name: e.target.value })}
                    className="w-full bg-black/35 border story-border rounded-xl px-3 py-2 text-sm text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Description générale
                  </label>
                  <input
                    type="text"
                    value={editingWorld.description}
                    onChange={(e) =>
                      setEditingWorld({ ...editingWorld, description: e.target.value })
                    }
                    className="w-full bg-black/35 border story-border rounded-xl px-3 py-2 text-sm text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    Entrées de Lore ({editingWorld.entries.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleAddEntry}
                    className="px-3 py-1.5 story-accent-soft border hover:brightness-110 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Ajouter une entrée
                  </button>
                </div>

                {editingWorld.entries.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="bg-black/35 p-4 rounded-xl border story-border space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Titre</label>
                        <input
                          type="text"
                          value={entry.title}
                          onChange={(e) =>
                            handleUpdateEntry(idx, { ...entry, title: e.target.value })
                          }
                          className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div className="sm:col-span-2 flex items-center gap-3">
                        <div className="flex-1">
                          <label className="block text-[11px] text-slate-400 mb-1">
                            Mots-clés déclencheurs (séparés par virgule)
                          </label>
                          <input
                            type="text"
                            key={entry.id}
                            defaultValue={entry.keys.join(', ')}
                            onChange={(e) =>
                              handleUpdateEntry(idx, {
                                ...entry,
                                keys: e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              })
                            }
                            className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(idx)}
                          className="p-2 mt-4 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 rounded-lg border border-rose-900/50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Seuil min. de messages
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={entry.minMessages}
                          onChange={(e) =>
                            handleUpdateEntry(idx, {
                              ...entry,
                              minMessages: parseInt(e.target.value || '0', 10),
                            })
                          }
                          className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Profondeur d’analyse (messages)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={entry.scanDepth}
                          onChange={(e) =>
                            handleUpdateEntry(idx, {
                              ...entry,
                              scanDepth: parseInt(e.target.value || '3', 10),
                            })
                          }
                          className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white font-mono-tabular"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-slate-300 pt-4 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={entry.constant}
                          onChange={(e) =>
                            handleUpdateEntry(idx, { ...entry, constant: e.target.checked })
                          }
                          className="rounded bg-black/45 border story-border accent-violet-500"
                        />
                        Toujours injecter (Constant)
                      </label>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Contenu du lore (concis pour économiser les tokens)
                      </label>
                      <ExpandableTextarea
                        modalTitle={`Contenu du lore — ${entry.title || 'Nouvelle entrée'}`}
                        rows={2}
                        value={entry.content}
                        onChange={(e) =>
                          handleUpdateEntry(idx, { ...entry, content: e.target.value })
                        }
                        className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t story-border">
                <button
                  type="button"
                  onClick={() => setEditingWorld(null)}
                  className="px-4 py-2 bg-black/40 border story-border text-slate-200 rounded-xl text-sm cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4" /> Enregistrer le Monde
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
