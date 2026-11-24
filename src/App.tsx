import React, { useState, useEffect, useRef } from 'react';
import { Navbar } from './components/Navbar';
import { ApiSettingsComponent } from './components/ApiSettings';
import { CharacterList } from './components/CharacterList';
import { PersonaList } from './components/PersonaList';
import { WorldLoreList } from './components/WorldLoreList';
import { GroupList } from './components/GroupList';
import { ChatList } from './components/ChatList';
import { ChatRoom } from './components/ChatRoom';
import { GalleryView } from './components/GalleryView';
import { OnboardingWizard } from './components/OnboardingWizard';
import { OfflineIndicator } from './components/PWAInstallButton';
import { AuthGate } from './components/AuthGate';
import { ImageLightboxProvider } from './components/ImageLightbox';
import {
  loadSettings,
  saveSettings,
  hasAnyConfiguredApiKey,
  stripSecretsFromSettings,
  extractLegacyLocalKeys,
  defaultServerKeyStatus,
  sanitizeGroup,
  loadCharacters,
  saveCharacters,
  loadPersonas,
  savePersonas,
  loadWorlds,
  saveWorlds,
  loadGroups,
  saveGroups,
  loadChats,
  saveChats,
  loadGallery,
  saveGallery,
  resetAllLocalData,
  resetScenarioLocalData,
  createDefaultStarterChats,
  defaultSettings,
  initialCharacters,
  initialPersonas,
  initialWorlds,
  initialGroups,
  defaultResponseRules,
} from './utils/storage';
import {
  ApiSettings,
  Character,
  Persona,
  WorldBook,
  Group,
  ChatSession,
  GalleryItem,
  StoryThemeId,
  ServerKeyStatus,
  GeneratedScenarioDraft,
} from './types';
import { applyStoryThemeToDocument, STORY_THEMES } from './utils/storyThemes';

const GLOBAL_THEME_KEY = 'storyai_global_theme';

