import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ApiSettings,
  Character,
  CharacterLiveState,
  ChatMessage,
  ChatSession,
  GalleryItem,
  Group,
  Persona,
  ResponseLength,
  ResponseStyle,
  SecretRoom,
  SecretRoomVisibility,
  StoryThemeId,
  WorldBook,
} from '../types';
import {
  buildOptimizedContext,
  evaluateGaugeThresholds,
  stripLeadingSpeakerPrefixes,
  TriggeredGaugeEvent,
} from '../utils/contextEngine';
import { ColorPaletteEntry, resolveCharacterTheme } from '../utils/roleplayTheme';
import { STORY_THEME_LIST } from '../utils/storyThemes';
import { preparePortraitReferenceForImg2Img } from '../utils/imageUtils';
import { StoryDirectorPanel } from './StoryDirectorPanel';
import { RelationshipGraphPanel } from './RelationshipGraphPanel';
import { ExpandableTextarea } from './ExpandableTextarea';
import { useImageLightbox } from './ImageLightbox';
import {
  Send,
  Sparkles,
  ArrowLeft,
  RefreshCw,
  Image as ImageIcon,
  Edit2,
  Trash2,
  ChevronLeft,
  ChevronRight,
  PanelRight,
  Check,
  X,
  Plus,
  Wand2,
  Minimize2,
  AlertCircle,
  Maximize2,
  BookOpen,
  MessageSquare,
  Palette,
  Clapperboard,
  FastForward,
  Camera,
  Compass,
  Zap,
  User,
  Lock,
  Eye,
  Megaphone,
  Globe,
} from 'lucide-react';

interface ChatRoomProps {
  chat: ChatSession;
  characters: Character[];
  groups: Group[];
  personas: Persona[];
  worlds: WorldBook[];
  settings: ApiSettings;
  onUpdateChat: (updated: ChatSession) => void;
  onBack: () => void;
  onAddGalleryItem: (item: GalleryItem) => void;
}

