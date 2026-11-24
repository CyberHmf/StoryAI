import React, { useState } from 'react';
import { ApiSettings, Persona } from '../types';
import { compressImageFileToDataUrl } from '../utils/imageUtils';
import { PortraitGeneratorModal } from './PortraitGeneratorModal';
import { ExpandableTextarea } from './ExpandableTextarea';
import { useImageLightbox } from './ImageLightbox';
import { User, Plus, Trash2, Edit3, X, Check, Upload, Sparkles } from 'lucide-react';

interface PersonaListProps {
  personas: Persona[];
  settings: ApiSettings;
  onSavePersona: (persona: Persona) => void;
  onDeletePersona: (id: string) => void;
}

export const PersonaList: React.FC<PersonaListProps> = ({
  personas,
  settings,
  onSavePersona,
  onDeletePersona,
}) => {
  const { openLightbox } = useImageLightbox();
  const [editingPersona, setEditingPersona] = useState<Persona | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [showPortraitModal, setShowPortraitModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleOpenCreate = () => {
    setErrorMsg(null);
    setEditingPersona({
      id: 'persona-' + Date.now(),
      name: '',
      description: '',
      physicalDescription: '',
      personalityTraits: '',
      personalHistory: '',
      startPosition: '',
      endPosition: '',
      portraitMoodPrompt: '',
      scenario: '',
      avatarUrl: '',
    });
    setIsCreating(true);
  };

  const handleOpenEdit = (p: Persona) => {
    setErrorMsg(null);
    setEditingPersona({
      ...p,
      physicalDescription: p.physicalDescription ?? p.description ?? '',
      personalityTraits: p.personalityTraits ?? '',
      personalHistory: p.personalHistory ?? '',
      startPosition: p.startPosition ?? p.scenario ?? '',
      endPosition: p.endPosition ?? '',
      portraitMoodPrompt: p.portraitMoodPrompt ?? '',
    });
    setIsCreating(false);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setEditingPersona((prev) => (prev ? { ...prev, avatarUrl: dataUrl } : null));
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPersona || !editingPersona.name.trim()) return;
    const phys = editingPersona.physicalDescription?.trim() || '';
    const pers = editingPersona.personalityTraits?.trim() || '';
    const summaryDesc =
      [phys, pers].filter(Boolean).join(' — ') || editingPersona.description || '';
    const startPos = editingPersona.startPosition?.trim() || editingPersona.scenario || '';

    onSavePersona({
      ...editingPersona,
      description: summaryDesc,
      scenario: startPos,
    });
    setEditingPersona(null);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-20">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <User className="w-6 h-6 story-accent-text" />
            Vos Personas Joueur
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Séparez apparence physique, personnalité, histoire et positions d’arc pour nourrir vos récits et portraits IA.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenCreate}
          className="px-4 py-2.5 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Nouveau Persona
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {personas.map((p) => (
          <div
            key={p.id}
            className="story-surface border rounded-2xl p-5 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-center gap-4">
                {p.avatarUrl ? (
                  <img
                    src={p.avatarUrl}
                    alt={p.name}
                    referrerPolicy="no-referrer"
                    onClick={() =>
                      openLightbox({
                        url: p.avatarUrl,
                        title: p.name,
                        subtitle: 'Persona joueur',
                      })
                    }
                    title="Cliquer pour agrandir"
                    className="w-16 h-16 rounded-xl object-cover object-top border border-slate-700 shrink-0 cursor-zoom-in hover:brightness-115 transition-all"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl border border-slate-700 bg-black/45 flex items-center justify-center shrink-0">
                    <User className="w-7 h-7 text-slate-500" />
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="font-bold text-white text-base truncate">{p.name}</h3>
                  <p className="text-xs text-slate-400 line-clamp-2 mt-1">
                    {p.physicalDescription || p.description}
                  </p>
                </div>
              </div>
              {p.personalityTraits && (
                <p className="text-xs text-slate-300 line-clamp-2">
                  Personnalité : {p.personalityTraits}
                </p>
              )}
              {(p.startPosition || p.scenario) && (
                <p className="text-xs text-slate-400 italic line-clamp-2 pt-2 border-t border-slate-800/70">
                  Départ : {p.startPosition || p.scenario}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800/80">
              <button
                type="button"
                onClick={() => handleOpenEdit(p)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Modifier
              </button>
              {personas.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeletePersona(p.id)}
                  className="p-1.5 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 rounded-lg text-xs border border-rose-900/50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {editingPersona && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="story-surface border rounded-2xl max-w-4xl w-full p-6 space-y-5 my-6 shadow-2xl">
            <div className="flex items-center justify-between border-b story-border pb-4">
              <h3 className="text-lg font-bold text-white">
                {isCreating ? 'Créer un Persona' : `Modifier ${editingPersona.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPersona(null)}
                className="p-2 text-slate-400 hover:text-white rounded-lg bg-black/35 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-800 text-rose-300 text-xs">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
              <div className="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-5">
                <div className="space-y-2">
                  {editingPersona.avatarUrl ? (
                    <img
                      src={editingPersona.avatarUrl}
                      alt={editingPersona.name || 'Portrait Persona'}
                      referrerPolicy="no-referrer"
                      onClick={() =>
                        openLightbox({
                          url: editingPersona.avatarUrl,
                          title: editingPersona.name || 'Portrait Persona',
                          subtitle: 'Persona joueur',
                        })
                      }
                      title="Cliquer pour agrandir"
                      className="w-40 h-40 rounded-xl object-cover object-top border story-border bg-black/40 cursor-zoom-in hover:brightness-110 transition-all"
                    />
                  ) : (
                    <div className="w-40 h-40 rounded-xl border story-border bg-black/45 flex flex-col items-center justify-center gap-1.5 text-slate-500">
                      <User className="w-10 h-10 text-slate-600" />
                      <span className="text-[11px] text-slate-500">Aucun portrait</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowPortraitModal(true)}
                    className="w-full px-3 py-2 story-accent-soft border hover:brightness-110 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Générer le portrait</span>
                  </button>
                  <label className="w-full px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Importer
                    <input type="file" accept="image/*" onChange={handleUpload} className="hidden" />
                  </label>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Nom de votre Persona *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingPersona.name}
                      onChange={(e) =>
                        setEditingPersona({ ...editingPersona, name: e.target.value })
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>

                  {/* 2 colonnes : Description physique | Personnalité */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Description physique
                      </label>
                      <ExpandableTextarea
                        rows={3}
                        value={editingPersona.physicalDescription || ''}
                        onChange={(e) =>
                          setEditingPersona({
                            ...editingPersona,
                            physicalDescription: e.target.value,
                          })
                        }
                        placeholder="Apparence, silhouette, visage, vêtements..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Personnalité
                      </label>
                      <ExpandableTextarea
                        rows={3}
                        value={editingPersona.personalityTraits || ''}
                        onChange={(e) =>
                          setEditingPersona({
                            ...editingPersona,
                            personalityTraits: e.target.value,
                          })
                        }
                        placeholder="Tempérament, caractère, façon de réagir..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
                      />
                    </div>
                  </div>

                  {/* 1 colonne : Histoire personnelle */}
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Histoire personnelle
                    </label>
                    <ExpandableTextarea
                      rows={2}
                      value={editingPersona.personalHistory || ''}
                      onChange={(e) =>
                        setEditingPersona({
                          ...editingPersona,
                          personalHistory: e.target.value,
                        })
                      }
                      placeholder="Passé, origines, faits marquants..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>

                  {/* 2 colonnes : Position de départ | Position finale */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Position de départ
                      </label>
                      <ExpandableTextarea
                        rows={2}
                        value={editingPersona.startPosition || ''}
                        onChange={(e) =>
                          setEditingPersona({
                            ...editingPersona,
                            startPosition: e.target.value,
                            scenario: e.target.value,
                          })
                        }
                        placeholder="Où et comment vous commencez..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Position finale
                      </label>
                      <ExpandableTextarea
                        rows={2}
                        value={editingPersona.endPosition || ''}
                        onChange={(e) =>
                          setEditingPersona({
                            ...editingPersona,
                            endPosition: e.target.value,
                          })
                        }
                        placeholder="Objectif ou dénouement visé..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t story-border">
                <button
                  type="button"
                  onClick={() => setEditingPersona(null)}
                  className="px-4 py-2 bg-black/40 border story-border text-slate-200 rounded-xl text-sm cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4" /> Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingPersona && (
        <PortraitGeneratorModal
          isOpen={showPortraitModal}
          onClose={() => setShowPortraitModal(false)}
          roleLabel="Persona"
          name={editingPersona.name}
          physicalDescription={
            editingPersona.physicalDescription || editingPersona.description
          }
          personality={editingPersona.personalityTraits}
          contextHint={
            editingPersona.startPosition || editingPersona.personalHistory
          }
          initialExtraMood={editingPersona.portraitMoodPrompt || ''}
          currentAvatarUrl={editingPersona.avatarUrl}
          settings={settings}
          onApplyPortrait={(url, extraMood) =>
            setEditingPersona((prev) =>
              prev ? { ...prev, avatarUrl: url, portraitMoodPrompt: extraMood } : null
            )
          }
        />
      )}
    </div>
  );
};
