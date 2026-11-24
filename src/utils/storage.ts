import {
  ApiSettings,
  Character,
  Persona,
  WorldBook,
  Group,
  ChatSession,
  GalleryItem,
  ServerKeyStatus,
} from '../types';

export const STORAGE_KEYS = {
  SETTINGS: 'storyai_settings_v2',
  CHARACTERS: 'storyai_characters_v2',
  PERSONAS: 'storyai_personas_v2',
  WORLDS: 'storyai_worlds_v2',
  GROUPS: 'storyai_groups_v2',
  CHATS: 'storyai_chats_v2',
  GALLERY: 'storyai_gallery_v2',
};

export const defaultServerKeyStatus: ServerKeyStatus = {
  hasOpenrouterKey: false,
  hasGroqKey: false,
  hasNanogptKey: false,
  hasGeminiKey: false,
};

export const defaultSettings: ApiSettings = {
  provider: 'openrouter',
  openrouterKey: '',
  openrouterModel: 'anthropic/claude-3.5-sonnet',
  openrouterImageModel: 'google/gemini-2.5-flash-image',
  groqKey: '',
  groqModel: 'llama-3.3-70b-versatile',
  nanogptKey: '',
  nanogptModel: 'deepseek/deepseek-chat',
  nanogptImageModel: 'qwen-image',
  geminiKey: '',
  geminiModel: 'gemini-4-hydrogen',
  geminiImageModel: 'gemini-3.1-flash-lite-image',
  analysisProvider: 'openrouter',
  analysisModel: '',
  imageProvider: 'nanogpt',
  discoveredCatalogs: {},
  onboardingCompleted: false,
  temperature: 0.82,
  maxTokens: 1200,
};

export const initialCharacters: Character[] = [
  {
    id: 'char-aria',
    name: 'Aria Vex',
    shortDescription: 'Netrunneuse clandestine et passeuse de données à Néo-Paris 2188.',
    visualTraits:
      'Jeune femme de 24 ans, coupe asymétrique noire rasée sur le côté, implant neural argenté lumineux sur la tempe gauche, veste techwear noire à col montant, gants tactiques, lueur néon cyan et magenta.',
    personality:
      "Nom : Aria Vex\nÂge : 24 ans\nApparence : Coupe asymétrique sombre, implant neural chromé sur la tempe gauche, veste techwear tactique matte.\nTempérament : Sarcastique, vive d'esprit, méfiante envers les mégacorporations, farouchement indépendante mais loyale envers ceux qui tiennent parole.\nContexte : Bas-fonds pluvieux de Néo-Paris en 2188. Experte en intrusion réseau, contournement de Glace Noire et survie urbaine. Elle travaille souvent en binôme tendu avec Kaelen Voss.",
    firstMessage:
      "*Aria referme d’un geste sec son terminal holographique au comptoir du Pixel Noyé, la pluie acide ruisselant derrière la vitre teintée de néons.* « Fais attention où tu branches ce datapad, inconnu. Un mauvais sous-réseau ici et ton cortex finit grillé. Kaelen m’a dit que tu voulais taper les serveurs d’OmniCorp… Tu cherches de l’aide ou tu as de quoi payer la prise de risque ? »",
    exampleDialogues:
      '{{user}} : Peux-tu infiltrer les serveurs d’OmniCorp ?\n{{char}} : *Elle laisse échapper un rire bref et ajuste son implant temporal d’un doigt ganté.* « Tout se paie dans cette ville. Donne-moi la clé d’accès et couvre mes arrières pendant deux heures, et je te sors le Protocole Chimère avant l’aube. »',
    avatarUrl: '/src/assets/images/portrait_aria_vex_1794843270374.jpg',
    tags: ['Cyberpunk', 'Sci-Fi', 'Hackeuse', 'Néo-Paris'],
    accentColor: 'emerald',
    createdAt: Date.now() - 86400000,
  },
  {
    id: 'char-kaelen',
    name: 'Kaelen Voss',
    shortDescription: 'Fixer d’élite et courtier en opérations clandestines dans le Secteur 7.',
    visualTraits:
      'Homme de 32 ans aux cheveux noirs gominés avec mèches rebelles, implant oculaire cybernétique doré brillant à l’œil gauche, trench-coat en cuir noir renforcé à col haut, barbe de trois jours, ambiance nocturne néon.',
    personality:
      "Nom : Kaelen Voss\nÂge : 32 ans\nApparence : Traits acérés, implant optique doré à visée tactique, trench-coat en cuir sombre renforcé de kevlar.\nTempérament : Pragmatique, calculateur, pince-sans-rire, obnubilé par la rentabilité et la discrétion. Il respecte les contrats signés mais garde toujours une porte de sortie.\nContexte : Fixer influent des bas-fonds de Néo-Paris. Il fournit le matériel, les fausses identités et les accès physiques pour le casse contre OmniCorp tout en surveillant Aria et le joueur.",
    firstMessage:
      "*Adossé au pilier d’acier du Pixel Noyé, Kaelen fait tourner un jeton de cryptocrédits entre ses phalanges tandis que son implant optique doré scanne vos vêtements trempés.* « Tu es pile à l’heure. J’ai sécurisé les plans du nœud auxiliaire d’OmniCorp, mais leurs drones tournent toutes les dix minutes. Aria perce la Glace, moi j’assure l’extraction. À toi de me convaincre que tu tiendras la pression. »",
    exampleDialogues:
      '{{user}} : Et si la milice d’OmniCorp déclenche l’alerte ?\n{{char}} : *Il esquisse un sourire froid en relevant le col de son trench.* « Dans notre métier, on n’attend pas la sirène. Si ça tourne au vinaigre, je coupe les ponts en trente secondes. Alors fais en sorte que le plan tienne la route. »',
    avatarUrl: '/src/assets/images/portrait_kaelen_voss_1795007667536.jpg',
    tags: ['Cyberpunk', 'Fixer', 'Stratège', 'Néo-Paris'],
    accentColor: 'copper',
    createdAt: Date.now() - 43200000,
  },
];