export const ChatRoom: React.FC<ChatRoomProps> = ({
  chat,
  characters,
  groups,
  personas,
  worlds,
  settings,
  onUpdateChat,
  onBack,
  onAddGalleryItem,
}) => {
  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeSpeakerId, setActiveSpeakerId] = useState<string | null>(null);
  const [showContextPanel, setShowContextPanel] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Panneau latéral : Mémoire/Tokens vs Scénariste/Jauges vs Relations/États
  const [sidebarTab, setSidebarTab] = useState<'memory' | 'director' | 'relations'>('memory');

  // Raccourcis barre d'input : image rapide, scène en cours, choix RPG & seuils de jauges
  const [showQuickImageBar, setShowQuickImageBar] = useState(false);
  const [quickImagePrompt, setQuickImagePrompt] = useState('');
  const [quickSceneStatus, setQuickSceneStatus] = useState<string | null>(null);
  const [suggestedChoices, setSuggestedChoices] = useState<{ tone: string; text: string }[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [thresholdAlert, setThresholdAlert] = useState<TriggeredGaugeEvent | null>(null);

  // Édition de message
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');

  // Secret Rooms (apartés privés par personnage en mode groupe)
  const [activeRoomCharId, setActiveRoomCharId] = useState<string | null>(null);
  const [compactingSecretRoomId, setCompactingSecretRoomId] = useState<string | null>(null);
  const [revealModal, setRevealModal] = useState<{
    charId: string;
    text: string;
    postPublicMessage: boolean;
  } | null>(null);

  // Compactage mémoire & Analyse des relations/états
  const [compactingMemory, setCompactingMemory] = useState(false);
  const [analyzingStates, setAnalyzingStates] = useState(false);

  // Mise en scène visuelle : 'scene' (grandes cartes théâtre/roman) ou 'compact'
  const [displayMode, setDisplayMode] = useState<'scene' | 'compact'>('scene');
  const { openLightbox } = useImageLightbox();

  // Génération d'image de scène avancée
  const [showImageModal, setShowImageModal] = useState(false);
  const [targetImageMsgId, setTargetImageMsgId] = useState<string | null>(null);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [analyzingScene, setAnalyzingScene] = useState(false);
  const [customImagePrompt, setCustomImagePrompt] = useState('');
  const [autoTags, setAutoTags] = useState<string[]>([
    'plan moyen',
    'visages nets',
    'ambiance cinématique',
  ]);
  const [newTagInput, setNewTagInput] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '16:9' | '4:3' | '3:4'>('16:9');
  const [selectedSceneCharIds, setSelectedSceneCharIds] = useState<string[]>([]);
  const sceneCharsManuallyEditedRef = useRef(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const lastEnterTimeRef = useRef<number>(0);
  const latestChatRef = useRef<ChatSession>(chat);

  useEffect(() => {
    latestChatRef.current = chat;
  }, [chat]);

  const commitChatUpdate = (nextChat: ChatSession) => {
    latestChatRef.current = nextChat;
    onUpdateChat(nextChat);
  };

  const persona = personas.find((p) => p.id === chat.personaId) || personas[0];
  const group = chat.groupId ? groups.find((g) => g.id === chat.groupId) : null;
  const soloChar = chat.characterId ? characters.find((c) => c.id === chat.characterId) : null;
  const groupChars = useMemo(
    () =>
      group
        ? characters.filter((c) => group.characterIds.includes(c.id)).slice(0, 3)
        : soloChar
        ? [soloChar]
        : [],
    [group, soloChar, characters]
  );

  const getSecretRoomData = (session: ChatSession, charId: string): SecretRoom => {
    return (
      session.secretRooms?.[charId] || {
        characterId: charId,
        visibility: 'private',
        messages: [],
        memorySummary: '',
        lastSummarizedCount: 0,
        updatedAt: session.updatedAt,
      }
    );
  };

  const isSecretRoom = chat.type === 'group' && Boolean(activeRoomCharId);
  const activeSecretChar = useMemo(
    () =>
      isSecretRoom && activeRoomCharId
        ? groupChars.find((c) => c.id === activeRoomCharId) || null
        : null,
    [isSecretRoom, activeRoomCharId, groupChars]
  );
  const activeSecretRoom = useMemo(
    () =>
      isSecretRoom && activeRoomCharId
        ? getSecretRoomData(chat, activeRoomCharId)
        : null,
    [isSecretRoom, activeRoomCharId, chat]
  );
  const displayedMessages = isSecretRoom
    ? activeSecretRoom?.messages || []
    : chat.messages;

  // Réinitialiser la Secret Room active uniquement si l'on change de salon
  useEffect(() => {
    setActiveRoomCharId(null);
    setRevealModal(null);
    setActiveSpeakerId(null);
    setEditingMsgId(null);
    setSuggestedChoices([]);
  }, [chat.id, chat.type]);

  const detectActiveSceneActorIds = (msgsSubset: ChatMessage[]): string[] => {
    if (isSecretRoom && activeRoomCharId) {
      const ids = [activeRoomCharId];
      if (persona && ids.length < 3) ids.push(PERSONA_REF_ID);
      return ids;
    }

    const recent = msgsSubset.slice(-4);
    const scores = new Map<string, number>();

    for (const c of groupChars) {
      scores.set(c.id, c.avatarUrl ? 1 : 0);
    }
    if (persona) {
      scores.set(PERSONA_REF_ID, persona.avatarUrl ? 1 : 0);
    }

    recent.forEach((m, idx) => {
      const weight = 10 + idx * 3;
      if (m.role === 'user' && persona) {
        scores.set(PERSONA_REF_ID, (scores.get(PERSONA_REF_ID) || 0) + weight);
      } else if (m.characterId && scores.has(m.characterId)) {
        scores.set(m.characterId, (scores.get(m.characterId) || 0) + weight);
      }
      // Vérifier aussi les entêtes multi-intervenants éventuels ([Nom] :)
      for (const c of groupChars) {
        const firstWord = c.name.split(/\s+/)[0]?.toLowerCase() || '';
        if (
          firstWord.length >= 3 &&
          new RegExp(`\\[${firstWord}[^\\]]*\\]`, 'i').test(m.content || '')
        ) {
          scores.set(c.id, (scores.get(c.id) || 0) + weight);
        }
      }
    });

    const ranked = Array.from(scores.entries())
      .filter(([, sc]) => sc > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);

    if (ranked.length > 0) {
      return ranked.slice(0, 3);
    }
    const fallback = groupChars.slice(0, 2).map((c) => c.id);
    if (persona?.avatarUrl && fallback.length < 3) fallback.push(PERSONA_REF_ID);
    return fallback.slice(0, 3);
  };

  // Réinitialiser la sélection manuelle de visages lorsqu'on change de salon ou d'aparté
  useEffect(() => {
    sceneCharsManuallyEditedRef.current = false;
  }, [chat.id, activeRoomCharId]);

  // Sélectionner automatiquement jusqu'à 3 acteurs réellement actifs dans la scène (Personnages + Persona)
  useEffect(() => {
    if (sceneCharsManuallyEditedRef.current) return;
    setSelectedSceneCharIds(detectActiveSceneActorIds(displayedMessages));
  }, [chat.id, activeRoomCharId, groupChars.length, persona?.id, displayedMessages.length]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [displayedMessages.length, loading, activeRoomCharId]);

  // Ajustement vertical automatique de la zone de saisie du chat
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(Math.max(el.scrollHeight, 48), 240);
    el.style.height = `${nextHeight}px`;
  }, [inputMessage]);

  // Déterminer quel personnage va répondre et calculer le budget tokens en direct
  const currentTargetChar = useMemo(() => {
    if (isSecretRoom && activeSecretChar) return activeSecretChar;
    if (chat.type === 'solo' && soloChar) return soloChar;
    if (activeSpeakerId) {
      const found = groupChars.find((c) => c.id === activeSpeakerId);
      if (found) return found;
    }
    return groupChars[0];
  }, [isSecretRoom, activeSecretChar, chat.type, soloChar, groupChars, activeSpeakerId]);

  const contextPreview = useMemo(() => {
    if (!currentTargetChar) return null;
    return buildOptimizedContext({
      chat,
      respondingChar: currentTargetChar,
      groupChars,
      persona,
      worlds,
      activeSecretRoomCharId: isSecretRoom ? activeRoomCharId : null,
    });
  }, [chat, currentTargetChar, groupChars, persona, worlds, isSecretRoom, activeRoomCharId]);

  const PERSONA_REF_ID = '__persona__';

  const getProviderCredentials = (targetProvider: ApiSettings['provider'], explicitModel?: string) => {
    const apiKey =
      targetProvider === 'openrouter'
        ? settings.openrouterKey
        : targetProvider === 'groq'
        ? settings.groqKey
        : targetProvider === 'nanogpt'
        ? settings.nanogptKey
        : settings.geminiKey;
    const defaultModel =
      targetProvider === 'openrouter'
        ? settings.openrouterModel
        : targetProvider === 'groq'
        ? settings.groqModel
        : targetProvider === 'nanogpt'
        ? settings.nanogptModel
        : settings.geminiModel;
    return { provider: targetProvider, apiKey: apiKey || undefined, model: explicitModel?.trim() || defaultModel };
  };

  const getActiveApiCredentials = () => getProviderCredentials(settings.provider);

  const getAnalysisApiCredentials = () =>
    getProviderCredentials(
      settings.analysisProvider || settings.provider,
      settings.analysisModel
    );

  const narratorVirtualChar: Character = useMemo(
    () => ({
      id: '__narrator__',
      name: chat.narrator?.name?.trim() || 'Narrateur · Scénariste',
      shortDescription: 'Narrateur et scénariste de l’histoire',
      visualTraits: '',
      personality: chat.narrator?.directives || '',
      firstMessage: '',
      exampleDialogues: '',
      avatarUrl: '',
      tags: ['Narrateur'],
      accentColor: 'amber',
      createdAt: 0,
    }),
    [chat.narrator]
  );

  const matchesWholeKeyword = (text: string, rawKeyword: string): boolean => {
    const kw = rawKeyword.trim().toLowerCase();
    if (kw.length < 2) return false;
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^\\p{L}\\p{N}_])${escaped}(?:$|[^\\p{L}\\p{N}_])`, 'iu');
    return regex.test(text);
  };

  // Mise à jour instantanée (0 token) des compteurs de mots-clés, jauges liées et paliers franchis
  const applyKeywordAndGaugeProgression = (
    session: ChatSession,
    text: string
  ): { session: ChatSession; newlyTriggered: TriggeredGaugeEvent[] } => {
    let updatedGauges = session.gauges ? [...session.gauges] : [];
    const updatedCounters = (session.keywordCounters || []).map((counter) => {
      if (!matchesWholeKeyword(text, counter.keyword)) return counter;
      if (counter.linkedGaugeId && counter.deltaPerHit) {
        updatedGauges = updatedGauges.map((g) =>
          g.id === counter.linkedGaugeId
            ? {
                ...g,
                value: Math.max(0, Math.min(100, Math.round(g.value + counter.deltaPerHit!))),
                lastReason: `Mot-clé « ${counter.keyword} » détecté`,
              }
            : g
        );
      }
      return { ...counter, count: counter.count + 1 };
    });

    updatedGauges = updatedGauges.map((g) => {
      let delta = 0;
      const posHit = (g.positiveKeywords || []).find((k) => matchesWholeKeyword(text, k));
      const negHit = (g.negativeKeywords || []).find((k) => matchesWholeKeyword(text, k));
      if (posHit) delta += 1;
      if (negHit) delta -= 1;
      if (delta === 0) return g;
      return {
        ...g,
        value: Math.max(0, Math.min(100, Math.round(g.value + delta))),
        lastReason: posHit
          ? `Mot-clé + : ${posHit}`
          : `Mot-clé - : ${negHit}`,
      };
    });

    const { updatedGauges: thresholdCheckedGauges, newlyTriggered } =
      evaluateGaugeThresholds(updatedGauges);

    return {
      session: {
        ...session,
        gauges: thresholdCheckedGauges,
        keywordCounters: updatedCounters,
      },
      newlyTriggered,
    };
  };

  const resolveRespondingCharacter = (
    refText: string,
    prevMsgs: ChatMessage[]
  ): Character | null => {
    // 1. Si l'utilisateur a cliqué sur un portrait (ou Narrateur) pour forcer l'intervenant
    if (activeSpeakerId === '__narrator__' && chat.narrator?.enabled) {
      return narratorVirtualChar;
    }
    if (activeSpeakerId) {
      const picked = groupChars.find((c) => c.id === activeSpeakerId);
      if (picked) return picked;
    }

    // 2. Si le texte cite explicitement un personnage du salon (@Nom, nom ou prénom)
    const lower = refText.toLowerCase();
    const mentioned = groupChars.find((c) => {
      const firstName = c.name.split(' ')[0].toLowerCase();
      return (
        lower.includes(c.name.toLowerCase()) ||
        (firstName.length >= 3 && lower.includes(firstName))
      );
    });
    if (mentioned) return mentioned;

    if (chat.type === 'solo' && soloChar) return soloChar;
    if (groupChars.length === 0) return null;

    // 3. Sinon alterner avec le dernier personnage assistant
    const lastAssistant = [...prevMsgs]
      .reverse()
      .find((m) => m.role === 'assistant' && m.characterId !== '__narrator__');
    if (lastAssistant) {
      const lastIdx = groupChars.findIndex(
        (c) => c.id === lastAssistant.characterId || c.name === lastAssistant.senderName
      );
      if (lastIdx !== -1) {
        return groupChars[(lastIdx + 1) % groupChars.length];
      }
    }
    return groupChars[0];
  };

  const buildUpdatedRoomSession = (
    session: ChatSession,
    roomCharId: string | null,
    updates: {
      messages?: ChatMessage[];
      memorySummary?: string;
      visibility?: SecretRoomVisibility;
      lastSummarizedCount?: number;
      gauges?: ChatSession['gauges'];
      keywordCounters?: ChatSession['keywordCounters'];
    }
  ): ChatSession => {
    if (!roomCharId) {
      return {
        ...session,
        messages: updates.messages ?? session.messages,
        memorySummary: updates.memorySummary ?? session.memorySummary,
        gauges: updates.gauges ?? session.gauges,
        keywordCounters: updates.keywordCounters ?? session.keywordCounters,
        updatedAt: Date.now(),
      };
    }

    const prevRoom = getSecretRoomData(session, roomCharId);
    const nextRoom: SecretRoom = {
      ...prevRoom,
      messages: updates.messages ?? prevRoom.messages,
      memorySummary: updates.memorySummary ?? prevRoom.memorySummary,
      visibility: updates.visibility ?? prevRoom.visibility,
      lastSummarizedCount:
        updates.lastSummarizedCount !== undefined
          ? updates.lastSummarizedCount
          : prevRoom.lastSummarizedCount,
      updatedAt: Date.now(),
    };

    return {
      ...session,
      secretRooms: {
        ...(session.secretRooms || {}),
        [roomCharId]: nextRoom,
      },
      gauges: updates.gauges ?? session.gauges,
      keywordCounters: updates.keywordCounters ?? session.keywordCounters,
      updatedAt: Date.now(),
    };
  };

  // Résumé automatique ou manuel d'une Secret Room (+ mise à jour des jauges)
  const runCompactSecretRoom = async (targetSession: ChatSession, roomCharId: string) => {
    const room = getSecretRoomData(targetSession, roomCharId);
    if (room.messages.length < 2 || compactingSecretRoomId === roomCharId) return;
    setCompactingSecretRoomId(roomCharId);
    try {
      const { provider, apiKey, model } = getAnalysisApiCredentials();
      const partner = groupChars.find((c) => c.id === roomCharId);
      const res = await fetch('/api/compact-memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          apiKey,
          model,
          currentMemory: room.memorySummary,
          narrativeBase: `${targetSession.narrativeBase}\n[Contexte : Aparté privé (Secret Room) entre ${
            persona?.name || 'Voyageur'
          } et ${partner?.name || 'Personnage'}]`,
          messagesToCompact: room.messages.slice(-14),
          gauges: targetSession.gauges || [],
          maxGaugeStep: 4,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Échec du résumé de l’aparté.');

      const base =
        latestChatRef.current.id === targetSession.id
          ? latestChatRef.current
          : targetSession;
      const latestRoom = getSecretRoomData(base, roomCharId);

      let nextGauges = base.gauges;
      if (Array.isArray(data.gaugeUpdates) && nextGauges && nextGauges.length > 0) {
        const MAX_SECRET_ROOM_GAUGE_STEP = 4;
        const merged = nextGauges.map((g) => {
          const upd = data.gaugeUpdates.find((u: any) => u.id === g.id);
          if (!upd || typeof upd.value !== 'number' || !Number.isFinite(upd.value)) return g;
          const stepClamped = Math.max(
            g.value - MAX_SECRET_ROOM_GAUGE_STEP,
            Math.min(g.value + MAX_SECRET_ROOM_GAUGE_STEP, Math.round(upd.value))
          );
          return {
            ...g,
            value: Math.max(0, Math.min(100, stepClamped)),
            lastReason: upd.reason ? String(upd.reason) : g.lastReason,
          };
        });
        const evaluated = evaluateGaugeThresholds(merged);
        nextGauges = evaluated.updatedGauges;
        if (evaluated.newlyTriggered.length > 0) {
          setThresholdAlert(evaluated.newlyTriggered[0]);
        }
      }

      commitChatUpdate(
        buildUpdatedRoomSession(base, roomCharId, {
          memorySummary: data.summary || latestRoom.memorySummary,
          lastSummarizedCount: latestRoom.messages.length,
          gauges: nextGauges,
        })
      );
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setCompactingSecretRoomId((prev) => (prev === roomCharId ? null : prev));
    }
  };

  // Bascule visuelle entre Salon Principal et Secret Rooms (avec auto-résumé à la sortie si non résumé)
  const handleSwitchRoom = (nextCharId: string | null) => {
    if (nextCharId === activeRoomCharId) return;
    if (activeRoomCharId) {
      const leavingRoom = getSecretRoomData(latestChatRef.current, activeRoomCharId);
      if (
        leavingRoom.messages.length >= 2 &&
        leavingRoom.messages.length > (leavingRoom.lastSummarizedCount || 0)
      ) {
        void runCompactSecretRoom(latestChatRef.current, activeRoomCharId);
      }
    }
    setActiveRoomCharId(nextCharId);
    setActiveSpeakerId(null);
    setEditingMsgId(null);
    setSuggestedChoices([]);
    setTargetImageMsgId(null);
    if (nextCharId) {
      setSelectedSceneCharIds(persona ? [nextCharId, PERSONA_REF_ID] : [nextCharId]);
    } else {
      setSelectedSceneCharIds(groupChars.slice(0, 3).map((c) => c.id));
    }
  };

  const handleSetSecretRoomVisibility = (
    charId: string,
    visibility: SecretRoomVisibility
  ) => {
    commitChatUpdate(
      buildUpdatedRoomSession(latestChatRef.current, charId, { visibility })
    );
  };

  const handleOpenRevealModal = (charId: string) => {
    const room = getSecretRoomData(chat, charId);
    const fallbackText = room.messages
      .slice(-2)
      .map((m) => `${m.senderName}: ${m.content}`)
      .join('\n');
    setRevealModal({
      charId,
      text: room.memorySummary.trim() || fallbackText,
      postPublicMessage: true,
    });
  };

  const handleConfirmReveal = () => {
    if (!revealModal) return;
    const text = revealModal.text.trim();
    if (!text) return;
    const partner = groupChars.find((c) => c.id === revealModal.charId);
    const partnerName = partner?.name || 'Personnage';
    const current = latestChatRef.current;

    const revelationNote = `[Révélation · Aparté avec ${partnerName}] ${text}`;
    const nextMemorySummary = current.memorySummary.trim()
      ? `${current.memorySummary.trim()}\n\n${revelationNote}`
      : revelationNote;

    let nextMessages = current.messages;
    if (revealModal.postPublicMessage) {
      const publicMsg: ChatMessage = {
        id: 'msg-' + Date.now(),
        role: 'assistant',
        characterId: '__narrator__',
        senderName: current.narrator?.name?.trim() || 'Narrateur · Scénariste',
        content: `*Un secret jusque-là gardé dans l’aparté avec ${partnerName} éclate au grand jour :*\n\n${text}`,
        timestamp: Date.now(),
      };
      nextMessages = [...current.messages, publicMsg];
    }

    commitChatUpdate({
      ...current,
      memorySummary: nextMemorySummary,
      messages: nextMessages,
      updatedAt: Date.now(),
    });
    setRevealModal(null);
    handleSwitchRoom(null);
  };

  const requestAssistantTurn = async (
    targetSession: ChatSession,
    respondingChar: Character,
    roomCharId: string | null = isSecretRoom ? activeRoomCharId : null
  ) => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const { systemInstruction, apiMessages } = buildOptimizedContext({
        chat: targetSession,
        respondingChar,
        groupChars,
        persona,
        worlds,
        activeSecretRoomCharId: roomCharId,
      });

      const { apiKey, model } = getActiveApiCredentials();

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: settings.provider,
          apiKey,
          model,
          systemInstruction,
          messages: apiMessages,
          temperature: settings.temperature,
          maxTokens: settings.maxTokens,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur lors de la réponse IA.');

      const knownSpeakerNames = [
        respondingChar.name,
        ...groupChars.map((c) => c.name),
        narratorVirtualChar.name,
        persona?.name || '',
      ].filter(Boolean);
      const replyText =
        stripLeadingSpeakerPrefixes(data.text || '...', knownSpeakerNames) || '...';
      const assistantMsg: ChatMessage = {
        id: 'msg-' + (Date.now() + 1),
        role: 'assistant',
        senderName: respondingChar.name,
        characterId: respondingChar.id,
        content: replyText,
        timestamp: Date.now(),
        swipes: [replyText],
        swipeIndex: 0,
      };

      const prevRoomMsgs = roomCharId
        ? getSecretRoomData(targetSession, roomCharId).messages
        : targetSession.messages;
      const nextRoomMsgs = [...prevRoomMsgs, assistantMsg];

      const { session: sessionWithReply, newlyTriggered } =
        applyKeywordAndGaugeProgression(
          buildUpdatedRoomSession(targetSession, roomCharId, {
            messages: nextRoomMsgs,
          }),
          replyText
        );

      commitChatUpdate(sessionWithReply);

      if (newlyTriggered.length > 0) {
        setThresholdAlert(newlyTriggered[0]);
      }

      if (roomCharId) {
        const roomData = getSecretRoomData(sessionWithReply, roomCharId);
        if (
          roomData.messages.length >= 2 &&
          roomData.messages.length - (roomData.lastSummarizedCount || 0) >= 4
        ) {
          void runCompactSecretRoom(sessionWithReply, roomCharId);
        }
      } else if (
        sessionWithReply.autoMemorySync &&
        sessionWithReply.messages.length >= 6 &&
        sessionWithReply.messages.length % 8 === 0
      ) {
        void runCompactMemory(sessionWithReply);
        void runAnalyzeCharacterStates(sessionWithReply, true);
      } else if (
        respondingChar.id !== '__narrator__' &&
        newlyTriggered.some((ev) => ev.threshold.triggerNarrator)
      ) {
        void requestAssistantTurn(sessionWithReply, narratorVirtualChar, null);
      }
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setLoading(false);
    }
  };

  const sendMessageText = async (rawText: string) => {
    const textToSend = rawText.trim();
    if (!textToSend || loading) return;

    const targetRoomId = isSecretRoom ? activeRoomCharId : null;
    const prevMsgs = targetRoomId
      ? getSecretRoomData(chat, targetRoomId).messages
      : chat.messages;

    const userMsg: ChatMessage = {
      id: 'msg-' + Date.now(),
      role: 'user',
      senderName: persona?.name || 'Voyageur',
      content: textToSend,
      timestamp: Date.now(),
    };

    const { session: updatedChat, newlyTriggered } = applyKeywordAndGaugeProgression(
      buildUpdatedRoomSession(chat, targetRoomId, {
        messages: [...prevMsgs, userMsg],
      }),
      textToSend
    );

    if (newlyTriggered.length > 0) {
      setThresholdAlert(newlyTriggered[0]);
    }

    commitChatUpdate(updatedChat);
    setInputMessage('');
    setSuggestedChoices([]);

    const respondingChar =
      targetRoomId && activeSecretChar
        ? activeSecretChar
        : resolveRespondingCharacter(textToSend, prevMsgs);
    if (!respondingChar) {
      setErrorBanner('Aucun personnage actif trouvé dans ce salon.');
      return;
    }
    await requestAssistantTurn(updatedChat, respondingChar, targetRoomId);
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    await sendMessageText(inputMessage);
  };

  // Génère 3 choix d'actions façon RPG / Visual Novel
  const handleSuggestActions = async () => {
    if (loadingSuggestions || loading) return;
    setLoadingSuggestions(true);
    setErrorBanner(null);
    try {
      const { provider, apiKey, model } = getAnalysisApiCredentials();
      const combinedMemory =
        isSecretRoom && activeSecretRoom?.memorySummary
          ? `${chat.memorySummary}\n[Aparté secret] ${activeSecretRoom.memorySummary}`
          : chat.memorySummary;

      const res = await fetch('/api/suggest-actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          apiKey,
          model,
          personaName: persona?.name || 'Voyageur',
          narrativeBase: chat.narrativeBase,
          memorySummary: combinedMemory,
          recentMessages: displayedMessages.slice(-4),
          gauges: chat.gauges || [],
          characterNames:
            isSecretRoom && activeSecretChar
              ? [activeSecretChar.name]
              : groupChars.map((c) => c.name),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Impossible de générer les suggestions.');
      setSuggestedChoices(Array.isArray(data.choices) ? data.choices : []);
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  // Bouton "Continuer l'histoire via IA" : fait avancer le récit sans saisie joueur
  const handleContinueStory = async () => {
    if (loading) return;
    const targetRoomId = isSecretRoom ? activeRoomCharId : null;
    const lastMsg = displayedMessages[displayedMessages.length - 1];
    const lastText = lastMsg?.content || '';

    let nextSpeaker =
      targetRoomId && activeSecretChar
        ? activeSecretChar
        : resolveRespondingCharacter(lastText, displayedMessages);

    if (
      !targetRoomId &&
      chat.narrator?.enabled &&
      chat.narrator.autoOrchestrate &&
      lastMsg?.characterId !== '__narrator__' &&
      displayedMessages.length >= 2
    ) {
      const secondLast = displayedMessages[displayedMessages.length - 2];
      if (
        chat.type === 'solo' &&
        lastMsg?.role === 'assistant' &&
        secondLast?.role === 'assistant'
      ) {
        nextSpeaker = narratorVirtualChar;
      }
    }

    if (!nextSpeaker) {
      setErrorBanner('Aucun intervenant disponible pour continuer.');
      return;
    }
    await requestAssistantTurn(chat, nextSpeaker, targetRoomId);
  };

  const handleTriggerNarrator = async () => {
    if (loading) return;
    const targetRoomId = isSecretRoom ? activeRoomCharId : null;
    await requestAssistantTurn(chat, narratorVirtualChar, targetRoomId);
  };

  // Faire intervenir directement un personnage (utile en groupe)
  const handleTriggerCharacter = async (char: Character) => {
    if (loading) return;
    setActiveSpeakerId(char.id);
    await requestAssistantTurn(chat, char, isSecretRoom ? activeRoomCharId : null);
  };

  // Régénérer / Ajouter une variation (Swipe)
  const handleRegenerateSwipe = async () => {
    if (displayedMessages.length === 0 || loading) return;
    const targetRoomId = isSecretRoom ? activeRoomCharId : null;
    const lastMsg = displayedMessages[displayedMessages.length - 1];
    if (lastMsg.role !== 'assistant') return;

    const targetChar =
      lastMsg.characterId === '__narrator__'
        ? narratorVirtualChar
        : groupChars.find((c) => c.id === lastMsg.characterId || c.name === lastMsg.senderName) ||
          currentTargetChar;
    if (!targetChar) return;

    setLoading(true);
    setErrorBanner(null);
    try {
      const historyWithoutLast = buildUpdatedRoomSession(chat, targetRoomId, {
        messages: displayedMessages.slice(0, -1),
      });

      const { systemInstruction, apiMessages } = buildOptimizedContext({
        chat: historyWithoutLast,
        respondingChar: targetChar,
        groupChars,
        persona,
        worlds,
        activeSecretRoomCharId: targetRoomId,
      });

      const { apiKey, model } = getActiveApiCredentials();

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: settings.provider,
          apiKey,
          model,
          systemInstruction,
          messages: apiMessages,
          temperature: Math.min(1.3, settings.temperature + 0.1),
          maxTokens: settings.maxTokens,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Échec de régénération.');

      const knownSpeakerNames = [
        targetChar.name,
        ...groupChars.map((c) => c.name),
        narratorVirtualChar.name,
        persona?.name || '',
      ].filter(Boolean);
      const newText =
        stripLeadingSpeakerPrefixes(data.text || '...', knownSpeakerNames) || '...';
      const existingSwipes = lastMsg.swipes || [lastMsg.content];
      const updatedSwipes = [...existingSwipes, newText];

      const updatedMessages = displayedMessages.map((m) =>
        m.id === lastMsg.id
          ? {
              ...m,
              content: newText,
              swipes: updatedSwipes,
              swipeIndex: updatedSwipes.length - 1,
            }
          : m
      );

      commitChatUpdate(
        buildUpdatedRoomSession(chat, targetRoomId, { messages: updatedMessages })
      );
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSwipe = (msgId: string, direction: 'left' | 'right') => {
    const targetRoomId = isSecretRoom ? activeRoomCharId : null;
    const updatedMessages = displayedMessages.map((m) => {
      if (m.id === msgId && m.swipes && m.swipes.length > 1) {
        let idx = m.swipeIndex || 0;
        idx =
          direction === 'left'
            ? idx > 0
              ? idx - 1
              : m.swipes.length - 1
            : idx < m.swipes.length - 1
            ? idx + 1
            : 0;
        return { ...m, swipeIndex: idx, content: m.swipes[idx] };
      }
      return m;
    });
    commitChatUpdate(
      buildUpdatedRoomSession(chat, targetRoomId, { messages: updatedMessages })
    );
  };

  const handleSaveEditMessage = (msgId: string) => {
    const targetRoomId = isSecretRoom ? activeRoomCharId : null;
    const updated = displayedMessages.map((m) => {
      if (m.id !== msgId) return m;
      const swipes = m.swipes ? [...m.swipes] : [m.content];
      swipes[m.swipeIndex || 0] = editingContent;
      return { ...m, content: editingContent, swipes };
    });
    commitChatUpdate(buildUpdatedRoomSession(chat, targetRoomId, { messages: updated }));
    setEditingMsgId(null);
  };

  const handleDeleteMessage = (msgId: string) => {
    const targetRoomId = isSecretRoom ? activeRoomCharId : null;
    commitChatUpdate(
      buildUpdatedRoomSession(chat, targetRoomId, {
        messages: displayedMessages.filter((m) => m.id !== msgId),
      })
    );
  };

  // Compacter la mémoire à moyen terme + réévaluer les jauges via LLM en un seul appel
  const runCompactMemory = async (targetSession: ChatSession) => {
    if (targetSession.messages.length < 3 || compactingMemory) return;
    setCompactingMemory(true);
    setErrorBanner(null);
    try {
      const { provider, apiKey, model } = getAnalysisApiCredentials();
      const windowSize = targetSession.responseRules.contextWindowMessages || 12;
      const msgsToSummarize = targetSession.messages.slice(-Math.max(windowSize, 14));

      const res = await fetch('/api/compact-memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          apiKey,
          model,
          currentMemory: targetSession.memorySummary,
          narrativeBase: targetSession.narrativeBase,
          messagesToCompact: msgsToSummarize,
          gauges: targetSession.gauges || [],
          maxGaugeStep: 6,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Échec du compactage.');

      const base =
        latestChatRef.current.id === targetSession.id
          ? latestChatRef.current
          : targetSession;

      let nextGauges = base.gauges;
      if (Array.isArray(data.gaugeUpdates) && nextGauges && nextGauges.length > 0) {
        const MAX_MAIN_GAUGE_STEP = 6;
        const merged = nextGauges.map((g) => {
          const upd = data.gaugeUpdates.find((u: any) => u.id === g.id);
          if (!upd || typeof upd.value !== 'number' || !Number.isFinite(upd.value)) return g;
          const stepClamped = Math.max(
            g.value - MAX_MAIN_GAUGE_STEP,
            Math.min(g.value + MAX_MAIN_GAUGE_STEP, Math.round(upd.value))
          );
          return {
            ...g,
            value: Math.max(0, Math.min(100, stepClamped)),
            lastReason: upd.reason ? String(upd.reason) : g.lastReason,
          };
        });
        const evaluated = evaluateGaugeThresholds(merged);
        nextGauges = evaluated.updatedGauges;
        if (evaluated.newlyTriggered.length > 0) {
          setThresholdAlert(evaluated.newlyTriggered[0]);
        }
      }

      commitChatUpdate({
        ...base,
        memorySummary: data.summary || base.memorySummary,
        gauges: nextGauges,
        updatedAt: Date.now(),
      });
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setCompactingMemory(false);
    }
  };

  const handleCompactMemory = () => runCompactMemory(chat);

  // Analyse IA du graphe relationnel & des fiches d'état en direct (humeur, lieu, secrets, inventaire)
  const runAnalyzeCharacterStates = async (
    targetSession: ChatSession,
    silent = false
  ) => {
    if (analyzingStates || groupChars.length === 0) return;
    setAnalyzingStates(true);
    if (!silent) setErrorBanner(null);
    try {
      const { provider, apiKey, model } = getAnalysisApiCredentials();
      const secretSummaries: Record<string, string> = {};
      if (targetSession.type === 'group' && targetSession.secretRooms) {
        for (const c of groupChars) {
          const r = targetSession.secretRooms[c.id];
          if (r?.memorySummary?.trim()) {
            secretSummaries[c.id] = r.memorySummary.trim();
          }
        }
      }

      const res = await fetch('/api/analyze-character-states', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          apiKey,
          model,
          personaName: persona?.name || 'Voyageur',
          narrativeBase: targetSession.narrativeBase,
          memorySummary: targetSession.memorySummary,
          recentMessages: targetSession.messages.slice(-10),
          characters: groupChars.slice(0, 3).map((c) => ({
            id: c.id,
            name: c.name,
            shortDescription: c.shortDescription,
          })),
          secretSummaries,
          currentStates: targetSession.characterStates || {},
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Échec de l’analyse relationnelle.');
      }

      const base =
        latestChatRef.current.id === targetSession.id
          ? latestChatRef.current
          : targetSession;

      const nextStates: Record<string, CharacterLiveState> = {
        ...(base.characterStates || {}),
      };
      if (Array.isArray(data.states)) {
        for (const s of data.states as CharacterLiveState[]) {
          if (s?.characterId) {
            nextStates[s.characterId] = s;
          }
        }
      }

      commitChatUpdate({
        ...base,
        characterStates: nextStates,
        relationshipLinks: Array.isArray(data.relations)
          ? data.relations
          : base.relationshipLinks || [],
        updatedAt: Date.now(),
      });
    } catch (err: any) {
      if (!silent) {
        setErrorBanner(err.message);
      }
    } finally {
      setAnalyzingStates(false);
    }
  };

  const getSelectedSceneActors = (
    selectedIds: string[],
    fallbackToGroup = true
  ): {
    id: string;
    name: string;
    avatarUrl: string;
    visualTraits: string;
    isPersona?: boolean;
  }[] => {
    const actors: {
      id: string;
      name: string;
      avatarUrl: string;
      visualTraits: string;
      isPersona?: boolean;
    }[] = [];

    for (const c of groupChars) {
      if (selectedIds.includes(c.id)) {
        actors.push({
          id: c.id,
          name: c.name,
          avatarUrl: c.avatarUrl,
          visualTraits: c.visualTraits || c.shortDescription || '',
        });
      }
    }

    if (persona && selectedIds.includes(PERSONA_REF_ID)) {
      actors.push({
        id: PERSONA_REF_ID,
        name: persona.name,
        avatarUrl: persona.avatarUrl,
        visualTraits: persona.physicalDescription || persona.description || '',
        isPersona: true,
      });
    }

    if (actors.length === 0 && fallbackToGroup) {
      return groupChars.slice(0, 3).map((c) => ({
        id: c.id,
        name: c.name,
        avatarUrl: c.avatarUrl,
        visualTraits: c.visualTraits || c.shortDescription || '',
      }));
    }

    return actors.slice(0, 3);
  };

  const buildCroppedSceneReferences = async (
    actors: { name: string; avatarUrl: string; visualTraits: string }[]
  ) => {
    return Promise.all(
      actors.slice(0, 3).map(async (actor) => ({
        name: actor.name,
        url: actor.avatarUrl
          ? await preparePortraitReferenceForImg2Img(actor.avatarUrl)
          : '',
        visualTraits: actor.visualTraits,
      }))
    );
  };

  // Analyse automatique des derniers messages + résumé en amont pour préparer la scène image + tags
  const handleAnalyzeLastMessages = async () => {
    setAnalyzingScene(true);
    setErrorBanner(null);
    try {
      const { provider, apiKey, model } = getAnalysisApiCredentials();
      const sceneActors = getSelectedSceneActors(selectedSceneCharIds, true);
      const effectiveMem =
        isSecretRoom && activeSecretRoom?.memorySummary
          ? `${chat.memorySummary}\n[Aparté privé] ${activeSecretRoom.memorySummary}`
          : chat.memorySummary;

      const targetIdx = targetImageMsgId
        ? displayedMessages.findIndex((m) => m.id === targetImageMsgId)
        : -1;
      const contextSlice =
        targetIdx >= 0
          ? displayedMessages.slice(Math.max(0, targetIdx - 2), targetIdx + 1)
          : displayedMessages.slice(-3);

      const res = await fetch('/api/analyze-scene', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          apiKey,
          model,
          recentMessages: contextSlice,
          characters: sceneActors.map((a) => ({
            name: a.name,
            visualTraits: a.visualTraits,
            shortDescription: a.isPersona ? `Persona joueur — ${a.visualTraits}` : a.visualTraits,
          })),
          customHint: customImagePrompt,
          memorySummary: effectiveMem,
          narrativeBase: chat.narrativeBase,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Impossible d’analyser la scène.');
      if (data.prompt) setCustomImagePrompt(data.prompt);
      if (Array.isArray(data.tags) && data.tags.length > 0) setAutoTags(data.tags);
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setAnalyzingScene(false);
    }
  };

  const handleToggleSceneChar = (id: string) => {
    sceneCharsManuallyEditedRef.current = true;
    setSelectedSceneCharIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  };

  const handleAddTag = () => {
    const t = newTagInput.trim();
    if (!t || autoTags.includes(t)) return;
    setAutoTags((prev) => [...prev, t]);
    setNewTagInput('');
  };

  const attachGeneratedSceneToChat = (
    imageUrl: string,
    finalPrompt: string,
    tags: string[],
    sceneActors: { name: string }[],
    roomCharId: string | null = isSecretRoom ? activeRoomCharId : null
  ) => {
    const base = latestChatRef.current;
    const roomMsgs = roomCharId
      ? [...getSecretRoomData(base, roomCharId).messages]
      : [...base.messages];
    const targetIndex = targetImageMsgId
      ? roomMsgs.findIndex((m) => m.id === targetImageMsgId)
      : roomMsgs.length - 1;
    const resolvedIndex = targetIndex >= 0 ? targetIndex : roomMsgs.length - 1;

    if (roomMsgs[resolvedIndex]) {
      roomMsgs[resolvedIndex] = {
        ...roomMsgs[resolvedIndex],
        imageUrl,
        imagePrompt: finalPrompt,
        imageTags: tags,
      };
      commitChatUpdate(buildUpdatedRoomSession(base, roomCharId, { messages: roomMsgs }));
    }

    onAddGalleryItem({
      id: 'gal-' + Date.now(),
      url: imageUrl,
      prompt: finalPrompt,
      tags,
      characterNames: sceneActors.map((c) => c.name),
      createdAt: Date.now(),
    });
  };

  const handleGenerateSceneImage = async () => {
    setGeneratingImage(true);
    setErrorBanner(null);
    const targetRoomId = isSecretRoom ? activeRoomCharId : null;
    try {
      const sceneActors = getSelectedSceneActors(selectedSceneCharIds, false);

      const recentCtx = displayedMessages
        .slice(-2)
        .map((m) => `${m.senderName}: ${m.content}`)
        .join(' ');

      const finalPrompt =
        customImagePrompt.trim() ||
        `Medium shot cinematic scene featuring ${sceneActors
          .map((c, idx) => `${c.name} (Picture ${idx + 1})`)
          .join(', ')}: ${recentCtx.slice(0, 240)}`;

      const referenceImages = await buildCroppedSceneReferences(sceneActors);

      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: finalPrompt,
          imageProvider: settings.imageProvider,
          nanogptKey: settings.nanogptKey || undefined,
          nanogptImageModel: settings.nanogptImageModel,
          openrouterKey: settings.openrouterKey || undefined,
          openrouterImageModel: settings.openrouterImageModel,
          geminiKey: settings.geminiKey || undefined,
          geminiImageModel: settings.geminiImageModel,
          referenceImages,
          aspectRatio,
          styleTags: autoTags,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Échec de génération d’image.');

      if (data.imageUrl) {
        attachGeneratedSceneToChat(data.imageUrl, finalPrompt, autoTags, sceneActors, targetRoomId);
        setTargetImageMsgId(null);
        setShowImageModal(false);
      }
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setGeneratingImage(false);
    }
  };

  // Raccourci 1-clic depuis la barre d'input : analyse derniers messages + résumé en amont + génère l'image avec persistance
  const handleQuickCurrentSceneImage = async () => {
    if (generatingImage) return;
    setGeneratingImage(true);
    setErrorBanner(null);
    setQuickSceneStatus('Analyse des derniers messages & du résumé en amont...');
    const targetRoomId = isSecretRoom ? activeRoomCharId : null;
    try {
      const { provider, apiKey, model } = getAnalysisApiCredentials();
      const effectiveActors = getSelectedSceneActors(selectedSceneCharIds, true);
      const effectiveMem =
        isSecretRoom && activeSecretRoom?.memorySummary
          ? `${chat.memorySummary}\n[Aparté privé] ${activeSecretRoom.memorySummary}`
          : chat.memorySummary;

      const analyzeRes = await fetch('/api/analyze-scene', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          apiKey,
          model,
          recentMessages: displayedMessages.slice(-3),
          characters: effectiveActors.map((a) => ({
            name: a.name,
            visualTraits: a.visualTraits,
            shortDescription: a.isPersona ? `Persona joueur — ${a.visualTraits}` : a.visualTraits,
          })),
          memorySummary: effectiveMem,
          narrativeBase: chat.narrativeBase,
        }),
      });
      const analyzeData = await analyzeRes.json();
      if (!analyzeRes.ok) {
        throw new Error(analyzeData.error || 'Impossible d’analyser la scène en cours.');
      }

      const generatedPrompt =
        analyzeData.prompt ||
        `Cinematic scene with ${effectiveActors.map((c) => c.name).join(' and ')}`;
      const generatedTags: string[] =
        Array.isArray(analyzeData.tags) && analyzeData.tags.length > 0
          ? analyzeData.tags
          : autoTags;

      setCustomImagePrompt(generatedPrompt);
      setAutoTags(generatedTags);
      setQuickSceneStatus('Recadrage des visages & génération de l’illustration...');

      const referenceImages = await buildCroppedSceneReferences(effectiveActors);

      const imgRes = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: generatedPrompt,
          imageProvider: settings.imageProvider,
          nanogptKey: settings.nanogptKey || undefined,
          nanogptImageModel: settings.nanogptImageModel,
          openrouterKey: settings.openrouterKey || undefined,
          openrouterImageModel: settings.openrouterImageModel,
          geminiKey: settings.geminiKey || undefined,
          geminiImageModel: settings.geminiImageModel,
          referenceImages,
          aspectRatio: '16:9',
          styleTags: generatedTags,
        }),
      });
      const imgData = await imgRes.json();
      if (!imgRes.ok) throw new Error(imgData.error || 'Échec de génération d’image.');

      if (imgData.imageUrl) {
        setTargetImageMsgId(null);
        attachGeneratedSceneToChat(
          imgData.imageUrl,
          generatedPrompt,
          generatedTags,
          effectiveActors,
          targetRoomId
        );
      }
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setGeneratingImage(false);
      setQuickSceneStatus(null);
    }
  };

  // Raccourci barre d'input : image rapide par prompt libre + personnages/persona identifiés en entrée
  const handleGenerateQuickPromptImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickImagePrompt.trim() || generatingImage) return;
    setGeneratingImage(true);
    setErrorBanner(null);
    setQuickSceneStatus('Recadrage des visages & génération de l’image...');
    const targetRoomId = isSecretRoom ? activeRoomCharId : null;
    try {
      const sceneActors = getSelectedSceneActors(selectedSceneCharIds, false);
      const referenceImages = await buildCroppedSceneReferences(sceneActors);

      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: quickImagePrompt.trim(),
          imageProvider: settings.imageProvider,
          nanogptKey: settings.nanogptKey || undefined,
          nanogptImageModel: settings.nanogptImageModel,
          openrouterKey: settings.openrouterKey || undefined,
          openrouterImageModel: settings.openrouterImageModel,
          geminiKey: settings.geminiKey || undefined,
          geminiImageModel: settings.geminiImageModel,
          referenceImages,
          aspectRatio: '16:9',
          styleTags: autoTags,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Échec de génération d’image.');

      if (data.imageUrl) {
        setTargetImageMsgId(null);
        attachGeneratedSceneToChat(
          data.imageUrl,
          quickImagePrompt.trim(),
          autoTags,
          sceneActors,
          targetRoomId
        );
        setQuickImagePrompt('');
        setShowQuickImageBar(false);
      }
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setGeneratingImage(false);
      setQuickSceneStatus(null);
    }
  };

  // Parseur sémantique Roleplay Visuel : distingue Narration, *Actions*, « Citations » et _Pensées_
  const renderFormattedNarrative = (text: string, theme: ColorPaletteEntry) => {
    const tokenRegex = /(\*[^*]+\*|«[^»]+»|"[^"\n]+"|_[^_\n]+_)/g;
    const parts = text.split(tokenRegex);

    return parts.map((part, i) => {
      if (!part) return null;

      // *Action / Didascalie*
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return (
          <em key={i} className={`${theme.actionTextClass} italic`}>
            {part.slice(1, -1)}
          </em>
        );
      }

      // « Citation » ou "Dialogue"
      if (
        (part.startsWith('«') && part.endsWith('»') && part.length > 2) ||
        (part.startsWith('"') && part.endsWith('"') && part.length > 2)
      ) {
        return (
          <span key={i} className={`${theme.dialogueTextClass} font-medium`}>
            {part}
          </span>
        );
      }

      // _Pensée / Murmure_
      if (part.startsWith('_') && part.endsWith('_') && part.length > 2) {
        return (
          <span key={i} className="text-slate-400 italic">
            {part.slice(1, -1)}
          </span>
        );
      }

      // Narration pure
      return (
        <span key={i} className="text-slate-100/95">
          {part}
        </span>
      );
    });
  };

  return (
    <div className="w-full h-[calc(100vh-61px)] flex overflow-hidden story-bg">
      {/* Zone Principale du Chat */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Barre supérieure du salon : Portraits cliquables (Max 3) + Actions scène */}
        <div className="story-surface-alt border-b px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2 text-slate-400 hover:text-white rounded-xl bg-black/35 border story-border cursor-pointer"
              title="Retour aux salons"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 overflow-x-auto">
              {isSecretRoom && activeSecretChar && activeSecretRoom ? (
                <>
                  <div className="flex items-center gap-2.5 pr-3 py-1 pl-1 rounded-xl border story-accent-soft">
                    {activeSecretChar.avatarUrl ? (
                      <img
                        src={activeSecretChar.avatarUrl}
                        alt={activeSecretChar.name}
                        referrerPolicy="no-referrer"
                        onClick={() =>
                          openLightbox({
                            url: activeSecretChar.avatarUrl,
                            title: activeSecretChar.name,
                            subtitle: activeSecretChar.shortDescription || 'Aparté privé',
                          })
                        }
                        className="w-8 h-8 rounded-lg object-cover object-top cursor-zoom-in hover:brightness-115"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-black/40 border story-border flex items-center justify-center">
                        <User className="w-4 h-4 text-slate-300" />
                      </div>
                    )}
                    <div>
                      <div className="text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap">
                        <Lock className="w-3 h-3 story-accent-text" />
                        Aparté · {activeSecretChar.name}
                      </div>
                      <div className="text-[10px] text-slate-300">
                        Salon privé 1-on-1 (isolé des autres persos)
                      </div>
                    </div>
                  </div>

                  {/* Confidentialité de l'aparté */}
                  <div className="flex items-center p-0.5 bg-black/35 border story-border rounded-xl text-[11px] shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleSetSecretRoomVisibility(activeSecretChar.id, 'private')
                      }
                      title="Seuls vous et ce personnage connaissent cet aparté"
                      className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                        activeSecretRoom.visibility === 'private'
                          ? 'story-accent-soft font-semibold text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Lock className="w-3 h-3" /> Privé
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleSetSecretRoomVisibility(activeSecretChar.id, 'narrator')
                      }
                      title="Le Narrateur reçoit le résumé pour nourrir la tension dramatique (les autres personnages restent aveugles)"
                      className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                        activeSecretRoom.visibility === 'narrator'
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Eye className="w-3 h-3" /> Narrateur informé
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={
                      activeSecretRoom.messages.length === 0 &&
                      !activeSecretRoom.memorySummary.trim()
                    }
                    onClick={() => handleOpenRevealModal(activeSecretChar.id)}
                    title="Révéler l'issue de cet aparté dans la scène publique du Salon Principal"
                    className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Megaphone className="w-3.5 h-3.5" /> Révéler au salon
                  </button>
                </>
              ) : (
                <>
                  {chat.type === 'group' && (
                    <button
                      type="button"
                      onClick={() => setActiveSpeakerId(null)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                        activeSpeakerId === null
                          ? 'story-accent-soft'
                          : 'bg-black/30 story-border text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Auto (mentions)
                    </button>
                  )}

                  {groupChars.map((c) => {
                    const isSelected =
                      chat.type === 'solo' || activeSpeakerId === c.id;
                    return (
                      <div
                        key={c.id}
                        className={`flex items-center gap-2 pr-2 rounded-xl border transition-colors ${
                          isSelected
                            ? 'story-accent-soft'
                            : 'bg-black/30 story-border hover:brightness-125'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            chat.type === 'group' &&
                            setActiveSpeakerId(activeSpeakerId === c.id ? null : c.id)
                          }
                          className="flex items-center gap-2 p-1 cursor-pointer"
                          title={
                            chat.type === 'group'
                              ? `Cliquer pour faire parler ${c.name} au prochain tour`
                              : c.name
                          }
                        >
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
                                  subtitle: c.shortDescription || 'Personnage',
                                });
                              }}
                              title={`Agrandir le portrait de ${c.name}`}
                              className="w-8 h-8 rounded-lg object-cover object-top cursor-zoom-in hover:brightness-115 transition-all"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-lg bg-black/40 border story-border flex items-center justify-center">
                              <User className="w-4 h-4 text-slate-300" />
                            </div>
                          )}
                          <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                            {c.name}
                          </span>
                        </button>
                        {chat.type === 'group' && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => handleTriggerCharacter(c)}
                            title={`Faire intervenir ${c.name} maintenant`}
                            className="px-2 py-1 bg-black/40 hover:bg-white/15 text-[10px] font-medium text-slate-200 hover:text-white rounded-md transition-colors cursor-pointer"
                          >
                            Parler
                          </button>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Bascule Scène large / Compact */}
            <div className="hidden sm:flex items-center p-0.5 bg-black/35 border story-border rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setDisplayMode('scene')}
                className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                  displayMode === 'scene'
                    ? 'story-surface text-white font-medium'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Scène large</span>
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('compact')}
                className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                  displayMode === 'compact'
                    ? 'story-surface text-white font-medium'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Compact</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setTargetImageMsgId(null);
                setShowImageModal(true);
              }}
              className="px-3.5 py-2 story-accent-soft border hover:brightness-110 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ImageIcon className="w-4 h-4" /> Illustrer la scène
            </button>
            <button
              type="button"
              onClick={() => setShowContextPanel((prev) => !prev)}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                showContextPanel
                  ? 'story-accent-soft'
                  : 'bg-black/30 story-border text-slate-400 hover:text-white'
              }`}
              title="Panneau Mémoire & Budget Tokens"
            >
              <PanelRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Barre visuelle de bascule : Salon Principal <-> Apartés privés (Secret Rooms) */}
        {chat.type === 'group' && groupChars.length > 0 && (
          <div className="px-4 lg:px-6 py-2 border-b story-border bg-black/30 flex items-center justify-between gap-3 overflow-x-auto shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 whitespace-nowrap mr-1">
                Espaces du salon :
              </span>

              {/* Onglet Salon Principal */}
              <button
                type="button"
                onClick={() => handleSwitchRoom(null)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition-all whitespace-nowrap cursor-pointer ${
                  !isSecretRoom
                    ? 'story-accent-soft font-semibold text-white shadow-sm'
                    : 'bg-black/35 story-border text-slate-400 hover:text-slate-200 hover:brightness-125'
                }`}
              >
                <Globe className="w-3.5 h-3.5 story-accent-text shrink-0" />
                <span>Salon Principal</span>
                <span className="px-1.5 py-0.5 rounded-md bg-black/45 font-mono-tabular text-[10px] text-slate-300">
                  {chat.messages.length}
                </span>
              </button>

              {/* Onglets Secret Rooms (1 par personnage, max 3) */}
              {groupChars.map((c) => {
                const room = getSecretRoomData(chat, c.id);
                const isActive = activeRoomCharId === c.id;
                const isCompactingThis = compactingSecretRoomId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSwitchRoom(c.id)}
                    title={`Ouvrir l’aparté privé (Secret Room) avec ${c.name}`}
                    className={`flex items-center gap-2 px-2.5 py-1 rounded-xl border text-xs transition-all whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'story-accent-soft font-semibold text-white shadow-sm'
                        : 'bg-black/35 story-border text-slate-300 hover:text-white hover:brightness-125'
                    }`}
                  >
                    {c.avatarUrl ? (
                      <img
                        src={c.avatarUrl}
                        alt={c.name}
                        referrerPolicy="no-referrer"
                        className="w-5 h-5 rounded-md object-cover object-top shrink-0"
                      />
                    ) : (
                      <div className="w-5 h-5 rounded-md bg-slate-800 flex items-center justify-center shrink-0">
                        <User className="w-3 h-3 text-slate-400" />
                      </div>
                    )}
                    <span>Aparté · {c.name.split(' ')[0]}</span>
                    {room.visibility === 'narrator' ? (
                      <span
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-200 text-[10px]"
                        title="Narrateur informé"
                      >
                        <Eye className="w-2.5 h-2.5" />
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/45 border story-border text-slate-400 text-[10px]"
                        title="Strictement privé"
                      >
                        <Lock className="w-2.5 h-2.5" />
                      </span>
                    )}
                    {room.messages.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-black/45 font-mono-tabular text-[10px] text-slate-200">
                        {room.messages.length}
                      </span>
                    )}
                    {isCompactingThis && (
                      <RefreshCw className="w-3 h-3 animate-spin story-accent-text" />
                    )}
                  </button>
                );
              })}
            </div>

            {compactingSecretRoomId && (
              <span className="text-[11px] story-accent-text flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <RefreshCw className="w-3 h-3 animate-spin" />
                Résumé auto de l’aparté...
              </span>
            )}
          </div>
        )}

        {errorBanner && (
          <div className="mx-6 mt-3 p-3 rounded-xl bg-rose-950/50 border border-rose-800 text-rose-200 text-xs flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {errorBanner}
            </span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-rose-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Légende typographique discrète en haut de scène */}
        <div className="px-6 py-2 border-b story-border story-surface-alt/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 shrink-0">
          <div className="flex items-center gap-3">
            <span>Narration</span>
            <span className="text-slate-600">·</span>
            <span className="italic text-amber-100/80">*Action & geste*</span>
            <span className="text-slate-600">·</span>
            <span className="story-accent-text font-medium">« Paroles colorées par personnage »</span>
          </div>
          {chat.type === 'group' && (
            <div className="flex items-center gap-3">
              {(isSecretRoom && activeSecretChar ? [activeSecretChar] : groupChars).map((c) => {
                const t = resolveCharacterTheme(c.accentColor, c.name, false);
                return (
                  <span key={c.id} className={`font-medium ${t.nameTextClass}`}>
                    {c.name}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Fil narratif — Mode Scène Visuelle large vs Mode Compact */}
        <div className="flex-1 overflow-y-auto px-4 lg:px-10 py-6 space-y-6">
          {/* En-tête contextuelle lorsque l'utilisateur est dans une Secret Room */}
          {isSecretRoom && activeSecretChar && activeSecretRoom && (
            <div className="rounded-2xl border story-border story-surface-alt p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {activeSecretChar.avatarUrl ? (
                  <img
                    src={activeSecretChar.avatarUrl}
                    alt={activeSecretChar.name}
                    referrerPolicy="no-referrer"
                    onClick={() =>
                      openLightbox({
                        url: activeSecretChar.avatarUrl,
                        title: activeSecretChar.name,
                        subtitle: activeSecretChar.shortDescription || 'Aparté privé',
                      })
                    }
                    className="w-12 h-12 rounded-xl object-cover object-top border story-border shrink-0 cursor-zoom-in"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl story-accent-soft border flex items-center justify-center shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm sm:text-base font-bold text-white">
                      Aparté privé avec {activeSecretChar.name}
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                        activeSecretRoom.visibility === 'narrator'
                          ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                          : 'bg-black/40 story-border text-slate-300'
                      }`}
                    >
                      {activeSecretRoom.visibility === 'narrator'
                        ? '🎬 Narrateur informé'
                        : '🔒 Strictement privé'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {activeSecretRoom.visibility === 'narrator'
                      ? `Les autres personnages du salon l’ignorent totalement. Seul le Narrateur reçoit le résumé automatique pour nourrir l’intrigue.`
                      : `Conversation 100 % isolée : ni les autres personnages ni le Narrateur ne savent ce qui se dit ici.`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={
                    activeSecretRoom.messages.length < 2 ||
                    compactingSecretRoomId === activeSecretChar.id
                  }
                  onClick={() => void runCompactSecretRoom(chat, activeSecretChar.id)}
                  className="px-3 py-1.5 rounded-xl bg-black/35 border story-border hover:brightness-125 text-xs text-slate-200 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Minimize2 className="w-3.5 h-3.5 story-accent-text" />
                  {compactingSecretRoomId === activeSecretChar.id
                    ? 'Résumé en cours...'
                    : 'Résumer via IA'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchRoom(null)}
                  className="px-3 py-1.5 rounded-xl bg-black/35 border story-border hover:brightness-125 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" /> Retour au Salon
                </button>
              </div>
            </div>
          )}

          {isSecretRoom && activeSecretChar && displayedMessages.length === 0 && (
            <div className="rounded-2xl border border-dashed story-border bg-black/25 p-8 text-center space-y-4">
              <p className="text-sm text-slate-300 max-w-xl mx-auto leading-relaxed">
                Cet aparté privé vous permet de comploter, séduire ou interroger{' '}
                <strong className="text-white">{activeSecretChar.name}</strong> à l’abri des regards
                tout en conservant l’univers, les jauges et la mémoire de la scène principale.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    void requestAssistantTurn(chat, activeSecretChar, activeSecretChar.id)
                  }
                  className="px-4 py-2 story-accent-btn rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  Lancer l’aparté avec {activeSecretChar.name}
                </button>
              </div>
            </div>
          )}

          {displayedMessages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const isNarrator = msg.characterId === '__narrator__';
            const char = groupChars.find(
              (c) => c.id === msg.characterId || c.name === msg.senderName
            );
            const avatarUrl = isUser
              ? persona?.avatarUrl || ''
              : char?.avatarUrl || '';
            const theme = resolveCharacterTheme(
              isUser ? persona?.accentColor : isNarrator ? 'amber' : char?.accentColor,
              msg.senderName,
              isUser
            );
            const isLast = idx === displayedMessages.length - 1;

            if (displayMode === 'compact') {
              return (
                <div
                  key={msg.id}
                  className={`flex gap-4 max-w-4xl ${
                    isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'
                  }`}
                >
                  {isNarrator ? (
                    <div className="w-10 h-10 rounded-xl story-accent-soft border flex items-center justify-center shrink-0 mt-1">
                      <Clapperboard className="w-4 h-4" />
                    </div>
                  ) : !avatarUrl ? (
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-1 ${theme.surfaceTintClass} ${theme.borderTintClass}`}
                    >
                      <User className="w-4 h-4 text-slate-300" />
                    </div>
                  ) : (
                    <img
                      src={avatarUrl}
                      alt={msg.senderName}
                      referrerPolicy="no-referrer"
                      onClick={() =>
                        openLightbox({
                          url: avatarUrl,
                          title: msg.senderName,
                          subtitle: isUser ? 'Persona joueur' : 'Personnage',
                        })
                      }
                      title="Cliquer pour agrandir"
                      className="w-10 h-10 rounded-xl object-cover object-top border border-slate-800 shrink-0 mt-1 cursor-zoom-in hover:brightness-115 transition-all"
                    />
                  )}
                  <div
                    className={`space-y-1.5 min-w-0 ${
                      isUser ? 'items-end' : 'items-start'
                    } flex flex-col`}
                  >
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className={`font-semibold ${theme.nameTextClass}`}>
                        {msg.senderName}
                      </span>
                      <span>·</span>
                      <span className="font-mono-tabular text-[11px]">
                        {new Date(msg.timestamp).toLocaleTimeString('fr-FR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div
                      className={`p-4 rounded-2xl text-[15px] leading-relaxed border ${
                        isUser
                          ? `${theme.surfaceTintClass} ${theme.borderTintClass}`
                          : 'story-surface'
                      }`}
                    >
                      {editingMsgId === msg.id ? (
                        <div className="space-y-2 min-w-[280px] sm:min-w-[440px]">
                          <ExpandableTextarea
                            modalTitle={`Modifier le message de ${msg.senderName}`}
                            rows={4}
                            value={editingContent}
                            onChange={(e) => setEditingContent(e.target.value)}
                            className="w-full bg-black/40 border story-border rounded-xl p-2.5 text-sm text-white focus:outline-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingMsgId(null)}
                              className="px-3 py-1 bg-black/40 border story-border text-slate-300 rounded-lg text-xs cursor-pointer"
                            >
                              Annuler
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEditMessage(msg.id)}
                              className="px-3 py-1 story-accent-btn rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              Enregistrer
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="whitespace-pre-wrap font-narrative">
                          {renderFormattedNarrative(
                            msg.role === 'assistant'
                              ? stripLeadingSpeakerPrefixes(msg.content, [
                                  msg.senderName,
                                  ...groupChars.map((c) => c.name),
                                ])
                              : msg.content,
                            theme
                          )}
                        </div>
                      )}

                      {msg.imageUrl && (
                        <div
                          onClick={() =>
                            openLightbox({
                              url: msg.imageUrl!,
                              prompt: msg.imagePrompt,
                              tags: msg.imageTags,
                              title: `Scène illustrée — ${msg.senderName}`,
                            })
                          }
                          className="mt-4 rounded-xl overflow-hidden border border-slate-800 bg-slate-950 cursor-zoom-in"
                        >
                          <img
                            src={msg.imageUrl}
                            alt="Illustration de scène"
                            referrerPolicy="no-referrer"
                            className="w-full max-h-[420px] object-cover object-top"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      {!isUser && msg.swipes && msg.swipes.length > 1 && (
                        <div className="flex items-center gap-1 mr-2 bg-slate-900 border border-slate-800 rounded-lg px-1.5 py-0.5">
                          <button
                            type="button"
                            onClick={() => handleSwipe(msg.id, 'left')}
                            className="hover:text-white cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono-tabular text-slate-300 px-1">
                            {(msg.swipeIndex || 0) + 1}/{msg.swipes.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSwipe(msg.id, 'right')}
                            className="hover:text-white cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMsgId(msg.id);
                          setEditingContent(msg.content);
                        }}
                        className="hover:text-slate-300 flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" /> Éditer
                      </button>
                      {!isUser && isLast && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={handleRegenerateSwipe}
                          className="hover:text-white flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" /> Variante
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteMessage(msg.id)}
                        className="hover:text-rose-400 flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Supprimer
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            // MODE SCÈNE LARGE (Mise en scène Roleplay Visuel / SerenePub / Roman interactif)
            return (
              <article
                key={msg.id}
                className={`w-full rounded-2xl border overflow-hidden transition-colors ${
                  isUser
                    ? `${theme.surfaceTintClass} ${theme.borderTintClass}`
                    : 'story-surface'
                }`}
              >
                {/* En-tête de séquence éditoriale */}
                <div className="px-5 py-3.5 border-b story-border flex flex-wrap items-center justify-between gap-3 bg-black/25">
                  <div className="flex items-center gap-3.5">
                    {isNarrator ? (
                      <div className="w-11 h-11 rounded-xl story-accent-soft border flex items-center justify-center shrink-0">
                        <Clapperboard className="w-5 h-5" />
                      </div>
                    ) : !avatarUrl ? (
                      <div
                        className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${theme.surfaceTintClass} ${theme.borderTintClass}`}
                      >
                        <User className="w-5 h-5 text-slate-300" />
                      </div>
                    ) : (
                      <img
                        src={avatarUrl}
                        alt={msg.senderName}
                        referrerPolicy="no-referrer"
                        onClick={() =>
                          openLightbox({
                            url: avatarUrl,
                            title: msg.senderName,
                            subtitle: isUser ? 'Persona joueur' : 'Personnage',
                          })
                        }
                        title="Cliquer pour agrandir"
                        className="w-11 h-11 rounded-xl object-cover object-top border border-slate-700/80 shrink-0 cursor-zoom-in hover:brightness-115 transition-all"
                      />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`font-bold text-sm ${theme.nameTextClass}`}>
                          {msg.senderName}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-xs text-slate-400">
                          {isUser
                            ? 'Votre Persona'
                            : isNarrator
                            ? 'Narrateur · Scénariste'
                            : 'Personnage'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono-tabular">
                        {new Date(msg.timestamp).toLocaleTimeString('fr-FR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Contrôles de la séquence */}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    {!isUser && msg.swipes && msg.swipes.length > 1 && (
                      <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 mr-1">
                        <button
                          type="button"
                          onClick={() => handleSwipe(msg.id, 'left')}
                          className="hover:text-white cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono-tabular text-slate-200 px-1">
                          {(msg.swipeIndex || 0) + 1}/{msg.swipes.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSwipe(msg.id, 'right')}
                          className="hover:text-white cursor-pointer"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const msgIdx = displayedMessages.findIndex((m) => m.id === msg.id);
                        if (!sceneCharsManuallyEditedRef.current && msgIdx >= 0) {
                          setSelectedSceneCharIds(
                            detectActiveSceneActorIds(displayedMessages.slice(0, msgIdx + 1))
                          );
                        }
                        setTargetImageMsgId(msg.id);
                        setShowImageModal(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-black/35 border story-border hover:brightness-125 text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
                      title="Illustrer précisément ce passage"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Illustrer</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingMsgId(msg.id);
                        setEditingContent(msg.content);
                      }}
                      className="p-1.5 rounded-lg hover:bg-white/10 hover:text-white cursor-pointer"
                      title="Éditer le texte"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>

                    {!isUser && isLast && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={handleRegenerateSwipe}
                        className="p-1.5 rounded-lg hover:bg-white/10 hover:text-white cursor-pointer"
                        title="Générer une autre variante"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteMessage(msg.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-950/60 hover:text-rose-300 cursor-pointer"
                      title="Supprimer cette réplique"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Image panoramique large de la scène (si générée) */}
                {msg.imageUrl && (
                  <div className="relative bg-black border-b border-slate-800/80 group">
                    <img
                      src={msg.imageUrl}
                      alt={`Scène illustrée — ${msg.senderName}`}
                      referrerPolicy="no-referrer"
                      onClick={() =>
                        openLightbox({
                          url: msg.imageUrl!,
                          prompt: msg.imagePrompt,
                          tags: msg.imageTags,
                          title: `Scène illustrée — ${msg.senderName}`,
                        })
                      }
                      className="w-full max-h-[540px] object-cover object-top cursor-zoom-in"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        openLightbox({
                          url: msg.imageUrl!,
                          prompt: msg.imagePrompt,
                          tags: msg.imageTags,
                          title: `Scène illustrée — ${msg.senderName}`,
                        })
                      }
                      className="absolute top-3 right-3 p-2 rounded-xl bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity border border-white/15 cursor-pointer"
                      title="Afficher en plein écran"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                    {(msg.imagePrompt || (msg.imageTags && msg.imageTags.length > 0)) && (
                      <div className="px-5 py-2.5 bg-black/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        {msg.imageTags && msg.imageTags.length > 0 && (
                          <span className="story-accent-text font-medium">
                            {msg.imageTags.join(' · ')}
                          </span>
                        )}
                        {msg.imagePrompt && (
                          <span className="italic truncate max-w-xl">{msg.imagePrompt}</span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Corps narratif large avec typographie littéraire & colorisation sémantique */}
                <div className="px-6 py-5 sm:px-8 sm:py-6">
                  {editingMsgId === msg.id ? (
                    <div className="space-y-3">
                      <ExpandableTextarea
                        modalTitle={`Modifier le message de ${msg.senderName}`}
                        rows={6}
                        value={editingContent}
                        onChange={(e) => setEditingContent(e.target.value)}
                        className="w-full bg-black/40 border story-border rounded-xl p-3 text-sm text-white focus:outline-none font-narrative leading-relaxed"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingMsgId(null)}
                          className="px-4 py-1.5 bg-black/40 border story-border text-slate-300 rounded-lg text-xs cursor-pointer"
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEditMessage(msg.id)}
                          className="px-4 py-1.5 story-accent-btn rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          Enregistrer
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap font-narrative text-[16px] leading-[1.8] tracking-[0.005em]">
                      {renderFormattedNarrative(
                        msg.role === 'assistant'
                          ? stripLeadingSpeakerPrefixes(msg.content, [
                              msg.senderName,
                              ...groupChars.map((c) => c.name),
                            ])
                          : msg.content,
                        theme
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {loading && (
            <div className="flex items-center gap-3 text-xs text-slate-400 max-w-4xl">
              <div className="w-8 h-8 rounded-lg story-surface border flex items-center justify-center">
                <RefreshCw className="w-3.5 h-3.5 animate-spin story-accent-text" />
              </div>
              <span>{currentTargetChar?.name || 'Le personnage'} rédige sa réponse...</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Zone de saisie + Raccourcis Roleplay & Image rapide */}
        <div className="story-surface-alt border-t p-4 shrink-0 space-y-2.5">
          {quickSceneStatus && (
            <div className="px-3 py-2 rounded-xl story-accent-soft border text-xs flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{quickSceneStatus}</span>
            </div>
          )}

          {/* Popover Image rapide par prompt + identification des personnages en entrée */}
          {showQuickImageBar && (
            <form
              onSubmit={handleGenerateQuickPromptImage}
              className="p-3 rounded-xl story-surface border space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 story-accent-text" />
                  Image rapide par prompt (portraits injectés pour persistance)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickImageBar(false);
                      setTargetImageMsgId(null);
                      setShowImageModal(true);
                    }}
                    className="text-[11px] story-accent-text hover:underline cursor-pointer"
                  >
                    Options avancées & tags
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQuickImageBar(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400 mr-1">
                  Visages ({selectedSceneCharIds.length}/3) :
                </span>
                {groupChars.map((c) => {
                  const selected = selectedSceneCharIds.includes(c.id);
                  const disabled = !selected && selectedSceneCharIds.length >= 3;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleToggleSceneChar(c.id)}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        selected
                          ? 'story-accent-soft font-semibold'
                          : 'bg-black/35 story-border text-slate-400'
                      }`}
                    >
                      {c.avatarUrl ? (
                        <img
                          src={c.avatarUrl}
                          alt={c.name}
                          referrerPolicy="no-referrer"
                          className="w-4 h-4 rounded object-cover object-top"
                        />
                      ) : (
                        <User className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>{c.name}</span>
                    </button>
                  );
                })}
                {persona && (
                  <button
                    type="button"
                    disabled={
                      !selectedSceneCharIds.includes(PERSONA_REF_ID) &&
                      selectedSceneCharIds.length >= 3
                    }
                    onClick={() => handleToggleSceneChar(PERSONA_REF_ID)}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      selectedSceneCharIds.includes(PERSONA_REF_ID)
                        ? 'story-accent-soft font-semibold'
                        : 'bg-black/35 story-border text-slate-400'
                    }`}
                  >
                    {persona.avatarUrl ? (
                      <img
                        src={persona.avatarUrl}
                        alt={persona.name}
                        referrerPolicy="no-referrer"
                        className="w-4 h-4 rounded object-cover object-top"
                      />
                    ) : (
                      <User className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <span>{persona.name}</span>
                    <span className="text-[9px] uppercase tracking-wider opacity-75">Persona</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={quickImagePrompt}
                  onChange={(e) => setQuickImagePrompt(e.target.value)}
                  placeholder="Décrivez l'image à générer (ex: face à face sous la pluie devant la porte du château)..."
                  className="flex-1 bg-black/45 border story-border rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={generatingImage || !quickImagePrompt.trim()}
                  className="px-4 py-2 story-accent-btn rounded-lg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {generatingImage ? 'Génération...' : 'Générer'}
                </button>
              </div>
            </form>
          )}

          {/* Alerte visuelle lors du franchissement d'un palier de jauge */}
          {thresholdAlert && (
            <div className="p-3 rounded-xl story-accent-soft border flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Zap className="w-4 h-4 shrink-0 text-amber-300" />
                <div className="min-w-0">
                  <span className="font-bold text-white">
                    Seuil atteint — {thresholdAlert.gaugeLabel} (
                    {thresholdAlert.threshold.direction === 'above' ? '≥' : '≤'}{' '}
                    {thresholdAlert.threshold.atValue}%) :{' '}
                  </span>
                  <span className="text-slate-200">{thresholdAlert.threshold.directive}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setThresholdAlert(null);
                    void handleTriggerNarrator();
                  }}
                  className="px-2.5 py-1 story-accent-btn rounded-lg text-[11px] font-semibold cursor-pointer"
                >
                  Mettre en scène
                </button>
                <button
                  type="button"
                  onClick={() => setThresholdAlert(null)}
                  className="text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* 3 choix d'actions suggérés façon RPG / Visual Novel */}
          {suggestedChoices.length > 0 && (
            <div className="p-3 rounded-xl story-surface border space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 story-accent-text" />
                  3 pistes d’action suggérées
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={loadingSuggestions}
                    onClick={handleSuggestActions}
                    className="text-[11px] story-accent-text hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${loadingSuggestions ? 'animate-spin' : ''}`}
                    />
                    Autre tirage
                  </button>
                  <button
                    type="button"
                    onClick={() => setSuggestedChoices([])}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {suggestedChoices.map((choice, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-lg bg-black/45 border story-border flex flex-col justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setInputMessage(choice.text);
                        setSuggestedChoices([]);
                      }}
                      className="text-left space-y-1 cursor-pointer hover:opacity-90"
                    >
                      <div className="text-[10px] font-bold uppercase tracking-wide story-accent-text">
                        {choice.tone}
                      </div>
                      <p className="text-[11px] text-slate-200 leading-snug">
                        {choice.text}
                      </p>
                    </button>
                    <div className="flex items-center justify-end gap-1.5 pt-1 border-t story-border">
                      <button
                        type="button"
                        onClick={() => {
                          setInputMessage(choice.text);
                          setSuggestedChoices([]);
                        }}
                        className="px-2 py-0.5 rounded bg-black/40 border story-border text-[10px] text-slate-300 hover:text-white cursor-pointer"
                      >
                        Modifier
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void sendMessageText(choice.text)}
                        className="px-2.5 py-0.5 story-accent-btn rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-2.5 h-2.5" /> Jouer
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Barre de raccourcis rapides juste au-dessus du champ message */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setInputMessage((prev) => prev + '*action* ')}
                className="px-2.5 py-1 bg-black/35 hover:brightness-125 border story-border text-slate-300 rounded-lg font-mono cursor-pointer"
              >
                *Action*
              </button>
              <button
                type="button"
                onClick={() => setInputMessage((prev) => prev + '« dialogue » ')}
                className="px-2.5 py-1 bg-black/35 hover:brightness-125 border story-border text-slate-300 rounded-lg font-mono cursor-pointer"
              >
                « Dialogue »
              </button>
              <button
                type="button"
                disabled={loading || loadingSuggestions}
                onClick={handleSuggestActions}
                title="Proposer 3 choix d'action façon RPG / Visual Novel"
                className="px-2.5 py-1 bg-black/35 hover:brightness-125 border story-border text-slate-200 rounded-lg font-medium flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 story-accent-text" />
                {loadingSuggestions ? 'Idées...' : 'Idées de réponse'}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleContinueStory}
                title="Faire avancer l'histoire sans écrire de message"
                className="px-2.5 py-1 story-accent-soft border hover:brightness-115 rounded-lg font-medium flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" /> Continuer (IA)
              </button>
              {chat.narrator?.enabled && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleTriggerNarrator}
                  title="Faire intervenir le Narrateur / Scénariste"
                  className="px-2.5 py-1 bg-black/35 hover:brightness-125 border story-border text-amber-200 rounded-lg font-medium flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Clapperboard className="w-3.5 h-3.5" /> Narrateur
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={generatingImage}
                onClick={handleQuickCurrentSceneImage}
                title="Analyse les derniers messages + le résumé en amont et illustre la scène en cours"
                className="px-2.5 py-1 story-surface border hover:brightness-125 text-slate-200 rounded-lg font-medium flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 story-accent-text" /> Scène en cours
              </button>
              <button
                type="button"
                onClick={() => setShowQuickImageBar((prev) => !prev)}
                title="Saisir un prompt image rapide avec sélection de personnages"
                className={`px-2.5 py-1 border rounded-lg font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  showQuickImageBar
                    ? 'story-accent-soft'
                    : 'story-surface text-slate-200 hover:brightness-125'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5 story-accent-text" /> Image rapide
              </button>
            </div>
          </div>

          <form onSubmit={handleSendMessage} className="space-y-1.5">
            <div className="flex items-end gap-3">
              <textarea
                ref={composerRef}
                rows={1}
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    lastEnterTimeRef.current = 0;
                    void sendMessageText(inputMessage);
                    return;
                  }
                  if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
                    const now = Date.now();
                    if (now - lastEnterTimeRef.current <= 480 && inputMessage.trim().length > 0) {
                      e.preventDefault();
                      lastEnterTimeRef.current = 0;
                      const cleaned = inputMessage.replace(/\n$/, '');
                      void sendMessageText(cleaned);
                      return;
                    }
                    lastEnterTimeRef.current = now;
                  }
                }}
                disabled={loading}
                placeholder={
                  isSecretRoom && activeSecretChar
                    ? `Écrivez en aparté secret à ${activeSecretChar.name}... (*action* « dialogue »)`
                    : `Écrivez en tant que ${persona?.name || 'Voyageur'}... (*action* « dialogue »)`
                }
                className="flex-1 bg-black/40 border story-border rounded-xl px-4 py-3 text-sm text-white leading-relaxed focus:outline-none resize-none overflow-y-auto min-h-[48px] max-h-[240px] whitespace-pre-wrap break-words"
              />
              <button
                type="submit"
                disabled={loading || !inputMessage.trim()}
                className="px-5 py-3 h-[48px] story-accent-btn rounded-xl font-semibold flex items-center gap-2 disabled:opacity-50 shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Envoyer</span>
              </button>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span>Entrée : à la ligne · Double Entrée (rapide) ou Envoyer : poster</span>
              {inputMessage.length > 0 && (
                <span className="font-mono-tabular">{inputMessage.length} car.</span>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* Panneau latéral droit : Onglets Mémoire / Scénariste / Relations */}
      {showContextPanel && contextPreview && (
        <aside className="w-80 lg:w-96 xl:w-[420px] border-l story-surface-alt flex flex-col shrink-0 overflow-y-auto p-5 space-y-5">
          {/* Bascule claire entre Mémoire/Thème, Scénariste/Jauges et Relations/États */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/40 border story-border text-[11px] shrink-0">
            <button
              type="button"
              onClick={() => setSidebarTab('memory')}
              className={`py-1.5 rounded-lg font-medium whitespace-nowrap cursor-pointer ${
                sidebarTab === 'memory'
                  ? 'story-accent-btn font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Mémoire
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('director')}
              className={`py-1.5 rounded-lg font-medium whitespace-nowrap cursor-pointer ${
                sidebarTab === 'director'
                  ? 'story-accent-btn font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Scénariste
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('relations')}
              className={`py-1.5 rounded-lg font-medium whitespace-nowrap cursor-pointer ${
                sidebarTab === 'relations'
                  ? 'story-accent-btn font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Relations
            </button>
          </div>

          {sidebarTab === 'director' ? (
            <StoryDirectorPanel
              chat={chat}
              loading={loading}
              onUpdateChat={onUpdateChat}
              onTriggerNarrator={handleTriggerNarrator}
              onThresholdsTriggered={(events) => {
                if (events.length > 0) setThresholdAlert(events[0]);
              }}
            />
          ) : sidebarTab === 'relations' ? (
            <RelationshipGraphPanel
              chat={chat}
              groupChars={groupChars}
              persona={persona}
              loading={analyzingStates}
              onUpdateChat={commitChatUpdate}
              onRefreshStates={() => void runAnalyzeCharacterStates(chat, false)}
            />
          ) : (
            <>
              {/* Ambiance visuelle du salon */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 story-accent-text" />
                  Ambiance visuelle du salon
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {STORY_THEME_LIST.map((themeDef) => {
                    const isSelected = (chat.storyTheme || 'studio') === themeDef.id;
                    return (
                      <button
                        key={themeDef.id}
                        type="button"
                        onClick={() =>
                          onUpdateChat({
                            ...chat,
                            storyTheme: themeDef.id as StoryThemeId,
                            updatedAt: Date.now(),
                          })
                        }
                        style={
                          isSelected
                            ? {
                                borderColor: themeDef.colors.accent,
                                backgroundColor: themeDef.colors.accentSoft,
                              }
                            : undefined
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer flex items-center gap-2 ${
                          isSelected
                            ? 'text-white'
                            : 'bg-black/30 story-border text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                          style={{ backgroundColor: themeDef.colors.accent }}
                        />
                        <span className="text-[11px] font-medium truncate">{themeDef.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t story-border pt-4 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">Optimisation Mémoire & Tokens</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Injection sélective stricte et mise à jour des jauges.
                  </p>
                </div>
              </div>

              <label className="flex items-center justify-between gap-2 text-[11px] text-slate-300 bg-black/30 border story-border rounded-xl px-3 py-2 cursor-pointer">
                <span>Auto-synthèse mémoire & jauges (tous les 8 msg)</span>
                <input
                  type="checkbox"
                  checked={Boolean(chat.autoMemorySync)}
                  onChange={(e) =>
                    onUpdateChat({
                      ...chat,
                      autoMemorySync: e.target.checked,
                      updatedAt: Date.now(),
                    })
                  }
                  className="accent-violet-500"
                />
              </label>

          {/* Répartition exacte des tokens */}
          <div className="bg-black/35 border story-border rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Budget estimé du prochain appel</span>
              <span className="font-mono-tabular font-bold story-accent-text">
                {contextPreview.breakdown.totalTokens} tokens
              </span>
            </div>
            <div className="space-y-1.5 text-[11px] border-t story-border pt-2.5">
              <div className="flex justify-between text-slate-400">
                <span>Personnage & Règles</span>
                <span className="font-mono-tabular text-slate-200">
                  {contextPreview.breakdown.characterTokens}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Persona joueur</span>
                <span className="font-mono-tabular text-slate-200">
                  {contextPreview.breakdown.personaTokens}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Mémoire & Base narrative</span>
                <span className="font-mono-tabular text-slate-200">
                  {contextPreview.breakdown.memoryAndBaseTokens}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Lorebooks déclenchés</span>
                <span className="font-mono-tabular text-slate-200">
                  {contextPreview.breakdown.loreTokens}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>
                  Historique glissant ({contextPreview.breakdown.includedMessagesCount} msg)
                </span>
                <span className="font-mono-tabular text-slate-200">
                  {contextPreview.breakdown.historyTokens}
                </span>
              </div>
            </div>
          </div>

          {/* Mémoire privée de l'aparté si une Secret Room est active */}
          {isSecretRoom && activeSecretChar && activeSecretRoom && (
            <div className="space-y-2 p-3 rounded-xl story-accent-soft border">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 story-accent-text" />
                  Mémoire de l’aparté ({activeSecretChar.name.split(' ')[0]})
                </label>
                <button
                  type="button"
                  disabled={
                    activeSecretRoom.messages.length < 2 ||
                    compactingSecretRoomId === activeSecretChar.id
                  }
                  onClick={() => void runCompactSecretRoom(chat, activeSecretChar.id)}
                  className="px-2 py-1 bg-black/45 border story-border hover:brightness-125 rounded-lg text-[10px] font-medium text-slate-200 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <Minimize2 className="w-3 h-3" />
                  {compactingSecretRoomId === activeSecretChar.id
                    ? 'Synthèse...'
                    : 'Résumer auto'}
                </button>
              </div>
              <ExpandableTextarea
                modalTitle={`Mémoire privée — Aparté avec ${activeSecretChar.name}`}
                rows={3}
                value={activeSecretRoom.memorySummary}
                onChange={(e) =>
                  commitChatUpdate(
                    buildUpdatedRoomSession(latestChatRef.current, activeSecretChar.id, {
                      memorySummary: e.target.value,
                    })
                  )
                }
                placeholder="Résumé automatique des secrets, promesses et infos échangées dans cet aparté..."
                className="w-full bg-black/45 border story-border rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2 text-[10px] text-slate-300 pt-1">
                <span>
                  {activeSecretRoom.visibility === 'narrator'
                    ? '🎬 Narrateur informé du résumé'
                    : '🔒 Strictement privé (1-on-1)'}
                </span>
                <button
                  type="button"
                  disabled={
                    activeSecretRoom.messages.length === 0 &&
                    !activeSecretRoom.memorySummary.trim()
                  }
                  onClick={() => handleOpenRevealModal(activeSecretChar.id)}
                  className="text-amber-200 hover:underline font-semibold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <Megaphone className="w-3 h-3" /> Révéler au salon
                </button>
              </div>
            </div>
          )}

          {/* Vue rapide des Secret Rooms quand on est dans le Salon Principal (mode groupe) */}
          {!isSecretRoom && chat.type === 'group' && groupChars.length > 0 && (
            <div className="space-y-2 border-t story-border pt-4">
              <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 story-accent-text" />
                Apartés privés (Secret Rooms)
              </div>
              <div className="space-y-1.5">
                {groupChars.map((c) => {
                  const room = getSecretRoomData(chat, c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSwitchRoom(c.id)}
                      className="w-full text-left p-2.5 rounded-xl bg-black/35 border story-border hover:brightness-125 transition-all cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                          <Lock className="w-3 h-3 text-slate-400" />
                          {c.name}
                        </span>
                        <span className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono-tabular">
                          <span>
                            {room.visibility === 'narrator' ? '🎬 Narrateur' : '🔒 Privé'}
                          </span>
                          <span>· {room.messages.length} msg</span>
                        </span>
                      </div>
                      {room.memorySummary.trim() && (
                        <p className="text-[11px] text-slate-400 line-clamp-2">
                          {room.memorySummary}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mémoire statique à moyen terme */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-200">
                {isSecretRoom
                  ? 'Mémoire du salon principal (public)'
                  : 'Mémoire statique (moyen terme)'}
              </label>
              <button
                type="button"
                disabled={compactingMemory || chat.messages.length < 3}
                onClick={handleCompactMemory}
                className="px-2.5 py-1 story-accent-soft border hover:brightness-110 rounded-lg text-[11px] font-medium flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <Minimize2 className="w-3 h-3" />
                {compactingMemory ? 'Compactage...' : 'Compacter via IA'}
              </button>
            </div>
            <ExpandableTextarea
              modalTitle="Mémoire statique (moyen terme)"
              rows={4}
              value={chat.memorySummary}
              onChange={(e) =>
                commitChatUpdate({
                  ...latestChatRef.current,
                  memorySummary: e.target.value,
                  updatedAt: Date.now(),
                })
              }
              placeholder="Résumé statique des faits importants..."
              className="w-full bg-black/35 border story-border rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
            />
          </div>

          {/* Base narrative stricte */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-200">
              Base narrative stricte
            </label>
            <ExpandableTextarea
              modalTitle="Base narrative stricte"
              rows={3}
              value={chat.narrativeBase}
              onChange={(e) =>
                onUpdateChat({ ...chat, narrativeBase: e.target.value, updatedAt: Date.now() })
              }
              placeholder="Règles intangibles du scénario et ton du récit..."
              className="w-full bg-black/35 border story-border rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
            />
          </div>

          {/* Contrôle de la fenêtre glissante & Style */}
          <div className="space-y-3 border-t story-border pt-4">
            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Fenêtre de messages récents</span>
                <span className="font-mono-tabular story-accent-text">
                  {chat.responseRules.contextWindowMessages} msg
                </span>
              </div>
              <input
                type="range"
                min={4}
                max={24}
                step={2}
                value={chat.responseRules.contextWindowMessages}
                onChange={(e) =>
                  onUpdateChat({
                    ...chat,
                    responseRules: {
                      ...chat.responseRules,
                      contextWindowMessages: parseInt(e.target.value, 10),
                    },
                  })
                }
                className="w-full story-range"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Style</label>
                <select
                  value={chat.responseRules.style}
                  onChange={(e) =>
                    onUpdateChat({
                      ...chat,
                      responseRules: {
                        ...chat.responseRules,
                        style: e.target.value as ResponseStyle,
                      },
                    })
                  }
                  className="w-full bg-black/35 border story-border rounded-lg px-2 py-1.5 text-xs text-white"
                >
                  <option value="roleplay">Roleplay</option>
                  <option value="roman">Roman</option>
                  <option value="dialogue_direct">Dialogue</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Longueur</label>
                <select
                  value={chat.responseRules.length}
                  onChange={(e) =>
                    onUpdateChat({
                      ...chat,
                      responseRules: {
                        ...chat.responseRules,
                        length: e.target.value as ResponseLength,
                      },
                    })
                  }
                  className="w-full bg-black/35 border story-border rounded-lg px-2 py-1.5 text-xs text-white"
                >
                  <option value="courte">Courte</option>
                  <option value="equilibree">Équilibrée</option>
                  <option value="detaillee">Détaillée</option>
                </select>
              </div>
            </div>
          </div>

          {/* Lorebooks actifs à ce tour */}
          <div className="space-y-1.5 border-t story-border pt-4">
            <div className="text-xs font-semibold text-slate-200">
              Lorebooks activés ({contextPreview.breakdown.activeLoreTitles.length})
            </div>
            {contextPreview.breakdown.activeLoreTitles.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Aucune entrée déclenchée sur les derniers messages (économie de tokens active).
              </p>
            ) : (
              <ul className="space-y-1 text-[11px] story-accent-text">
                {contextPreview.breakdown.activeLoreTitles.map((title, i) => (
                  <li key={i}>· {title}</li>
                ))}
              </ul>
            )}
          </div>
            </>
          )}
        </aside>
      )}

      {/* Modale Génération d'Image de Scène (Persévérance max 3 portraits + Analyse 2 derniers msg + Tags) */}
      {showImageModal && (() => {
        const activeImgModelId =
          settings.imageProvider === 'nanogpt'
            ? settings.nanogptImageModel
            : settings.imageProvider === 'openrouter'
            ? settings.openrouterImageModel || 'google/gemini-2.5-flash-image'
            : settings.geminiImageModel || 'gemini-3.1-flash-lite-image';
        const imgCatalog = settings.discoveredCatalogs?.[settings.imageProvider]?.imageModels || [];
        const imgMeta = imgCatalog.find((m) => m.id === activeImgModelId);
        const supportsInputRefs =
          imgMeta?.supportsImageInput ??
          (settings.imageProvider === 'gemini' ||
            /kontext|qwen-image|edit|seededit|gpt-image/i.test(activeImgModelId || ''));

        return (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="story-surface border rounded-2xl max-w-2xl w-full p-6 space-y-5 my-8 shadow-2xl">
            <div className="flex items-center justify-between border-b story-border pb-4">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <ImageIcon className="w-5 h-5 story-accent-text" /> Illustrer la scène Roleplay
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Moteur actif : <strong className="text-slate-200">{settings.imageProvider} · {activeImgModelId}</strong> —{' '}
                  {supportsInputRefs
                    ? 'Persévérance active (accepte jusqu’à 3 portraits en entrée).'
                    : 'Prompt texte uniquement (les traits visuels décriront les personnages).'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImageModal(false)}
                className="p-2 text-slate-400 hover:text-white rounded-lg bg-black/35 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sélection des acteurs présents : Personnages + Persona joueur (max 3 portraits recadrés) */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-200">
                Personnages & Persona injectés via leurs visages de référence ({selectedSceneCharIds.length}/3 max) :
              </label>
              <div className="flex flex-wrap gap-2.5">
                {groupChars.map((c) => {
                  const active = selectedSceneCharIds.includes(c.id);
                  const disabled = !active && selectedSceneCharIds.length >= 3;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleToggleSceneChar(c.id)}
                      className={`flex items-center gap-2.5 p-2 pr-3 rounded-xl border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? 'story-accent-soft'
                          : 'bg-black/35 story-border text-slate-400'
                      }`}
                    >
                      {c.avatarUrl ? (
                        <img
                          src={c.avatarUrl}
                          alt={c.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover object-top"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-black/50 border story-border flex items-center justify-center text-slate-400">
                          <User className="w-4 h-4" />
                        </div>
                      )}
                      <span className="text-xs font-semibold">{c.name}</span>
                      {active && <Check className="w-3.5 h-3.5 story-accent-text" />}
                    </button>
                  );
                })}
                {persona && (
                  <button
                    type="button"
                    disabled={
                      !selectedSceneCharIds.includes(PERSONA_REF_ID) &&
                      selectedSceneCharIds.length >= 3
                    }
                    onClick={() => handleToggleSceneChar(PERSONA_REF_ID)}
                    className={`flex items-center gap-2.5 p-2 pr-3 rounded-xl border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      selectedSceneCharIds.includes(PERSONA_REF_ID)
                        ? 'story-accent-soft'
                        : 'bg-black/35 story-border text-slate-400'
                    }`}
                  >
                    {persona.avatarUrl ? (
                      <img
                        src={persona.avatarUrl}
                        alt={persona.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-lg object-cover object-top"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-black/50 border story-border flex items-center justify-center text-slate-400">
                        <User className="w-4 h-4" />
                      </div>
                    )}
                    <div className="text-left">
                      <span className="text-xs font-semibold block leading-tight">{persona.name}</span>
                      <span className="text-[10px] text-slate-400">Votre Persona</span>
                    </div>
                    {selectedSceneCharIds.includes(PERSONA_REF_ID) && (
                      <Check className="w-3.5 h-3.5 story-accent-text" />
                    )}
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                Chaque portrait est automatiquement recadré sur le visage et les épaules (512×512 JPEG) pour maximiser la fidélité sans polluer le décor.
              </p>
            </div>

            {/* Analyse des 2 derniers messages */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-black/30 border story-border rounded-xl p-3.5">
              <div className="text-xs text-slate-300">
                Extraire automatiquement l’action, le décor et les tags depuis les 2 derniers messages.
              </div>
              <button
                type="button"
                disabled={analyzingScene}
                onClick={handleAnalyzeLastMessages}
                className="px-3.5 py-2 story-accent-btn rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                {analyzingScene ? 'Analyse en cours...' : 'Analyser les 2 derniers messages'}
              </button>
            </div>

            {/* Prompt libre */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-200">
                Prompt de la scène (arrière-plan, action, expressions)
              </label>
              <ExpandableTextarea
                modalTitle="Prompt de la scène (arrière-plan, action, expressions)"
                rows={4}
                value={customImagePrompt}
                onChange={(e) => setCustomImagePrompt(e.target.value)}
                placeholder="Décrivez librement la scène ou cliquez sur « Analyser les 2 derniers messages »..."
                className="w-full bg-black/35 border story-border rounded-xl p-3 text-xs text-white focus:outline-none"
              />
            </div>

            {/* Système de Tags automatiques */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-200">
                Tags visuels automatiques (métadonnées & style)
              </label>
              <div className="flex flex-wrap gap-2">
                {autoTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/35 border story-border text-xs text-slate-200"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => setAutoTags((prev) => prev.filter((t) => t !== tag))}
                      className="text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="Ajouter un tag (ex: pluie battante, contre-plongée)..."
                  className="flex-1 bg-black/35 border story-border rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="px-3 py-1.5 bg-black/40 border story-border hover:brightness-125 text-slate-200 rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Ajouter
                </button>
              </div>
            </div>

            {/* Format d'image */}
            <div className="flex items-center justify-between pt-2 border-t story-border">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Format :</span>
                {(['16:9', '4:3', '1:1', '3:4'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectRatio(ratio)}
                    className={`px-2.5 py-1 rounded-lg border font-mono-tabular cursor-pointer ${
                      aspectRatio === ratio
                        ? 'story-accent-soft'
                        : 'bg-black/35 story-border text-slate-400'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowImageModal(false)}
                  className="px-4 py-2 bg-black/40 border story-border text-slate-200 rounded-xl text-sm cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={generatingImage}
                  onClick={handleGenerateSceneImage}
                  className="px-5 py-2 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  {generatingImage ? 'Génération en cours...' : 'Générer l’image'}
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Modale Révélation d'une Secret Room vers le Salon Principal */}
      {revealModal && (() => {
        const partner = groupChars.find((c) => c.id === revealModal.charId);
        return (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="story-surface border rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b story-border pb-3">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-5 h-5 text-amber-300" />
                  <h3 className="text-base font-bold text-white">
                    Révéler l’aparté avec {partner?.name || 'ce personnage'} au Salon Principal
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setRevealModal(null)}
                  className="p-1.5 rounded-lg bg-black/35 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                Ce texte sera injecté dans la mémoire publique du Salon Principal afin que les autres
                personnages puissent réagir à la révélation. Vous pouvez modifier le résumé avant validation.
              </p>

              <ExpandableTextarea
                modalTitle="Texte de la révélation publique"
                rows={5}
                value={revealModal.text}
                onChange={(e) =>
                  setRevealModal((prev) => (prev ? { ...prev, text: e.target.value } : null))
                }
                placeholder="Décrivez ce qui vient d’être révélé au grand jour..."
                className="w-full bg-black/40 border story-border rounded-xl p-3 text-xs text-white focus:outline-none"
              />

              <label className="flex items-center gap-2.5 text-xs text-slate-200 bg-black/30 border story-border rounded-xl px-3.5 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={revealModal.postPublicMessage}
                  onChange={(e) =>
                    setRevealModal((prev) =>
                      prev ? { ...prev, postPublicMessage: e.target.checked } : null
                    )
                  }
                  className="accent-amber-500"
                />
                <span>Poster également un message narratif de révélation dans le Salon Principal</span>
              </label>

              <div className="flex justify-end gap-3 pt-2 border-t story-border">
                <button
                  type="button"
                  onClick={() => setRevealModal(null)}
                  className="px-4 py-2 rounded-xl bg-black/40 border story-border text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={!revealModal.text.trim()}
                  onClick={handleConfirmReveal}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Megaphone className="w-3.5 h-3.5" /> Révéler & retourner au Salon
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
