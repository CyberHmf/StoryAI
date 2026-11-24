import React, { useState, useEffect } from 'react';
import {
  ApiSettings,
  Character,
  ChatResponseRules,
  ChatSession,
  GeneratedScenarioDraft,
  Group,
  Persona,
  ResponseLength,
  ResponseStyle,
  ServerKeyStatus,
  StoryThemeId,
  WorldBook,
} from '../types';
import { defaultResponseRules } from '../utils/storage';
import { STORY_THEMES, STORY_THEME_LIST } from '../utils/storyThemes';
import { ScenarioAiStudio } from './ScenarioAiStudio';
import { ExpandableTextarea } from './ExpandableTextarea';
import { useImageLightbox } from './ImageLightbox';
import {
  MessageSquare,
  Users,
  Plus,
  Trash2,
  ArrowRight,
  ArrowLeft,
  X,
  Check,
  Palette,
  RotateCcw,
  Wand2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

interface ChatListProps {
  chats: ChatSession[];
  characters: Character[];
  groups: Group[];
  personas: Persona[];
  worlds: WorldBook[];
  settings: ApiSettings;
  serverKeyStatus: ServerKeyStatus;
  globalThemeId: StoryThemeId;
  onChangeGlobalTheme: (themeId: StoryThemeId) => void;
  onPreviewTheme: (themeId: StoryThemeId | null) => void;
  preselectTarget?: { type: 'solo' | 'group'; id: string } | null;
  onClearPreselect?: () => void;
  onSelectChat: (chatId: string) => void;
  onCreateChat: (session: ChatSession) => void;
  onCreateGeneratedScenario: (
    draft: GeneratedScenarioDraft,
    target: { personaId?: string; newPersona?: Persona }
  ) => void;
  onDeleteChat: (chatId: string) => void;
  onResetScenario: () => void;
}

export const ChatList: React.FC<ChatListProps> = ({
  chats,
  characters,
  groups,
  personas,
  worlds,
  settings,
  serverKeyStatus,
  globalThemeId,
  onChangeGlobalTheme,
  onPreviewTheme,
  preselectTarget,
  onClearPreselect,
  onSelectChat,
  onCreateChat,
  onCreateGeneratedScenario,
  onDeleteChat,
  onResetScenario,
}) => {
  const { openLightbox } = useImageLightbox();
  const [showModal, setShowModal] = useState(false);
  const [showAiScenarioModal, setShowAiScenarioModal] = useState(false);
  const [aiStudioMode, setAiStudioMode] = useState<'brief' | 'review'>('brief');
  const [aiDraft, setAiDraft] = useState<GeneratedScenarioDraft | null>(null);
  const [aiStatus, setAiStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [aiPersonaId, setAiPersonaId] = useState<string>('__ai_suggested__');
  const [confirmScenarioReset, setConfirmScenarioReset] = useState(false);
  const [chatType, setChatType] = useState<'solo' | 'group'>('solo');
  const [selectedTheme, setSelectedTheme] = useState<StoryThemeId>(globalThemeId || 'studio');
  const [title, setTitle] = useState('');
  const [selectedCharacterId, setSelectedCharacterId] = useState(characters[0]?.id || '');
  const [selectedGroupId, setSelectedGroupId] = useState(groups[0]?.id || '');
  const [selectedPersonaId, setSelectedPersonaId] = useState(personas[0]?.id || '');
  const [selectedWorldIds, setSelectedWorldIds] = useState<string[]>(worlds.map((w) => w.id));
  const [firstMessage, setFirstMessage] = useState('');
  const [exampleDialogues, setExampleDialogues] = useState('');
  const [narrativeBase, setNarrativeBase] = useState(
    'Récit immersif et cohérent. Respect strict des personnalités et du décor.'
  );
  const [memorySummary, setMemorySummary] = useState('');
  const [rules, setRules] = useState<ChatResponseRules>({ ...defaultResponseRules });

  // Synchroniser le premier message & exemples lors du changement de personnage/groupe
  useEffect(() => {
    if (chatType === 'solo') {
      const char = characters.find((c) => c.id === selectedCharacterId);
      if (char) {
        setFirstMessage(char.firstMessage || '');
        setExampleDialogues(char.exampleDialogues || '');
        if (!title) setTitle(`Histoire avec ${char.name}`);
      }
    } else {
      const grp = groups.find((g) => g.id === selectedGroupId);
      if (grp) {
        const firstChar = characters.find((c) => grp.characterIds.includes(c.id));
        setFirstMessage(firstChar?.firstMessage || 'La scène s’ouvre devant vous.');
        setExampleDialogues(firstChar?.exampleDialogues || '');
        if (!title) setTitle(grp.name);
      }
    }
  }, [chatType, selectedCharacterId, selectedGroupId]);

  useEffect(() => {
    if (preselectTarget) {
      setChatType(preselectTarget.type);
      if (preselectTarget.type === 'solo') {
        setSelectedCharacterId(preselectTarget.id);
        const char = characters.find((c) => c.id === preselectTarget.id);
        setTitle(char ? `Histoire avec ${char.name}` : 'Nouveau salon');
      } else {
        setSelectedGroupId(preselectTarget.id);
        const grp = groups.find((g) => g.id === preselectTarget.id);
        setTitle(grp ? grp.name : 'Nouveau groupe');
      }
      setSelectedTheme(globalThemeId || 'studio');
      setShowModal(true);
      onClearPreselect?.();
    }
  }, [preselectTarget]);

  const handleSelectThemeInModal = (themeId: StoryThemeId) => {
    setSelectedTheme(themeId);
    onPreviewTheme(themeId);
    const themeDef = STORY_THEMES[themeId];
    if (themeDef) {
      setNarrativeBase(themeDef.defaultNarrativeBase);
    }
  };

  const handleCloseModal = () => {
    setShowModal(false);
    onPreviewTheme(null);
  };

  const handleOpenAiScenarioModal = () => {
    setAiStudioMode('brief');
    setAiStatus(null);
    setAiPersonaId('__ai_suggested__');
    setShowAiScenarioModal(true);
  };

  const handleOpenCreate = () => {
    const defaultChar = characters[0];
    const startTheme = globalThemeId || 'studio';
    setChatType('solo');
    setSelectedTheme(startTheme);
    onPreviewTheme(startTheme);
    setSelectedCharacterId(defaultChar?.id || '');
    setSelectedGroupId(groups[0]?.id || '');
    setSelectedPersonaId(personas[0]?.id || '');
    setSelectedWorldIds(worlds.map((w) => w.id));
    setTitle(defaultChar ? `Histoire avec ${defaultChar.name}` : 'Nouveau salon');
    setFirstMessage(defaultChar?.firstMessage || '');
    setExampleDialogues(defaultChar?.exampleDialogues || '');
    setNarrativeBase(STORY_THEMES[startTheme].defaultNarrativeBase);
    setMemorySummary('');
    setRules({ ...defaultResponseRules });
    setShowModal(true);
  };

  const toggleWorld = (worldId: string) => {
    setSelectedWorldIds((prev) =>
      prev.includes(worldId) ? prev.filter((id) => id !== worldId) : [...prev, worldId]
    );
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const persona = personas.find((p) => p.id === selectedPersonaId) || personas[0];
    let finalTitle = title.trim();
    let speakerName = 'Narrateur';
    let speakerCharId: string | undefined = undefined;

    if (chatType === 'solo') {
      const char = characters.find((c) => c.id === selectedCharacterId);
      if (!char) return;
      if (!finalTitle) finalTitle = `${char.name} & ${persona?.name || 'Voyageur'}`;
      speakerName = char.name;
      speakerCharId = char.id;
    } else {
      const group = groups.find((g) => g.id === selectedGroupId);
      if (!group) return;
      if (!finalTitle) finalTitle = group.name;
      const firstChar = characters.find((c) => group.characterIds.includes(c.id));
      speakerName = firstChar?.name || 'Narrateur';
      speakerCharId = firstChar?.id;
    }

    const openingContent =
      firstMessage.trim() || `*La scène commence avec ${speakerName}.*`;

    const newChat: ChatSession = {
      id: 'chat-' + Date.now(),
      title: finalTitle,
      type: chatType,
      characterId: chatType === 'solo' ? selectedCharacterId : undefined,
      groupId: chatType === 'group' ? selectedGroupId : undefined,
      personaId: selectedPersonaId,
      worldIds: selectedWorldIds,
      memorySummary:
        memorySummary.trim() ||
        `Début de la session avec ${persona?.name || 'Voyageur'}.`,
      narrativeBase: narrativeBase.trim(),
      storyTheme: selectedTheme,
      responseRules: { ...rules },
      exampleDialoguesOverride: exampleDialogues,
      messages: [
        {
          id: 'msg-' + Date.now(),
          role: 'assistant',
          senderName: speakerName,
          characterId: speakerCharId,
          content: openingContent,
          timestamp: Date.now(),
          swipes: [openingContent],
          swipeIndex: 0,
        },
      ],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    onPreviewTheme(null);
    onCreateChat(newChat);
    setShowModal(false);
    onSelectChat(newChat.id);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src="/logo.png"
            alt="StoryAI"
            className="w-10 h-10 rounded-xl object-cover border border-white/10 shadow-md shrink-0"
          />
          <div>
            <h2 className="text-2xl font-bold text-white">
              Salons de Roleplay & Histoires
            </h2>
            <p className="text-slate-400 text-sm mt-0.5">
              Choisissez un univers visuel puis discutez en solo ou en groupe (max 3 personnages).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setConfirmScenarioReset(true)}
            title="Revenir aux salons, personnages et monde de départ sans toucher aux modèles ni au Persona"
            className="px-3.5 py-2.5 story-surface border hover:brightness-125 text-slate-200 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 story-accent-text" /> Reset Scénario
          </button>
          <button
            type="button"
            onClick={handleOpenAiScenarioModal}
            className="px-3.5 py-2.5 story-accent-soft border hover:brightness-115 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5" /> Scénario IA
          </button>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2.5 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Nouveau Salon
          </button>
        </div>
      </div>

      {chats.length === 0 ? (
        <div className="text-center py-16 story-surface border rounded-2xl space-y-4">
          <MessageSquare className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-sm text-slate-300 font-medium">Aucun salon de roleplay ouvert.</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleOpenAiScenarioModal}
              className="px-5 py-2.5 story-accent-soft border hover:brightness-115 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" /> Générer un scénario via IA
            </button>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-5 py-2.5 story-accent-btn rounded-xl text-xs font-semibold cursor-pointer"
            >
              Créer votre premier salon
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {chats.map((chat) => {
            const char = chat.characterId
              ? characters.find((c) => c.id === chat.characterId)
              : null;
            const group = chat.groupId ? groups.find((g) => g.id === chat.groupId) : null;
            const persona = personas.find((p) => p.id === chat.personaId);
            const avatar = char?.avatarUrl || group?.avatarUrl || '';
            const lastMsg = chat.messages[chat.messages.length - 1]?.content || 'Salon prêt';
            const chatTheme = STORY_THEMES[chat.storyTheme || 'studio'] || STORY_THEMES.studio;

            return (
              <div
                key={chat.id}
                onClick={() => onSelectChat(chat.id)}
                className="story-surface border hover:brightness-110 rounded-2xl p-5 cursor-pointer transition-all flex items-center justify-between gap-4 group"
              >
                <div className="flex items-center gap-4 min-w-0">
                  {avatar ? (
                    <img
                      src={avatar}
                      alt={chat.title}
                      referrerPolicy="no-referrer"
                      onClick={(e) => {
                        e.stopPropagation();
                        openLightbox({
                          url: avatar,
                          title: chat.title,
                          subtitle: `${chatTheme.name} · ${chat.type === 'group' ? 'Groupe' : 'Solo'}`,
                        });
                      }}
                      title="Cliquer pour agrandir l'avatar"
                      className="w-16 h-16 rounded-xl object-cover object-top border shrink-0 cursor-zoom-in hover:brightness-115 transition-all"
                      style={{ borderColor: chatTheme.colors.accent }}
                    />
                  ) : (
                    <div
                      className="w-16 h-16 rounded-xl border bg-black/45 flex items-center justify-center shrink-0 text-slate-500"
                      style={{ borderColor: chatTheme.colors.accent }}
                    >
                      {chat.type === 'group' ? (
                        <Users className="w-7 h-7" />
                      ) : (
                        <MessageSquare className="w-7 h-7" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
                      <span
                        className="inline-block w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: chatTheme.colors.accent }}
                      />
                      <span style={{ color: chatTheme.colors.accentText }} className="font-medium">
                        {chatTheme.name}
                      </span>
                      <span>·</span>
                      <span>{chat.type === 'group' ? 'Groupe' : 'Solo'}</span>
                      <span>·</span>
                      <span>{persona?.name || 'Voyageur'}</span>
                      <span>·</span>
                      <span className="font-mono-tabular">{chat.messages.length} msg</span>
                    </div>
                    <h3 className="font-bold text-white text-base truncate">{chat.title}</h3>
                    <p className="text-xs text-slate-400 truncate font-narrative italic">
                      {lastMsg}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteChat(chat.id);
                    }}
                    aria-label="Supprimer le salon"
                    className="p-2 text-slate-500 hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors"
                    style={{
                      backgroundColor: chatTheme.colors.accentSoft,
                      color: chatTheme.colors.accentText,
                    }}
                  >
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modale complète de configuration d'un nouveau Chat */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="story-surface border rounded-2xl max-w-3xl w-full p-6 space-y-5 my-8 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: 'var(--story-border)' }}>
              <div>
                <h3 className="text-lg font-bold text-white">
                  Configurer un nouveau Salon de Roleplay
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Choisissez l’univers visuel : l’application adopte instantanément ses couleurs.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="p-2 text-slate-400 hover:text-white rounded-lg bg-black/30 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
              {/* Choix du Thème de Story (Aperçu en direct !) */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5" style={{ color: 'var(--story-accent-text)' }} />
                  1. Thème & Atmosphère de l’histoire
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {STORY_THEME_LIST.map((themeDef) => {
                    const isPicked = selectedTheme === themeDef.id;
                    return (
                      <button
                        key={themeDef.id}
                        type="button"
                        onClick={() => handleSelectThemeInModal(themeDef.id)}
                        style={{
                          backgroundColor: themeDef.colors.surface,
                          borderColor: isPicked ? themeDef.colors.accent : themeDef.colors.border,
                          boxShadow: isPicked
                            ? `0 0 0 1px ${themeDef.colors.accent}`
                            : undefined,
                        }}
                        className="p-3 rounded-xl border text-left transition-all cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-bold text-white">{themeDef.name}</span>
                          <div className="flex items-center gap-1">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: themeDef.colors.accent }}
                            />
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: themeDef.colors.accentText }}
                            />
                          </div>
                        </div>
                        <div
                          className="text-[11px] font-medium"
                          style={{ color: themeDef.colors.accentText }}
                        >
                          {themeDef.subtitle}
                        </div>
                        <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">
                          {themeDef.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
              {/* Mode & Titre */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Mode de discussion
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setChatType('solo')}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        chatType === 'solo'
                          ? 'story-accent-soft'
                          : 'bg-black/30 story-border text-slate-400'
                      }`}
                    >
                      Personnage Solo
                    </button>
                    <button
                      type="button"
                      onClick={() => setChatType('group')}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        chatType === 'group'
                          ? 'story-accent-soft'
                          : 'bg-black/30 story-border text-slate-400'
                      }`}
                    >
                      Groupe (Max 3)
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Titre de l’histoire
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex: L'Énigme de Minuit"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              {/* Sélection Acteurs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {chatType === 'solo' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Personnage IA
                    </label>
                    <select
                      value={selectedCharacterId}
                      onChange={(e) => setSelectedCharacterId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                    >
                      {characters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Groupe de personnages
                    </label>
                    <select
                      value={selectedGroupId}
                      onChange={(e) => setSelectedGroupId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                    >
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} ({g.characterIds.slice(0, 3).length} persos)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Votre Persona joueur
                  </label>
                  <select
                    value={selectedPersonaId}
                    onChange={(e) => setSelectedPersonaId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    {personas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Règles de style de réponses */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="text-xs font-semibold text-slate-200">
                  Règles de style & Maîtrise des Tokens
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Style narratif</label>
                    <select
                      value={rules.style}
                      onChange={(e) =>
                        setRules({ ...rules, style: e.target.value as ResponseStyle })
                      }
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="roleplay">Roleplay (*action* « dialogue »)</option>
                      <option value="roman">Roman immersif (3e personne)</option>
                      <option value="dialogue_direct">Discussion directe</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Longueur cible</label>
                    <select
                      value={rules.length}
                      onChange={(e) =>
                        setRules({ ...rules, length: e.target.value as ResponseLength })
                      }
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="courte">Courte & dynamique</option>
                      <option value="equilibree">Équilibrée (Recommandé)</option>
                      <option value="detaillee">Littéraire détaillée</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Fenêtre glissante ({rules.contextWindowMessages} msg)
                    </label>
                    <input
                      type="range"
                      min={4}
                      max={24}
                      step={2}
                      value={rules.contextWindowMessages}
                      onChange={(e) =>
                        setRules({
                          ...rules,
                          contextWindowMessages: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-violet-500 mt-1.5"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Consignes de réponse personnalisées (optionnel)
                  </label>
                  <input
                    type="text"
                    value={rules.customRules}
                    onChange={(e) => setRules({ ...rules, customRules: e.target.value })}
                    placeholder="Ex: Tutoiement obligatoire, vocabulaire soutenu du XIXe siècle..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>

              {/* Base narrative stricte & Premier message */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Base narrative stricte (cadre immuable)
                  </label>
                  <ExpandableTextarea
                    rows={3}
                    value={narrativeBase}
                    onChange={(e) => setNarrativeBase(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Mémoire de départ (optionnel)
                  </label>
                  <ExpandableTextarea
                    rows={3}
                    value={memorySummary}
                    onChange={(e) => setMemorySummary(e.target.value)}
                    placeholder="Faits déjà connus des personnages avant le premier message..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Premier message du salon (modifiable pour cette partie)
                </label>
                <ExpandableTextarea
                  rows={3}
                  value={firstMessage}
                  onChange={(e) => setFirstMessage(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-narrative"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Exemples de dialogue pour ce salon
                </label>
                <ExpandableTextarea
                  rows={2}
                  value={exampleDialogues}
                  onChange={(e) => setExampleDialogues(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              {/* Mondes & Lorebooks */}
              {worlds.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-2">
                    Mondes & Lorebooks à intégrer
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {worlds.map((w) => {
                      const active = selectedWorldIds.includes(w.id);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => toggleWorld(w.id)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                            active
                              ? 'story-accent-soft'
                              : 'bg-black/30 story-border text-slate-400'
                          }`}
                        >
                          {w.name} ({w.entries.length} entrées)
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t story-border">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2 bg-black/40 border story-border text-slate-200 rounded-xl text-sm cursor-pointer hover:brightness-125"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4" /> Ouvrir le Salon
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modale Générateur de Scénario IA One-Shot */}
      {showAiScenarioModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="story-surface-alt border rounded-2xl max-w-7xl w-full p-6 md:p-7 space-y-5 my-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b story-border pb-4">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Wand2 className="w-5 h-5 story-accent-text" />
                  Créateur de Scénario One-Shot IA
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  L’IA génère monde, lorebooks, 1 à 3 personnages (+ portraits), Persona joueur adapté et jauges RPG prêts à jouer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAiScenarioModal(false)}
                className="p-2 text-slate-400 hover:text-white rounded-lg bg-black/35 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {aiStatus && (
              <div
                className={`p-3 rounded-xl flex items-center gap-2 text-xs border ${
                  aiStatus.type === 'success'
                    ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
                    : 'bg-rose-950/40 border-rose-800/60 text-rose-300'
                }`}
              >
                {aiStatus.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{aiStatus.text}</span>
              </div>
            )}

            <div className="max-h-[70vh] overflow-y-auto pr-1">
              <ScenarioAiStudio
                settings={settings}
                serverKeyStatus={serverKeyStatus}
                mode={aiStudioMode}
                onModeChange={(nextMode) => {
                  if (nextMode === 'review' && aiStudioMode === 'brief') {
                    setAiPersonaId('__ai_suggested__');
                  }
                  setAiStudioMode(nextMode);
                }}
                draft={aiDraft}
                onDraftChange={setAiDraft}
                onStatusMessage={setAiStatus}
                showPersonaTab={true}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t story-border">
              {aiStudioMode === 'brief' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setShowAiScenarioModal(false)}
                    className="px-4 py-2 story-surface border text-slate-200 rounded-xl text-xs font-medium cursor-pointer"
                  >
                    Annuler
                  </button>
                  {aiDraft && (
                    <button
                      type="button"
                      onClick={() => setAiStudioMode('review')}
                      className="px-4 py-2 story-accent-soft border rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Reprendre le brouillon généré</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setAiStatus(null);
                      setAiStudioMode('brief');
                    }}
                    className="px-4 py-2 story-surface border hover:brightness-125 text-slate-200 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Retour au brief
                  </button>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400">Persona :</span>
                      <select
                        value={aiPersonaId}
                        onChange={(e) => setAiPersonaId(e.target.value)}
                        className="bg-black/45 border story-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none max-w-xs"
                      >
                        <option value="__ai_suggested__">
                          ✨ Créer Persona IA : {aiDraft?.suggestedPersona?.name?.trim() || 'Suggéré'}
                        </option>
                        {personas.map((p) => (
                          <option key={p.id} value={p.id}>
                            Réutiliser : {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={!aiDraft || aiDraft.characters.length === 0}
                      onClick={() => {
                        if (!aiDraft) return;
                        if (aiPersonaId === '__ai_suggested__') {
                          const sp = aiDraft.suggestedPersona;
                          const phys = sp?.physicalDescription?.trim() || '';
                          const pers = sp?.personalityTraits?.trim() || '';
                          const startPos =
                            sp?.startPosition?.trim() || aiDraft.suggestedPersonaStart?.trim() || '';
                          const endPos =
                            sp?.endPosition?.trim() || aiDraft.suggestedPersonaEnd?.trim() || '';
                          const newPersona: Persona = {
                            id: 'persona-' + Date.now(),
                            name: sp?.name?.trim() || 'Voyageur',
                            description:
                              [phys, pers].filter(Boolean).join(' — ') ||
                              sp?.personalHistory?.trim() ||
                              'Protagoniste du scénario.',
                            physicalDescription: phys,
                            personalityTraits: pers,
                            personalHistory: sp?.personalHistory?.trim() || '',
                            startPosition: startPos,
                            endPosition: endPos,
                            portraitMoodPrompt: sp?.portraitMoodPrompt || '',
                            scenario: startPos,
                            avatarUrl: sp?.avatarUrl || '',
                            accentColor: 'sky',
                          };
                          onCreateGeneratedScenario(aiDraft, { newPersona });
                        } else {
                          onCreateGeneratedScenario(aiDraft, {
                            personaId: aiPersonaId || personas[0]?.id || '',
                          });
                        }
                        setShowAiScenarioModal(false);
                      }}
                      className="px-5 py-2.5 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Créer et ouvrir le salon</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modale de confirmation Reset Scénario */}
      {confirmScenarioReset && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="story-surface border rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-white">Réinitialiser le scénario de départ ?</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Vous allez revenir à la configuration de départ :{' '}
              <strong>Aria Vex</strong>, <strong>Kaelen Voss</strong>, la <strong>Cellule Néo-Paris</strong>, le monde{' '}
              <strong>Néo-Paris 2188</strong> et le salon <strong>Opération Chimère</strong>.
            </p>
            <p className="text-xs text-emerald-300 bg-emerald-950/35 border border-emerald-800/50 rounded-xl p-3">
              Vos clés API, vos modèles LLM / Images sélectionnés et votre Persona joueur restent intacts.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmScenarioReset(false)}
                className="px-4 py-2 bg-zinc-800 text-slate-200 rounded-xl text-sm cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmScenarioReset(false);
                  onResetScenario();
                }}
                className="px-5 py-2 story-accent-btn rounded-xl text-sm font-semibold cursor-pointer"
              >
                Restaurer le scénario
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