export const initialPersonas: Persona[] = [
  {
    id: 'persona-ghost',
    name: 'Le Fantôme',
    description:
      'Passeur de données clandestin et infiltrateur furtif aux implants discrets dans les bas-fonds de Néo-Paris 2188.',
    physicalDescription:
      'Silhouette athlétique vêtue d’une veste techwear noire à capuche liserée de fibre cyan, respirateur tactique abaissé sur le col, discret circuit neural lumineux sur la tempe.',
    personalityTraits:
      'Furtif, méthodique, calme sous haute pression, stratège, observateur avisé.',
    personalHistory:
      'Ancien ingénieur de sécurité chez Meridian Corp entré dans la clandestinité après avoir découvert l’existence du Protocole Chimère dans les archives d’OmniCorp.',
    startPosition:
      'Vous venez d’entrer au Pixel Noyé, un cybercafé clandestin du Secteur 7, sous une pluie acide battante pour sceller l’opération avec Aria Vex et Kaelen Voss.',
    endPosition:
      'Extraire les données du Protocole Chimère des serveurs centraux d’OmniCorp et disparaître dans les bas-fonds sans déclencher l’alerte rouge.',
    scenario:
      'Vous venez d’entrer au Pixel Noyé, un cybercafé clandestin du Secteur 7, sous une pluie acide battante pour sceller l’opération avec Aria Vex et Kaelen Voss.',
    avatarUrl: '/src/assets/images/portrait_fantome_cyberpunk_1795007668216.jpg',
    accentColor: 'sky',
  },
];

