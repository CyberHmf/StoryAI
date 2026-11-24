import React, { useState } from 'react';
import { ApiSettings, Character, CharacterColorTheme } from '../types';
import { compressImageFileToDataUrl } from '../utils/imageUtils';
import { CHARACTER_COLOR_PALETTE } from '../utils/roleplayTheme';
import { PortraitGeneratorModal } from './PortraitGeneratorModal';
import { ExpandableTextarea } from './ExpandableTextarea';
import { useImageLightbox } from './ImageLightbox';
import {
  Users,
  Plus,
  Sparkles,
  Trash2,
  Edit3,
  X,
  Check,
  Upload,
  Search,
  MessageSquare,
} from 'lucide-react';

interface CharacterListProps {
  characters: Character[];
  settings: ApiSettings;
  onSaveCharacter: (character: Character) => void;
  onDeleteCharacter: (id: string) => void;
  onStartChatWithCharacter: (characterId: string) => void;
}

export const CharacterList: React.FC<CharacterListProps> = ({
  characters,
  settings,
  onSaveCharacter,
  onDeleteCharacter,
  onStartChatWithCharacter,
}) => {
  const { openLightbox } = useImageLightbox();
  const [editingChar, setEditingChar] = useState<Character | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [showPortraitModal, setShowPortraitModal] = useState(false);
  const [portraitMoodPrompt, setPortraitMoodPrompt] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleOpenCreate = () => {
    setErrorMsg(null);
    setPortraitMoodPrompt('');
    setEditingChar({
      id: 'char-' + Date.now(),
      name: '',
      shortDescription: '',
      visualTraits: '',
      personality: '',
      firstMessage: '',
      exampleDialogues: '',
      avatarUrl: '',
      tags: ['Roleplay'],
      createdAt: Date.now(),
    });
    setIsCreating(true);
  };

  const handleOpenEdit = (char: Character) => {
    setErrorMsg(null);
    setPortraitMoodPrompt('');
    setEditingChar({ ...char });
    setIsCreating(false);
  };

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setEditingChar((prev) => (prev ? { ...prev, avatarUrl: dataUrl } : null));
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChar || !editingChar.name.trim()) return;
    onSaveCharacter(editingChar);
    setEditingChar(null);
  };

  const filteredChars = characters.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.shortDescription.toLowerCase().includes(q) ||
      c.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Users className="w-6 h-6 story-accent-text" />
            Atelier Personnages
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Fiches complètes style JanitorAI avec séparation Physique / Personnalité, instructions système et portraits IA ou importés.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un personnage..."
              className="story-surface border rounded-xl pl-9 pr-3 py-2 text-sm text-white focus:outline-none w-56"
            />
          </div>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2.5 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Nouveau Personnage
          </button>
        </div>
      </div>

      {filteredChars.length === 0 ? (
        <div className="text-center py-16 story-surface border rounded-2xl space-y-3">
          <Users className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-sm text-slate-300 font-medium">Aucun personnage trouvé.</p>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2 story-accent-btn rounded-xl text-xs font-semibold cursor-pointer"
          >
            Créer un personnage
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredChars.map((char) => (
            <div
              key={char.id}
              className="story-surface border rounded-2xl overflow-hidden flex flex-col justify-between hover:brightness-110 transition-all"
            >
              <div>
                <div
                  onClick={() =>
                    char.avatarUrl &&
                    openLightbox({
                      url: char.avatarUrl,
                      title: char.name,
                      subtitle: char.tags.join(' · ') || 'Personnage',
                    })
                  }
                  title={char.avatarUrl ? 'Cliquer pour agrandir' : undefined}
                  className={`relative h-60 w-full bg-black/40 overflow-hidden ${
                    char.avatarUrl ? 'cursor-zoom-in' : ''
                  }`}
                >
                  {char.avatarUrl ? (
                    <img
                      src={char.avatarUrl}
                      alt={char.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-600">
                      <Users className="w-12 h-12" />
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
                  <div className="pointer-events-none absolute bottom-3 left-4 right-4">
                    <h3 className="text-lg font-bold text-white">{char.name}</h3>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {char.tags.join(' · ') || 'Personnage'}
                    </p>
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                    {char.shortDescription}
                  </p>
                  <p className="text-xs text-slate-400 font-narrative italic line-clamp-2 pt-2 border-t border-slate-800/70">
                    « {char.firstMessage} »
                  </p>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-black/25 border-t story-border flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onStartChatWithCharacter(char.id)}
                  className="px-3.5 py-1.5 story-accent-btn rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> Discuter
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(char)}
                    className="px-3 py-1.5 bg-black/35 border story-border hover:brightness-125 text-slate-200 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCharacter(char.id)}
                    aria-label={`Supprimer ${char.name}`}
                    className="p-1.5 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 rounded-lg border border-rose-900/50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modale Création / Édition Personnage */}
      {editingChar && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="story-surface border rounded-2xl max-w-4xl w-full p-6 space-y-5 my-8 shadow-2xl">
            <div className="flex items-center justify-between border-b story-border pb-4">
              <h3 className="text-lg font-bold text-white">
                {isCreating ? 'Nouveau Personnage' : `Modifier ${editingChar.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingChar(null)}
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
                  {editingChar.avatarUrl ? (
                    <img
                      src={editingChar.avatarUrl}
                      alt={editingChar.name || 'Portrait'}
                      referrerPolicy="no-referrer"
                      onClick={() =>
                        openLightbox({
                          url: editingChar.avatarUrl,
                          title: editingChar.name || 'Portrait Personnage',
                          subtitle: editingChar.shortDescription,
                        })
                      }
                      title="Cliquer pour agrandir"
                      className="w-40 h-40 rounded-xl object-cover object-top border story-border bg-black/40 cursor-zoom-in hover:brightness-110 transition-all"
                    />
                  ) : (
                    <div className="w-40 h-40 rounded-xl border story-border bg-black/45 flex items-center justify-center text-slate-600">
                      <Users className="w-10 h-10" />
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
                    <Upload className="w-3.5 h-3.5" /> Importer fichier
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadAvatar}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Nom *</label>
                      <input
                        type="text"
                        required
                        value={editingChar.name}
                        onChange={(e) => setEditingChar({ ...editingChar, name: e.target.value })}
                        placeholder="Ex: Jeanne d'Arc"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Tags (séparés par virgule)
                      </label>
                      <input
                        type="text"
                        key={editingChar.id}
                        defaultValue={editingChar.tags.join(', ')}
                        onChange={(e) =>
                          setEditingChar({
                            ...editingChar,
                            tags: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="Historique, Médiéval, Stratège"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Description courte
                    </label>
                    <input
                      type="text"
                      value={editingChar.shortDescription}
                      onChange={(e) =>
                        setEditingChar({ ...editingChar, shortDescription: e.target.value })
                      }
                      placeholder="Résumé en une phrase..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      URL du portrait (ou généré / importé ci-contre)
                    </label>
                    <input
                      type="text"
                      value={editingChar.avatarUrl}
                      onChange={(e) =>
                        setEditingChar({ ...editingChar, avatarUrl: e.target.value })
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>
              </div>

              {/* 2 colonnes : Description physique | Personnalité & Instructions système */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Description physique (apparence & persévérance des scènes)
                  </label>
                  <ExpandableTextarea
                    rows={5}
                    value={editingChar.visualTraits}
                    onChange={(e) =>
                      setEditingChar({ ...editingChar, visualTraits: e.target.value })
                    }
                    placeholder="Cheveux, yeux, morphologie, armure/tenue, traits distinctifs..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500 leading-relaxed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Personnalité & Instructions système (style JanitorAI)
                  </label>
                  <ExpandableTextarea
                    rows={5}
                    value={editingChar.personality}
                    onChange={(e) =>
                      setEditingChar({ ...editingChar, personality: e.target.value })
                    }
                    placeholder="Psychologie, motivations, passé, tics de langage, relations..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500 font-mono leading-relaxed"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Couleur signature des dialogues et du nom dans le salon
                </label>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(CHARACTER_COLOR_PALETTE) as CharacterColorTheme[]).map((colorKey) => {
                    const entry = CHARACTER_COLOR_PALETTE[colorKey];
                    const selected = (editingChar.accentColor || 'amber') === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => setEditingChar({ ...editingChar, accentColor: colorKey })}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                          selected
                            ? 'bg-slate-800 border-white/60 text-white font-semibold'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <span className={`w-3 h-3 rounded-full ${entry.swatchClass}`} />
                        <span>{entry.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Premier message (accroche du salon)
                </label>
                <ExpandableTextarea
                  rows={3}
                  value={editingChar.firstMessage}
                  onChange={(e) =>
                    setEditingChar({ ...editingChar, firstMessage: e.target.value })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Exemples de dialogue (injectés intelligemment en début de session)
                </label>
                <ExpandableTextarea
                  rows={3}
                  value={editingChar.exampleDialogues}
                  onChange={(e) =>
                    setEditingChar({ ...editingChar, exampleDialogues: e.target.value })
                  }
                  placeholder="{{user}} : Bonjour !&#10;{{char}} : *Elle incline la tête.* « Salutations, voyageur. »"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500 font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t story-border">
                <button
                  type="button"
                  onClick={() => setEditingChar(null)}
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

      {editingChar && (
        <PortraitGeneratorModal
          isOpen={showPortraitModal}
          onClose={() => setShowPortraitModal(false)}
          roleLabel="Personnage"
          name={editingChar.name}
          physicalDescription={
            editingChar.visualTraits || editingChar.shortDescription
          }
          personality={editingChar.personality}
          contextHint={editingChar.shortDescription}
          initialExtraMood={portraitMoodPrompt}
          currentAvatarUrl={editingChar.avatarUrl}
          settings={settings}
          onApplyPortrait={(url, extraMood) => {
            setPortraitMoodPrompt(extraMood);
            setEditingChar((prev) => (prev ? { ...prev, avatarUrl: url } : null));
          }}
        />
      )}
    </div>
  );
};
