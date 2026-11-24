import React, { useState } from 'react';
import { Character, Group } from '../types';
import { compressImageFileToDataUrl } from '../utils/imageUtils';
import { useImageLightbox } from './ImageLightbox';
import { Layers, Plus, Trash2, Edit3, X, Check, Upload, MessageSquare, User, Users } from 'lucide-react';

interface GroupListProps {
  groups: Group[];
  characters: Character[];
  onSaveGroup: (group: Group) => void;
  onDeleteGroup: (id: string) => void;
  onStartChatWithGroup: (groupId: string) => void;
}

export const GroupList: React.FC<GroupListProps> = ({
  groups,
  characters,
  onSaveGroup,
  onDeleteGroup,
  onStartChatWithGroup,
}) => {
  const { openLightbox } = useImageLightbox();
  const [editingGroup, setEditingGroup] = useState<Group | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleOpenCreate = () => {
    setErrorMsg(null);
    setEditingGroup({
      id: 'group-' + Date.now(),
      name: '',
      description: '',
      characterIds: [],
      avatarUrl: '',
    });
    setIsCreating(true);
  };

  const handleOpenEdit = (g: Group) => {
    setErrorMsg(null);
    setEditingGroup({ ...g });
    setIsCreating(false);
  };

  const handleToggleCharacter = (charId: string) => {
    if (!editingGroup) return;
    setErrorMsg(null);
    const exists = editingGroup.characterIds.includes(charId);
    let newIds = [...editingGroup.characterIds];
    if (exists) {
      newIds = newIds.filter((id) => id !== charId);
    } else {
      if (newIds.length >= 3) {
        setErrorMsg('Maximum 3 personnages autorisés dans un groupe de roleplay.');
        return;
      }
      newIds.push(charId);
    }
    setEditingGroup({ ...editingGroup, characterIds: newIds });
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setEditingGroup((prev) => (prev ? { ...prev, avatarUrl: dataUrl } : null));
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGroup || !editingGroup.name.trim() || editingGroup.characterIds.length === 0) {
      setErrorMsg('Sélectionnez au moins un personnage et donnez un nom au groupe.');
      return;
    }
    onSaveGroup({
      ...editingGroup,
      characterIds: editingGroup.characterIds.slice(0, 3),
    });
    setEditingGroup(null);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-20">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Layers className="w-6 h-6 story-accent-text" />
            Groupes de Personnages
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Réunissez jusqu’à 3 personnages pour alterner leurs répliques au clic ou par mention dans le salon.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenCreate}
          className="px-4 py-2.5 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Nouveau Groupe
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {groups.map((group) => {
          const groupChars = characters.filter((c) => group.characterIds.includes(c.id));
          return (
            <div
              key={group.id}
              className="story-surface border rounded-2xl p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    {group.avatarUrl ? (
                      <img
                        src={group.avatarUrl}
                        alt={group.name}
                        referrerPolicy="no-referrer"
                        onClick={() =>
                          openLightbox({
                            url: group.avatarUrl,
                            title: group.name,
                            subtitle: 'Emblème du groupe',
                          })
                        }
                        title="Cliquer pour agrandir"
                        className="w-14 h-14 rounded-xl object-cover object-top border border-slate-700 shrink-0 cursor-zoom-in hover:brightness-115 transition-all"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-xl border border-slate-700 bg-black/45 flex items-center justify-center shrink-0 text-slate-500">
                        <Users className="w-6 h-6" />
                      </div>
                    )}
                    <div>
                      <h3 className="text-lg font-bold text-white">{group.name}</h3>
                      <p className="text-xs text-slate-400 mt-0.5">{group.description}</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-800/70">
                  <span className="text-xs font-medium text-slate-400">
                    Membres ({groupChars.length} / 3 max)
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {groupChars.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800"
                      >
                        {c.avatarUrl ? (
                          <img
                            src={c.avatarUrl}
                            alt={c.name}
                            referrerPolicy="no-referrer"
                            onClick={() =>
                              openLightbox({
                                url: c.avatarUrl,
                                title: c.name,
                                subtitle: `Membre de ${group.name}`,
                              })
                            }
                            title={`Agrandir ${c.name}`}
                            className="w-6 h-6 rounded-full object-cover object-top cursor-zoom-in hover:brightness-125 transition-all"
                          />
                        ) : (
                          <span className="w-6 h-6 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-400">
                            <User className="w-3.5 h-3.5" />
                          </span>
                        )}
                        <span className="text-xs text-slate-200 font-medium">{c.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t story-border">
                <button
                  type="button"
                  onClick={() => onStartChatWithGroup(group.id)}
                  className="px-3.5 py-1.5 story-accent-btn rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> Lancer un salon
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(group)}
                    className="px-3 py-1.5 bg-black/35 border story-border hover:brightness-125 text-slate-200 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteGroup(group.id)}
                    className="p-1.5 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 rounded-lg text-xs border border-rose-900/50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {editingGroup && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="story-surface border rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b story-border pb-4">
              <h3 className="text-lg font-bold text-white">
                {isCreating ? 'Créer un Groupe (Max 3)' : `Modifier ${editingGroup.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingGroup(null)}
                className="p-2 text-slate-400 hover:text-white rounded-lg bg-slate-800/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-800 text-rose-300 text-xs">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-center gap-4">
                {editingGroup.avatarUrl ? (
                  <img
                    src={editingGroup.avatarUrl}
                    alt="Emblème du groupe"
                    referrerPolicy="no-referrer"
                    onClick={() =>
                      openLightbox({
                        url: editingGroup.avatarUrl,
                        title: editingGroup.name || 'Emblème du groupe',
                      })
                    }
                    title="Cliquer pour agrandir"
                    className="w-16 h-16 rounded-xl object-cover object-top border border-slate-700 cursor-zoom-in hover:brightness-115 transition-all"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl border border-slate-700 bg-black/45 flex items-center justify-center text-slate-500">
                    <Users className="w-7 h-7" />
                  </div>
                )}
                <label className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Changer l’illustration
                  <input type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Nom du groupe *</label>
                <input
                  type="text"
                  required
                  value={editingGroup.name}
                  onChange={(e) => setEditingGroup({ ...editingGroup, name: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Description</label>
                <input
                  type="text"
                  value={editingGroup.description}
                  onChange={(e) => setEditingGroup({ ...editingGroup, description: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Sélectionner les personnages ({editingGroup.characterIds.length}/3) :
                </label>
                <div className="grid grid-cols-1 gap-2 max-h-52 overflow-y-auto">
                  {characters.map((c) => {
                    const isSelected = editingGroup.characterIds.includes(c.id);
                    return (
                      <div
                        key={c.id}
                        onClick={() => handleToggleCharacter(c.id)}
                        className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-colors ${
                          isSelected
                            ? 'story-accent-soft'
                            : 'bg-black/35 story-border text-slate-400 hover:brightness-125'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          {c.avatarUrl ? (
                            <img
                              src={c.avatarUrl}
                              alt={c.name}
                              referrerPolicy="no-referrer"
                              onClick={(e) => {
                                e.stopPropagation();
                                openLightbox({
                                  url: c.avatarUrl,
                                  title: c.name,
                                  subtitle: c.shortDescription,
                                });
                              }}
                              title={`Agrandir ${c.name}`}
                              className="w-8 h-8 rounded-lg object-cover object-top cursor-zoom-in hover:brightness-115 transition-all"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-lg bg-black/50 border border-slate-700 flex items-center justify-center text-slate-400">
                              <User className="w-4 h-4" />
                            </div>
                          )}
                          <div>
                            <div className="text-xs font-semibold text-slate-200">{c.name}</div>
                            <div className="text-[11px] text-slate-400 line-clamp-1">
                              {c.shortDescription}
                            </div>
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 story-accent-text shrink-0" />}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t story-border">
                <button
                  type="button"
                  onClick={() => setEditingGroup(null)}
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
    </div>
  );
};