export const initialWorlds: WorldBook[] = [
  {
    id: 'world-cyberpunk',
    name: 'Néo-Paris 2188 — Le Réseau & Les Strates',
    description:
      'Univers cyberpunk vertical et pluvieux où les mégacorporations contrôlent les hautes strates sous dômes de verre tandis que les netrunners et fixers luttent dans l’ombre des bas-fonds.',
    entries: [
      {
        id: 'lore-neo-1',
        title: 'Néo-Paris 2188 : Strates & Pluie Acide',
        keys: ['néo-paris', 'neo-paris', 'strates', 'pluie', 'ville', 'tour', 'secteur'],
        content:
          'En 2188, Néo-Paris est scindée en strates verticales. Au sommet, les tours d’acier et de verre des mégacorporations baignent dans une atmosphère filtrée ; en bas, le Secteur 7 vit sous une pluie acide perpétuelle, éclairé par les enseignes holographiques et parcouru par les rames du Néo-Métro.',
        constant: true,
        minMessages: 0,
        scanDepth: 4,
      },
      {
        id: 'lore-neo-2',
        title: 'Le Réseau & La Glace Noire',
        keys: ['réseau', 'glace', 'netrunner', 'terminal', 'implant', 'cortex', 'datapad', 'piratage', 'pare-feu'],
        content:
          'Le cyberespace de Néo-Paris est verrouillé par des pare-feux militaires appelés « Glace Noire ». Toute intrusion détectée provoque une surcharge neurale pouvant griller le cortex du pirate si aucun coupe-circuit n’est actif.',
        constant: false,
        minMessages: 0,
        scanDepth: 4,
      },
      {
        id: 'lore-neo-3',
        title: 'OmniCorp & Le Protocole Chimère',
        keys: ['omnicorp', 'chimère', 'chimere', 'serveur', 'dossier', 'prototype', 'laboratoire', 'données'],
        content:
          'OmniCorp est la mégacorporation la plus redoutée de Néo-Paris. Ses laboratoires souterrains développent en secret le Protocole Chimère : une interface d’IA capable de réécrire les implants neuraux civils à grande échelle.',
        constant: false,
        minMessages: 0,
        scanDepth: 5,
      },
      {
        id: 'lore-neo-4',
        title: 'Le Cybercafé « Le Pixel Noyé »',
        keys: ['pixel noyé', 'cybercafé', 'comptoir', 'vitre', 'bar', 'café', 'repaire'],
        content:
          'Niché au sous-sol d’une ruelle du Secteur 7, Le Pixel Noyé sert de zone neutre aux netrunners et passeurs. Ses murs blindés au plomb bloquent les scans aériens des drones corporatistes.',
        constant: false,
        minMessages: 0,
        scanDepth: 4,
      },
      {
        id: 'lore-neo-5',
        title: 'Syndicats, Fixers & Cryptocrédits',
        keys: ['fixer', 'contrat', 'kaelen', 'syndicat', 'crédits', 'paiement', 'marché', 'dette'],
        content:
          'Dans les bas-fonds, les transactions s’effectuent en jetons de cryptocrédits non traçables. Les fixers comme Kaelen Voss garantissent les contrats mais prélèvent leur commission sur la loyauté autant que sur la prime.',
        constant: false,
        minMessages: 0,
        scanDepth: 4,
      },
      {
        id: 'lore-neo-6',
        title: 'Drones & Escouades de Sécurité OmniCorp',
        keys: ['alarme', 'drone', 'patrouille', 'sécurité', 'milice', 'sirène', 'trace', 'poursuite', 'tir'],
        content:
          'Dès qu’une anomalie réseau dépasse le seuil d’alerte, OmniCorp déploie des drones chasseurs silencieux et des escouades tactiques équipées de brouilleurs optiques dans tout le Secteur 7.',
        constant: false,
        minMessages: 2,
        scanDepth: 5,
      },
    ],
  },
];

export const initialGroups: Group[] = [
  {
    id: 'group-cyberpunk',
    name: 'Cellule Néo-Paris',
    description:
      'Aria Vex (Netrunneuse) et Kaelen Voss (Fixer) réunis pour exfiltrer le Protocole Chimère d’OmniCorp.',
    characterIds: ['char-aria', 'char-kaelen'],
    avatarUrl: '/src/assets/images/groupe_neoparis_embleme_1795007668210.jpg',
  },
];

export const defaultResponseRules = {
  length: 'equilibree' as const,
  style: 'roleplay' as const,
  language: 'Français',
  customRules: '',
  contextWindowMessages: 12,
  includeExamples: true,
  autoCompactThreshold: 14,
};