export default function App() {
  const [authState, setAuthState] = useState<{
    checked: boolean;
    authRequired: boolean;
    authenticated: boolean;
  }>({ checked: false, authRequired: false, authenticated: false });

  const [serverKeyStatus, setServerKeyStatus] = useState<ServerKeyStatus>(defaultServerKeyStatus);
  const [keysLoaded, setKeysLoaded] = useState(false);

  const [settings, setSettings] = useState<ApiSettings>(() => loadSettings());
  const [characters, setCharacters] = useState<Character[]>(() => loadCharacters());
  const [personas, setPersonas] = useState<Persona[]>(() => loadPersonas());
  const [worlds, setWorlds] = useState<WorldBook[]>(() => loadWorlds());
  const [groups, setGroups] = useState<Group[]>(() => loadGroups());
  const [chats, setChats] = useState<ChatSession[]>(() => loadChats());
  const [gallery, setGallery] = useState<GalleryItem[]>(() => loadGallery());

  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);

  const [currentTab, setCurrentTab] = useState<string>('chats');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [preselectTarget, setPreselectTarget] = useState<{
    type: 'solo' | 'group';
    id: string;
  } | null>(null);
  const [globalThemeId, setGlobalThemeId] = useState<StoryThemeId>(() => {
    try {
      const saved = localStorage.getItem(GLOBAL_THEME_KEY) as StoryThemeId | null;
      return saved && STORY_THEMES[saved] ? saved : 'studio';
    } catch {
      return 'studio';
    }
  });
  const [previewThemeId, setPreviewThemeId] = useState<StoryThemeId | null>(null);

  const skipNextServerSyncRef = useRef(false);
  const pendingLocalSaveRef = useRef(false);
  const lastHiddenAtRef = useRef<number | null>(null);
  const hydratedRef = useRef(false);
  const [lastServerSyncAt, setLastServerSyncAt] = useState<number | null>(null);

  // Vérification initiale de l'authentification serveur
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setAuthState({
              checked: true,
              authRequired: Boolean(data.authRequired),
              authenticated: !data.authRequired || Boolean(data.authenticated),
            });
            return;
          }
        }
      } catch {
        // Mode hors ligne ou erreur réseau
      }
      if (!cancelled) {
        setAuthState({ checked: true, authRequired: false, authenticated: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const applyServerStatePayload = (
    st: Record<string, any>,
    fetchedKeys: ServerKeyStatus
  ): ApiSettings => {
    skipNextServerSyncRef.current = true;
    let effectiveSettings = loadSettings();

    if (st.settings && typeof st.settings === 'object') {
      effectiveSettings = stripSecretsFromSettings({
        ...defaultSettings,
        ...st.settings,
      });
      setSettings(effectiveSettings);
      saveSettings(effectiveSettings);
    }
    if (Array.isArray(st.characters)) {
      setCharacters(st.characters);
      saveCharacters(st.characters);
    }
    if (Array.isArray(st.personas)) {
      setPersonas(st.personas);
      savePersonas(st.personas);
    }
    if (Array.isArray(st.worlds)) {
      setWorlds(st.worlds);
      saveWorlds(st.worlds);
    }
    if (Array.isArray(st.groups)) {
      const sanitized = st.groups.map(sanitizeGroup);
      setGroups(sanitized);
      saveGroups(sanitized);
    }
    if (Array.isArray(st.chats)) {
      setChats(st.chats);
      saveChats(st.chats);
    }
    if (Array.isArray(st.gallery)) {
      setGallery(st.gallery);
      saveGallery(st.gallery);
    }
    if (st.globalThemeId && STORY_THEMES[st.globalThemeId as StoryThemeId]) {
      setGlobalThemeId(st.globalThemeId as StoryThemeId);
      try {
        localStorage.setItem(GLOBAL_THEME_KEY, st.globalThemeId);
      } catch {
        // ignore
      }
    }
    if (hasAnyConfiguredApiKey(effectiveSettings, fetchedKeys)) {
      setShowOnboarding(false);
    }
    return effectiveSettings;
  };

  const refreshStateFromServer = async (): Promise<boolean> => {
    if (authState.authRequired && !authState.authenticated) return false;
    try {
      const [keysRes, stateRes] = await Promise.all([fetch('/api/keys'), fetch('/api/state')]);
      let fetchedKeys: ServerKeyStatus = serverKeyStatus;
      if (keysRes.ok) {
        const kd = await keysRes.json();
        fetchedKeys = {
          hasOpenrouterKey: Boolean(kd.hasOpenrouterKey),
          hasGroqKey: Boolean(kd.hasGroqKey),
          hasNanogptKey: Boolean(kd.hasNanogptKey),
          hasGeminiKey: Boolean(kd.hasGeminiKey),
        };
        setServerKeyStatus(fetchedKeys);
      }
      if (!stateRes.ok) return false;
      const sd = await stateRes.json();
      if (sd?.state && typeof sd.state === 'object') {
        applyServerStatePayload(sd.state, fetchedKeys);
      }
      setLastServerSyncAt(Date.now());
      return true;
    } catch {
      return false;
    }
  };

  // Hydratation depuis le coffre serveur (/api/keys) et le stockage disque (/api/state)
  useEffect(() => {
    if (!authState.checked || (authState.authRequired && !authState.authenticated)) return;
    let cancelled = false;

    (async () => {
      // 1. Migration silencieuse d'éventuelles anciennes clés localStorage vers data/keys.json
      const legacyKeys = extractLegacyLocalKeys();
      if (Object.keys(legacyKeys).length > 0) {
        try {
          await fetch('/api/keys', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(legacyKeys),
          });
        } catch {
          // ignore
        }
        saveSettings(stripSecretsFromSettings(loadSettings()));
      }

      let fetchedKeys: ServerKeyStatus = defaultServerKeyStatus;
      let effectiveSettings = loadSettings();

      try {
        const [keysRes, stateRes] = await Promise.all([
          fetch('/api/keys'),
          fetch('/api/state'),
        ]);

        if (keysRes.ok) {
          const kd = await keysRes.json();
          fetchedKeys = {
            hasOpenrouterKey: Boolean(kd.hasOpenrouterKey),
            hasGroqKey: Boolean(kd.hasGroqKey),
            hasNanogptKey: Boolean(kd.hasNanogptKey),
            hasGeminiKey: Boolean(kd.hasGeminiKey),
          };
        }

        if (stateRes.ok) {
          const sd = await stateRes.json();
          if (sd?.state && typeof sd.state === 'object' && !cancelled) {
            effectiveSettings = applyServerStatePayload(sd.state, fetchedKeys);
            setLastServerSyncAt(Date.now());
          }
        }
      } catch {
        // Repli local si serveur temporairement injoignable
      }

      if (cancelled) return;

      setServerKeyStatus(fetchedKeys);
      setKeysLoaded(true);
      hydratedRef.current = true;

      // Ouverture automatique au premier lancement OU si toutes les clés API sont absentes
      if (!effectiveSettings.onboardingCompleted || !hasAnyConfiguredApiKey(effectiveSettings, fetchedKeys)) {
        setShowOnboarding(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authState.checked, authState.authRequired, authState.authenticated]);

  // Synchronisation PC <-> Smartphone : si l'onglet revient après >8s d'inactivité sans écriture en cours, recharger depuis le serveur
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        lastHiddenAtRef.current = Date.now();
        return;
      }
      if (document.visibilityState === 'visible') {
        const hiddenAt = lastHiddenAtRef.current;
        lastHiddenAtRef.current = null;
        if (
          hydratedRef.current &&
          (!authState.authRequired || authState.authenticated) &&
          !pendingLocalSaveRef.current &&
          hiddenAt &&
          Date.now() - hiddenAt > 8000
        ) {
          void refreshStateFromServer();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [authState.authRequired, authState.authenticated]);

  // Ouvrir automatiquement la modale si toutes les clés sont absentes hors onglet Clés & Réglages
  useEffect(() => {
    if (!keysLoaded || showOnboarding || currentTab === 'settings') return;
    if (!hasAnyConfiguredApiKey(settings, serverKeyStatus)) {
      setShowOnboarding(true);
    }
  }, [keysLoaded, showOnboarding, currentTab, settings, serverKeyStatus]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);
  useEffect(() => {
    saveCharacters(characters);
  }, [characters]);
  useEffect(() => {
    savePersonas(personas);
  }, [personas]);
  useEffect(() => {
    saveWorlds(worlds);
  }, [worlds]);
  useEffect(() => {
    saveGroups(groups);
  }, [groups]);
  useEffect(() => {
    saveChats(chats);
  }, [chats]);
  useEffect(() => {
    saveGallery(gallery);
  }, [gallery]);

  // Synchronisation automatique vers le stockage disque du serveur (data/app_state.json + data/images/)
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (authState.authRequired && !authState.authenticated) return;
    if (skipNextServerSyncRef.current) {
      skipNextServerSyncRef.current = false;
      return;
    }

    pendingLocalSaveRef.current = true;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            state: {
              settings: stripSecretsFromSettings({ ...settings, discoveredCatalogs: {} }),
              characters,
              personas,
              worlds,
              groups: groups.map(sanitizeGroup),
              chats,
              gallery,
              globalThemeId,
            },
          }),
        });
        if (res.ok) {
          setLastServerSyncAt(Date.now());
          const data = await res.json();
          const st = data?.state;
          if (st) {
            const hasInlineDataUrls =
              characters.some((c) => c.avatarUrl?.startsWith('data:image/')) ||
              personas.some((p) => p.avatarUrl?.startsWith('data:image/')) ||
              groups.some((g) => g.avatarUrl?.startsWith('data:image/')) ||
              gallery.some((i) => i.url?.startsWith('data:image/')) ||
              chats.some(
                (ch) =>
                  ch.messages.some((m) => m.imageUrl?.startsWith('data:image/')) ||
                  Object.values(ch.secretRooms || {}).some((sr) =>
                    sr?.messages?.some((m) => m.imageUrl?.startsWith('data:image/'))
                  )
              );

            if (hasInlineDataUrls) {
              skipNextServerSyncRef.current = true;
              if (Array.isArray(st.characters)) setCharacters(st.characters);
              if (Array.isArray(st.personas)) setPersonas(st.personas);
              if (Array.isArray(st.groups)) setGroups(st.groups.map(sanitizeGroup));
              if (Array.isArray(st.chats)) setChats(st.chats);
              if (Array.isArray(st.gallery)) setGallery(st.gallery);
            }
          }
        }
      } catch {
        // Silencieux en cas d'indisponibilité réseau
      } finally {
        pendingLocalSaveRef.current = false;
      }
    }, 1200);

    return () => {
      window.clearTimeout(timer);
      pendingLocalSaveRef.current = false;
    };
  }, [
    authState.authRequired,
    authState.authenticated,
    settings,
    characters,
    personas,
    worlds,
    groups,
    chats,
    gallery,
    globalThemeId,
  ]);

  const buildBackupPayload = (overrideSettings?: ApiSettings) => {
    const s = stripSecretsFromSettings(overrideSettings || settings);
    const compactSettings: ApiSettings = { ...s, discoveredCatalogs: {} };
    return {
      settings: compactSettings,
      characters,
      personas,
      worlds,
      groups: groups.map(sanitizeGroup),
      chats,
      gallery,
      globalThemeId,
      exportDate: new Date().toISOString(),
    };
  };

  const handleExportData = () => {
    const backup = buildBackupPayload();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `storyai-sauvegarde-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportData = async (jsonOrObj: string | Record<string, any>) => {
    const data = typeof jsonOrObj === 'string' ? JSON.parse(jsonOrObj) : jsonOrObj;

    let nextServerKeys = serverKeyStatus;
    if (data.settings) {
      // Si l'archive contient d'anciennes clés LLM, les importer dans le coffre serveur
      const keyPayload: Record<string, string> = {};
      if (typeof data.settings.openrouterKey === 'string' && data.settings.openrouterKey.trim()) {
        keyPayload.openrouterKey = data.settings.openrouterKey.trim();
      }
      if (typeof data.settings.groqKey === 'string' && data.settings.groqKey.trim()) {
        keyPayload.groqKey = data.settings.groqKey.trim();
      }
      if (typeof data.settings.nanogptKey === 'string' && data.settings.nanogptKey.trim()) {
        keyPayload.nanogptKey = data.settings.nanogptKey.trim();
      }
      if (typeof data.settings.geminiKey === 'string' && data.settings.geminiKey.trim()) {
        keyPayload.geminiKey = data.settings.geminiKey.trim();
      }

      if (Object.keys(keyPayload).length > 0) {
        try {
          const kRes = await fetch('/api/keys', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(keyPayload),
          });
          if (kRes.ok) {
            const kd = await kRes.json();
            nextServerKeys = {
              hasOpenrouterKey: Boolean(kd.hasOpenrouterKey),
              hasGroqKey: Boolean(kd.hasGroqKey),
              hasNanogptKey: Boolean(kd.hasNanogptKey),
              hasGeminiKey: Boolean(kd.hasGeminiKey),
            };
            setServerKeyStatus(nextServerKeys);
          }
        } catch {
          // ignore
        }
      }

      const merged: ApiSettings = stripSecretsFromSettings({
        ...defaultSettings,
        ...data.settings,
        onboardingCompleted: true,
      });
      setSettings(merged);
      saveSettings(merged);
      if (hasAnyConfiguredApiKey(merged, nextServerKeys)) {
        setShowOnboarding(false);
      }
    }
    if (data.characters) {
      setCharacters(data.characters);
      saveCharacters(data.characters);
    }
    if (data.personas) {
      setPersonas(data.personas);
      savePersonas(data.personas);
    }
    if (data.worlds) {
      setWorlds(data.worlds);
      saveWorlds(data.worlds);
    }
    if (data.groups) {
      const sanitizedGroups = Array.isArray(data.groups)
        ? data.groups.map(sanitizeGroup)
        : initialGroups;
      setGroups(sanitizedGroups);
      saveGroups(sanitizedGroups);
    }
    if (data.chats) {
      setChats(data.chats);
      saveChats(data.chats);
    }
    if (data.gallery) {
      setGallery(data.gallery);
      saveGallery(data.gallery);
    }
    if (data.globalThemeId && STORY_THEMES[data.globalThemeId as StoryThemeId]) {
      setGlobalThemeId(data.globalThemeId as StoryThemeId);
      try {
        localStorage.setItem(GLOBAL_THEME_KEY, data.globalThemeId);
      } catch {
        // ignore
      }
    }
  };

  const handleFullReset = async () => {
    try {
      await fetch('/api/reset-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'hard', clearKeys: true }),
      });
    } catch {
      // ignore offline
    }
    resetAllLocalData();
    try {
      localStorage.removeItem(GLOBAL_THEME_KEY);
    } catch {
      // ignore
    }
    setServerKeyStatus(defaultServerKeyStatus);
    setGlobalThemeId('studio');
    setPreviewThemeId(null);
    setSettings({ ...defaultSettings });
    setCharacters([...initialCharacters]);
    setPersonas([...initialPersonas]);
    setWorlds([...initialWorlds]);
    setGroups([...initialGroups]);
    setChats(createDefaultStarterChats());
    setGallery([]);
    setActiveChatId(null);
    setCurrentTab('chats');
    setShowOnboarding(true);
  };

  const handleResetScenario = async () => {
    try {
      await fetch('/api/reset-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'soft' }),
      });
    } catch {
      // ignore offline
    }
    resetScenarioLocalData();
    const keptPersona = personas[0] || initialPersonas[0];
    if (personas.length === 0) {
      setPersonas([...initialPersonas]);
    }
    setCharacters([...initialCharacters]);
    setWorlds([...initialWorlds]);
    setGroups([...initialGroups]);
    setChats(createDefaultStarterChats(keptPersona.id, keptPersona.name));
    setGallery([]);
    setPreviewThemeId(null);
    setActiveChatId(null);
    setCurrentTab('chats');
  };

  const applyGeneratedScenario = (draft: GeneratedScenarioDraft, personaId: string) => {
    const now = Date.now();
    const safeChars = draft.characters.slice(0, 3);
    if (safeChars.length === 0) return;

    const isGroup = safeChars.length > 1;
    let groupId: string | undefined;

    setWorlds((prev) => {
      const exists = prev.some((w) => w.id === draft.world.id);
      return exists
        ? prev.map((w) => (w.id === draft.world.id ? draft.world : w))
        : [draft.world, ...prev];
    });

    setCharacters((prev) => {
      const incomingIds = new Set(safeChars.map((c) => c.id));
      return [...safeChars, ...prev.filter((c) => !incomingIds.has(c.id))];
    });

    if (isGroup) {
      groupId = `group-${now}`;
      const newGroup: Group = {
        id: groupId,
        name: draft.groupName?.trim() || draft.salonTitle || 'Équipe du scénario',
        description:
          draft.groupDescription?.trim() ||
          `Groupe de ${safeChars.map((c) => c.name).join(', ')} pour ${draft.world.name}.`,
        characterIds: safeChars.map((c) => c.id),
        avatarUrl: safeChars.find((c) => c.avatarUrl)?.avatarUrl || '',
      };
      setGroups((prev) => [newGroup, ...prev]);
    }

    const openingMessages = safeChars.map((c, idx) => ({
      id: `msg-${now}-${idx}`,
      role: 'assistant' as const,
      senderName: c.name,
      characterId: c.id,
      content: c.firstMessage || `*${c.name} entre en scène.*`,
      timestamp: now + idx,
      swipes: [c.firstMessage || `*${c.name} entre en scène.*`],
      swipeIndex: 0,
    }));

    const newChat: ChatSession = {
      id: `chat-${now}`,
      title: draft.salonTitle?.trim() || draft.world.name || 'Nouvelle Histoire',
      type: isGroup ? 'group' : 'solo',
      characterId: !isGroup ? safeChars[0]?.id : undefined,
      groupId,
      personaId,
      worldIds: [draft.world.id],
      memorySummary:
        draft.memorySummary?.trim() || `Début de l'aventure dans ${draft.world.name}.`,
      narrativeBase:
        draft.narrativeBase?.trim() ||
        STORY_THEMES[draft.storyTheme]?.defaultNarrativeBase ||
        'Récit immersif fidèle aux personnalités et au décor.',
      storyTheme: draft.storyTheme || globalThemeId,
      narrator: draft.narrator,
      gauges: draft.gauges,
      responseRules: { ...defaultResponseRules },
      messages: openingMessages,
      createdAt: now,
      updatedAt: now,
    };

    setChats((prev) => [newChat, ...prev]);
    setPreviewThemeId(null);
    setActiveChatId(newChat.id);
    setCurrentTab('chats');
  };

  const handleCompleteOnboarding = (result: {
    settings: ApiSettings;
    persona?: Persona;
    firstCharacter?: Character;
    generatedScenario?: GeneratedScenarioDraft;
    startBlankWorkspace?: boolean;
  }) => {
    setSettings(result.settings);
    let activePersonaId = personas[0]?.id || initialPersonas[0].id;

    if (result.persona) {
      const newPersona = result.persona;
      activePersonaId = newPersona.id;
      setPersonas((prev) => {
        if (result.startBlankWorkspace) {
          return [newPersona];
        }
        if (
          result.generatedScenario &&
          prev.length === 1 &&
          prev[0].id === 'persona-ghost' &&
          newPersona.id !== 'persona-ghost'
        ) {
          return [newPersona];
        }
        const exists = prev.some((p) => p.id === newPersona.id);
        return exists ? prev.map((p) => (p.id === newPersona.id ? newPersona : p)) : [newPersona, ...prev];
      });
    } else if (result.startBlankWorkspace) {
      setPersonas([]);
    }

    if (result.startBlankWorkspace) {
      setCharacters([]);
      setWorlds([]);
      setGroups([]);
      setChats([]);
      setGallery([]);
      setActiveChatId(null);
      setCurrentTab('worlds');
    } else if (result.generatedScenario && result.generatedScenario.characters.length > 0) {
      applyGeneratedScenario(result.generatedScenario, activePersonaId);
    } else if (result.firstCharacter) {
      const newChar = result.firstCharacter;
      setCharacters((prev) => [newChar, ...prev]);
      const newChat: ChatSession = {
        id: 'chat-' + Date.now(),
        title: `Histoire avec ${newChar.name}`,
        type: 'solo',
        characterId: newChar.id,
        personaId: activePersonaId,
        worldIds: worlds.map((w) => w.id),
        memorySummary: `Début de l'aventure avec ${newChar.name}.`,
        narrativeBase:
          STORY_THEMES[globalThemeId]?.defaultNarrativeBase ||
          'Récit immersif fidèle aux personnalités définies.',
        storyTheme: globalThemeId,
        responseRules: { ...defaultResponseRules },
        messages: [
          {
            id: 'msg-' + Date.now(),
            role: 'assistant',
            senderName: newChar.name,
            characterId: newChar.id,
            content: newChar.firstMessage,
            timestamp: Date.now(),
            swipes: [newChar.firstMessage],
            swipeIndex: 0,
          },
        ],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setChats((prev) => [newChat, ...prev]);
      setActiveChatId(newChat.id);
    }

    setShowOnboarding(false);
  };

  const activeChat = chats.find((c) => c.id === activeChatId);
  const effectiveThemeId: StoryThemeId = activeChat
    ? activeChat.storyTheme || globalThemeId
    : previewThemeId || globalThemeId;

  useEffect(() => {
    applyStoryThemeToDocument(effectiveThemeId);
  }, [effectiveThemeId]);

  const handleChangeGlobalTheme = (themeId: StoryThemeId) => {
    setGlobalThemeId(themeId);
    try {
      localStorage.setItem(GLOBAL_THEME_KEY, themeId);
    } catch {
      // ignore
    }
  };

  if (!authState.checked) {
    return (
      <div className="min-h-screen story-bg text-slate-300 flex items-center justify-center p-4 text-sm">
        Initialisation sécurisée de StoryAI...
      </div>
    );
  }

  if (authState.authRequired && !authState.authenticated) {
    return (
      <AuthGate
        onAuthenticated={() =>
          setAuthState({ checked: true, authRequired: true, authenticated: true })
        }
      />
    );
  }

  return (
    <ImageLightboxProvider>
      <div className="min-h-screen story-bg text-slate-100 flex flex-col selection:bg-white/20 selection:text-white">
        <Navbar
          currentTab={currentTab}
          setCurrentTab={(tab) => {
            setCurrentTab(tab);
            setActiveChatId(null);
            setPreviewThemeId(null);
          }}
          provider={settings.provider}
          activeThemeId={effectiveThemeId}
        />

      <main className="flex-1">
        {activeChatId && activeChat ? (
          <ChatRoom
            chat={activeChat}
            characters={characters}
            groups={groups}
            personas={personas}
            worlds={worlds}
            settings={settings}
            onUpdateChat={(updated) => {
              setChats((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
            }}
            onBack={() => setActiveChatId(null)}
            onAddGalleryItem={(item) => setGallery((prev) => [item, ...prev])}
          />
        ) : (
          <>
            {currentTab === 'chats' && (
              <ChatList
                chats={chats}
                characters={characters}
                groups={groups}
                personas={personas}
                worlds={worlds}
                settings={settings}
                serverKeyStatus={serverKeyStatus}
                globalThemeId={globalThemeId}
                onChangeGlobalTheme={handleChangeGlobalTheme}
                onPreviewTheme={setPreviewThemeId}
                preselectTarget={preselectTarget}
                onClearPreselect={() => setPreselectTarget(null)}
                onSelectChat={(id) => {
                  setPreviewThemeId(null);
                  setActiveChatId(id);
                }}
                onCreateChat={(newChat) => setChats((prev) => [newChat, ...prev])}
                onCreateGeneratedScenario={(draft, target) => {
                  let resolvedPersonaId = target.personaId || personas[0]?.id || '';
                  if (target.newPersona) {
                    const created = target.newPersona;
                    resolvedPersonaId = created.id;
                    setPersonas((prev) => [created, ...prev]);
                  }
                  applyGeneratedScenario(draft, resolvedPersonaId);
                }}
                onDeleteChat={(id) => setChats((prev) => prev.filter((c) => c.id !== id))}
                onResetScenario={handleResetScenario}
              />
            )}

            {currentTab === 'characters' && (
              <CharacterList
                characters={characters}
                settings={settings}
                onSaveCharacter={(char) => {
                  setCharacters((prev) => {
                    const exists = prev.some((c) => c.id === char.id);
                    return exists ? prev.map((c) => (c.id === char.id ? char : c)) : [char, ...prev];
                  });
                }}
                onDeleteCharacter={(id) =>
                  setCharacters((prev) => prev.filter((c) => c.id !== id))
                }
                onStartChatWithCharacter={(charId) => {
                  setPreselectTarget({ type: 'solo', id: charId });
                  setCurrentTab('chats');
                }}
              />
            )}

            {currentTab === 'groups' && (
              <GroupList
                groups={groups}
                characters={characters}
                onSaveGroup={(g) => {
                  setGroups((prev) => {
                    const exists = prev.some((item) => item.id === g.id);
                    return exists ? prev.map((item) => (item.id === g.id ? g : item)) : [g, ...prev];
                  });
                }}
                onDeleteGroup={(id) => setGroups((prev) => prev.filter((g) => g.id !== id))}
                onStartChatWithGroup={(groupId) => {
                  setPreselectTarget({ type: 'group', id: groupId });
                  setCurrentTab('chats');
                }}
              />
            )}

            {currentTab === 'personas' && (
              <PersonaList
                personas={personas}
                settings={settings}
                onSavePersona={(p) => {
                  setPersonas((prev) => {
                    const exists = prev.some((item) => item.id === p.id);
                    return exists ? prev.map((item) => (item.id === p.id ? p : item)) : [p, ...prev];
                  });
                }}
                onDeletePersona={(id) => setPersonas((prev) => prev.filter((p) => p.id !== id))}
              />
            )}

            {currentTab === 'worlds' && (
              <WorldLoreList
                worlds={worlds}
                onSaveWorld={(w) => {
                  setWorlds((prev) => {
                    const exists = prev.some((item) => item.id === w.id);
                    return exists ? prev.map((item) => (item.id === w.id ? w : item)) : [w, ...prev];
                  });
                }}
                onDeleteWorld={(id) => setWorlds((prev) => prev.filter((w) => w.id !== id))}
              />
            )}

            {currentTab === 'gallery' && (
              <GalleryView
                gallery={gallery}
                onDeleteGalleryItem={(id) =>
                  setGallery((prev) => prev.filter((item) => item.id !== id))
                }
              />
            )}

            {currentTab === 'settings' && (
              <ApiSettingsComponent
                settings={settings}
                serverKeyStatus={serverKeyStatus}
                onServerKeyStatusChange={setServerKeyStatus}
                onSaveSettings={(s) => setSettings(stripSecretsFromSettings(s))}
                onExportData={handleExportData}
                onImportData={(json) => void handleImportData(json)}
                onResetScenario={handleResetScenario}
                onFullReset={handleFullReset}
                onRestartOnboarding={() => setShowOnboarding(true)}
                onRefreshFromServer={refreshStateFromServer}
                lastServerSyncAt={lastServerSyncAt}
                authProtected={authState.authRequired}
              />
            )}
          </>
        )}
      </main>

      {showOnboarding && (
        <OnboardingWizard
          initialSettings={settings}
          initialPersona={personas[0]}
          serverKeyStatus={serverKeyStatus}
          onServerKeyStatusChange={setServerKeyStatus}
          onComplete={handleCompleteOnboarding}
          onImportJson={(json) => void handleImportData(json)}
        />
      )}
      <OfflineIndicator />
      </div>
    </ImageLightboxProvider>
  );
}