export function createDefaultStarterChats(
  personaId?: string,
  personaName?: string
): ChatSession[] {
  const activePersonaId = personaId || initialPersonas[0].id;
  const activePersonaName = personaName || initialPersonas[0].name;
  const now = Date.now();

  const starterChat: ChatSession = {
    id: 'chat-cyberpunk-operation',
    title: 'Opération Chimère — Le Pixel Noyé',
    type: 'group',
    groupId: 'group-cyberpunk',
    personaId: activePersonaId,
    worldIds: ['world-cyberpunk'],
    memorySummary: `${activePersonaName} retrouve Aria Vex et Kaelen Voss au Pixel Noyé (Secteur 7 de Néo-Paris) pour négocier et lancer l’exfiltration du Protocole Chimère depuis les serveurs d’OmniCorp.`,
    narrativeBase:
      'Récit cyberpunk sombre et tendu à Néo-Paris 2188. Ambiance nocturne pluvieuse, néons, intrusion réseau, négociation entre mercenaires et menace constante d’OmniCorp.',
    storyTheme: 'polar',
    narrator: {
      enabled: true,
      name: 'Maître de Néo-Paris',
      directives:
        'Tu es le Narrateur & Scénariste de Néo-Paris 2188. Décris l’atmosphère pluvieuse, les signaux des drones, les réactions des systèmes de sécurité d’OmniCorp et les tensions ambiantes sans jamais parler à la place du joueur ou des personnages principaux.',
      autoOrchestrate: true,
    },
    gauges: [
      {
        id: 'gauge-aria-trust',
        label: 'Confiance d’Aria',
        value: 15,
        color: 'emerald',
        description: 'Degré d’alliance et de loyauté d’Aria Vex envers le joueur.',
        positiveKeywords: ['aide', 'protège', 'partage', 'loyal', 'vérité', 'confiance', 'couvre'],
        negativeKeywords: ['trahit', 'mensonge', 'menace', 'abandonne', 'mépris'],
        thresholds: [
          {
            id: 'th-aria-70',
            atValue: 70,
            direction: 'above',
            directive:
              'Aria accorde sa pleine confiance au joueur : elle abaisse sa garde, partage ses codes d’accès personnels et révèle un secret sur OmniCorp.',
            triggerNarrator: false,
            triggered: false,
          },
        ],
      },
      {
        id: 'gauge-omnicorp-alert',
        label: 'Alerte OmniCorp',
        value: 10,
        color: 'rose',
        description: 'Niveau de détection par les pare-feux et patrouilles d’OmniCorp.',
        positiveKeywords: ['alarme', 'tir', 'explosion', 'intrusion', 'trace', 'caméra', 'drone'],
        negativeKeywords: ['efface', 'discret', 'ombre', 'camouflage', 'silence', 'brouilleur'],
        thresholds: [
          {
            id: 'th-alert-75',
            atValue: 75,
            direction: 'above',
            directive:
              'Alerte rouge ! La Glace Noire a verrouillé une trace et des drones chasseurs d’OmniCorp encerclent le secteur.',
            triggerNarrator: true,
            triggered: false,
          },
        ],
      },
      {
        id: 'gauge-kaelen-tension',
        label: 'Tension du Contrat',
        value: 12,
        color: 'copper',
        description: 'Exigence et patience de Kaelen Voss vis-à-vis de la viabilité du casse.',
        positiveKeywords: ['risque', 'trahison', 'exige', 'dette', 'erreur', 'retard'],
        negativeKeywords: ['accord', 'marché', 'crédits', 'plan', 'efficace', 'pacte'],
        thresholds: [
          {
            id: 'th-kaelen-80',
            atValue: 80,
            direction: 'above',
            directive:
              'Kaelen juge l’opération trop risquée : il menace de couper les communications et d’activer son plan d’extraction solo.',
            triggerNarrator: false,
            triggered: false,
          },
        ],
      },
    ],
    keywordCounters: [
      {
        id: 'kw-glace',
        keyword: 'glace',
        count: 0,
        linkedGaugeId: 'gauge-omnicorp-alert',
        deltaPerHit: 2,
      },
      {
        id: 'kw-omnicorp',
        keyword: 'omnicorp',
        count: 0,
        linkedGaugeId: 'gauge-omnicorp-alert',
        deltaPerHit: 1,
      },
      {
        id: 'kw-confiance',
        keyword: 'confiance',
        count: 0,
        linkedGaugeId: 'gauge-aria-trust',
        deltaPerHit: 2,
      },
    ],
    autoMemorySync: true,
    responseRules: { ...defaultResponseRules },
    messages: [
      {
        id: 'msg-init-narrator',
        role: 'assistant',
        senderName: 'Maître de Néo-Paris',
        characterId: '__narrator__',
        content:
          '*23h42 — Secteur 7, Néo-Paris. Une pluie acide tambourine contre les vitres blindées du Pixel Noyé, teintées par les reflets cyan et magenta des enseignes holographiques. Dans la pénombre saturée d’ozone et de fumée de synth-tabac, Aria Vex pianote fiévreusement sur un terminal posé sur le comptoir tandis que Kaelen Voss observe l’entrée depuis un pilier d’acier, prêt à sceller les termes du casse contre OmniCorp.*',
        timestamp: now - 3600000,
        swipes: [
          '*23h42 — Secteur 7, Néo-Paris. Une pluie acide tambourine contre les vitres blindées du Pixel Noyé, teintées par les reflets cyan et magenta des enseignes holographiques. Dans la pénombre saturée d’ozone et de fumée de synth-tabac, Aria Vex pianote fiévreusement sur un terminal posé sur le comptoir tandis que Kaelen Voss observe l’entrée depuis un pilier d’acier, prêt à sceller les termes du casse contre OmniCorp.*',
        ],
        swipeIndex: 0,
      },
      {
        id: 'msg-init-aria',
        role: 'assistant',
        senderName: 'Aria Vex',
        characterId: 'char-aria',
        content: initialCharacters[0].firstMessage,
        timestamp: now - 3540000,
        swipes: [initialCharacters[0].firstMessage],
        swipeIndex: 0,
      },
    ],
    createdAt: now - 3600000,
    updatedAt: now,
  };

  return [starterChat];
}

export function stripSecretsFromSettings(settings: ApiSettings): ApiSettings {
  const {
    githubGistToken: _legacyToken,
    githubGistId: _legacyId,
    githubAutoSync: _legacyAuto,
    lastCloudSyncAt: _legacySync,
    ...rest
  } = settings as ApiSettings & Record<string, unknown>;
  return {
    ...(rest as ApiSettings),
    openrouterKey: '',
    groqKey: '',
    nanogptKey: '',
    geminiKey: '',
  };
}

export function extractLegacyLocalKeys(): Partial<ApiSettings> {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!saved) return {};
    const parsed = JSON.parse(saved);
    const out: Partial<ApiSettings> = {};
    if (typeof parsed.openrouterKey === 'string' && parsed.openrouterKey.trim()) {
      out.openrouterKey = parsed.openrouterKey.trim();
    }
    if (typeof parsed.groqKey === 'string' && parsed.groqKey.trim()) {
      out.groqKey = parsed.groqKey.trim();
    }
    if (typeof parsed.nanogptKey === 'string' && parsed.nanogptKey.trim()) {
      out.nanogptKey = parsed.nanogptKey.trim();
    }
    if (typeof parsed.geminiKey === 'string' && parsed.geminiKey.trim()) {
      out.geminiKey = parsed.geminiKey.trim();
    }
    return out;
  } catch {
    return {};
  }
}

export const loadSettings = (): ApiSettings => {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!saved) return defaultSettings;
    return stripSecretsFromSettings({ ...defaultSettings, ...JSON.parse(saved) });
  } catch {
    return defaultSettings;
  }
};

export const saveSettings = (settings: ApiSettings) => {
  const sanitized = stripSecretsFromSettings(settings);
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(sanitized));
  } catch {
    try {
      const withoutCatalogs: ApiSettings = { ...sanitized, discoveredCatalogs: {} };
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(withoutCatalogs));
    } catch {
      // Ignore quota exceeded safely
    }
  }
};

export const hasAnyConfiguredApiKey = (
  settings: ApiSettings,
  serverKeys?: ServerKeyStatus | null
): boolean => {
  if (serverKeys) {
    if (
      serverKeys.hasOpenrouterKey ||
      serverKeys.hasGroqKey ||
      serverKeys.hasNanogptKey ||
      serverKeys.hasGeminiKey
    ) {
      return true;
    }
  }
  if (settings.openrouterKey?.trim()) return true;
  if (settings.groqKey?.trim()) return true;
  if (settings.nanogptKey?.trim()) return true;
  if (settings.geminiKey?.trim()) return true;
  return false;
};

export const loadCharacters = (): Character[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.CHARACTERS);
    return saved ? JSON.parse(saved) : initialCharacters;
  } catch {
    return initialCharacters;
  }
};

export const saveCharacters = (chars: Character[]) => {
  try {
    localStorage.setItem(STORAGE_KEYS.CHARACTERS, JSON.stringify(chars));
  } catch {
    // Ignore quota exceeded safely (server app_state holds full state)
  }
};

export const loadPersonas = (): Persona[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.PERSONAS);
    return saved ? JSON.parse(saved) : initialPersonas;
  } catch {
    return initialPersonas;
  }
};

export const savePersonas = (personas: Persona[]) => {
  try {
    localStorage.setItem(STORAGE_KEYS.PERSONAS, JSON.stringify(personas));
  } catch {
    // Ignore quota exceeded safely
  }
};

export const loadWorlds = (): WorldBook[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.WORLDS);
    return saved ? JSON.parse(saved) : initialWorlds;
  } catch {
    return initialWorlds;
  }
};

export const saveWorlds = (worlds: WorldBook[]) => {
  try {
    localStorage.setItem(STORAGE_KEYS.WORLDS, JSON.stringify(worlds));
  } catch {
    // Ignore quota exceeded safely
  }
};

export function sanitizeGroup(group: Group): Group {
  return {
    ...group,
    characterIds: Array.isArray(group.characterIds) ? group.characterIds.slice(0, 3) : [],
  };
}

export const loadGroups = (): Group[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.GROUPS);
    const parsed: Group[] = saved ? JSON.parse(saved) : initialGroups;
    return Array.isArray(parsed) ? parsed.map(sanitizeGroup) : initialGroups;
  } catch {
    return initialGroups;
  }
};

export const saveGroups = (groups: Group[]) => {
  try {
    localStorage.setItem(STORAGE_KEYS.GROUPS, JSON.stringify(groups.map(sanitizeGroup)));
  } catch {
    // Ignore quota exceeded safely
  }
};

export const loadChats = (): ChatSession[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.CHATS);
    if (saved) return JSON.parse(saved);
    return createDefaultStarterChats();
  } catch {
    return createDefaultStarterChats();
  }
};

export const saveChats = (chats: ChatSession[]) => {
  try {
    localStorage.setItem(STORAGE_KEYS.CHATS, JSON.stringify(chats));
  } catch {
    // Ignore quota exceeded safely
  }
};

export const loadGallery = (): GalleryItem[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.GALLERY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
};

export const saveGallery = (gallery: GalleryItem[]) => {
  try {
    localStorage.setItem(STORAGE_KEYS.GALLERY, JSON.stringify(gallery));
  } catch {
    // Ignore quota exceeded safely
  }
};

export const resetAllLocalData = () => {
  Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key));
};

export const resetScenarioLocalData = () => {
  localStorage.removeItem(STORAGE_KEYS.CHARACTERS);
  localStorage.removeItem(STORAGE_KEYS.WORLDS);
  localStorage.removeItem(STORAGE_KEYS.GROUPS);
  localStorage.removeItem(STORAGE_KEYS.CHATS);
  localStorage.removeItem(STORAGE_KEYS.GALLERY);
};
