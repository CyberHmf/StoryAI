export type ModelProvider = 'openrouter' | 'groq' | 'nanogpt' | 'gemini';
export type ImageProvider = 'gemini' | 'nanogpt' | 'openrouter';
export type CharacterColorTheme = 'amber' | 'sky' | 'emerald' | 'violet' | 'rose' | 'copper';
export type StoryThemeId =
  | 'studio'
  | 'dark_world'
  | 'sensualite'
  | 'fantastique'
  | 'historique'
  | 'polar';

export interface ModelCapabilities {
  tools: boolean;
  vision: boolean;
  thinking: boolean;
}

export type ModelPricingTier = 'subscription' | 'free' | 'paid';

export interface DiscoveredTextModel {
  id: string;
  name: string;
  provider: ModelProvider;
  contextLength?: number;
  capabilities: ModelCapabilities;
  pricingTier: ModelPricingTier;
  priceNote: string;
}

export interface DiscoveredImageModel {
  id: string;
  name: string;
  provider: ImageProvider;
  supportsImageInput: boolean; // Accepte des portraits/images en entrée en plus du prompt
  maxReferenceImages: number;
  pricingTier: ModelPricingTier;
  priceNote: string;
  description?: string;
}

export interface ProviderCatalogCache {
  valid: boolean;
  checkedAt: number;
  balanceNote?: string;
  error?: string;
  textModels: DiscoveredTextModel[];
  imageModels: DiscoveredImageModel[];
}

export interface ServerKeyStatus {
  hasOpenrouterKey: boolean;
  hasGroqKey: boolean;
  hasNanogptKey: boolean;
  hasGeminiKey: boolean;
}

export interface ApiSettings {
  provider: ModelProvider;
  openrouterKey: string;
  openrouterModel: string;
  openrouterImageModel?: string;
  groqKey: string;
  groqModel: string;
  nanogptKey: string;
  nanogptModel: string;
  nanogptImageModel: string;
  geminiKey?: string;
  geminiModel: string;
  geminiImageModel?: string;
  // Tâche secondaire : Mémoire statique & Analyse de scène
  analysisProvider?: ModelProvider;
  analysisModel?: string;
  imageProvider: ImageProvider;
  discoveredCatalogs?: Partial<Record<ModelProvider, ProviderCatalogCache>>;
  onboardingCompleted: boolean;
  temperature: number;
  maxTokens: number;
}

export interface Character {
  id: string;
  name: string;
  shortDescription: string;
  personality: string; // Instructions système style JanitorAI (apparence, caractère, histoire, ton)
  visualTraits: string; // Traits visuels persistants pour la génération de scènes
  firstMessage: string;
  exampleDialogues: string;
  avatarUrl: string;
  tags: string[];
  accentColor?: CharacterColorTheme;
  createdAt: number;
}

export interface Persona {
  id: string;
  name: string;
  description: string; // Résumé général / compatibilité
  physicalDescription?: string; // Apparence physique détaillée
  personalityTraits?: string; // Caractère, tempérament, attitude
  personalHistory?: string; // Histoire personnelle / passé
  startPosition?: string; // Situation ou position de départ
  endPosition?: string; // Position finale visée / objectif narratif
  portraitMoodPrompt?: string; // Indication libre d'ambiance / fond pour le portrait
  scenario: string; // Situation ou rôle initial (synchronisé avec startPosition)
  avatarUrl: string;
  accentColor?: CharacterColorTheme;
}

export interface LoreEntry {
  id: string;
  title: string;
  keys: string[]; // Mots-clés déclencheurs
  content: string;
  constant: boolean; // Toujours injecté si vrai
  minMessages: number; // Nombre minimal de messages dans le chat avant activation
  scanDepth: number; // Nombre de derniers messages analysés pour les mots-clés
}

export interface WorldBook {
  id: string;
  name: string;
  description: string;
  entries: LoreEntry[];
}

export interface Group {
  id: string;
  name: string;
  description: string;
  characterIds: string[]; // Max 3 personnages
  avatarUrl: string;
}

export type ResponseLength = 'courte' | 'equilibree' | 'detaillee';
export type ResponseStyle = 'roleplay' | 'roman' | 'dialogue_direct';

export interface ChatResponseRules {
  length: ResponseLength;
  style: ResponseStyle;
  language: string;
  customRules: string;
  contextWindowMessages: number; // Fenêtre glissante stricte pour maîtriser les tokens
  includeExamples: boolean;
  autoCompactThreshold: number; // Seuil indicatif pour suggérer le compactage mémoire
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  senderName: string;
  characterId?: string;
  content: string;
  timestamp: number;
  imageUrl?: string;
  imagePrompt?: string;
  imageTags?: string[];
  swipes?: string[];
  swipeIndex?: number;
}

export interface NarratorConfig {
  enabled: boolean;
  name: string;
  directives: string;
  autoOrchestrate: boolean;
}

export interface GaugeThreshold {
  id: string;
  atValue: number; // Seuil (0 à 100)
  direction: 'above' | 'below'; // Déclenché quand valeur >= atValue ou <= atValue
  directive: string; // Événement ou instruction spéciale débloquée
  triggerNarrator?: boolean; // Si vrai, fait réagir le Narrateur au franchissement
  triggered?: boolean; // Mémorise si le palier est actuellement franchi
}

export interface StoryGauge {
  id: string;
  label: string;
  value: number; // 0 à 100
  color: CharacterColorTheme;
  description?: string;
  positiveKeywords?: string[];
  negativeKeywords?: string[];
  lastReason?: string;
  thresholds?: GaugeThreshold[];
}

export interface KeywordCounter {
  id: string;
  keyword: string;
  count: number;
  linkedGaugeId?: string;
  deltaPerHit?: number;
}

export type SecretRoomVisibility = 'private' | 'narrator';

export interface SecretRoom {
  characterId: string;
  visibility: SecretRoomVisibility;
  messages: ChatMessage[];
  memorySummary: string;
  lastSummarizedCount?: number;
  updatedAt: number;
}

export type RelationSentiment = 'ally' | 'romantic' | 'tension' | 'secret' | 'neutral';

export interface CharacterLiveState {
  characterId: string;
  attitudeTowardUser: string;
  affinityScore: number; // -100 (hostile) à +100 (dévoué)
  currentMood: string;
  location: string;
  discoveredSecrets: string[];
  inventory: string[];
  updatedAt: number;
}

export interface CharacterRelationEdge {
  id: string;
  fromId: string; // characterId ou '__user__'
  toId: string; // characterId ou '__user__'
  label: string;
  sentiment: RelationSentiment;
  strength: number; // 1 à 5
}

export interface ChatSession {
  id: string;
  title: string;
  type: 'solo' | 'group';
  characterId?: string;
  groupId?: string;
  personaId: string;
  worldIds: string[];
  messages: ChatMessage[];
  secretRooms?: Record<string, SecretRoom>; // Apartés privés par personnage (jusqu'à 3)
  characterStates?: Record<string, CharacterLiveState>; // Fiche d'état en direct par personnage
  relationshipLinks?: CharacterRelationEdge[]; // Liens du graphe relationnel
  memorySummary: string; // Mémoire statique à moyen terme
  narrativeBase: string; // Base narrative stricte de l'histoire
  storyTheme?: StoryThemeId; // Thème visuel complet du salon
  narrator?: NarratorConfig; // Narrateur / Scénariste dédié à cette histoire
  gauges?: StoryGauge[]; // Jauges dynamiques (Relation, Attirance, Possession, Tension...)
  keywordCounters?: KeywordCounter[]; // Compteurs de mots-clés automatiques
  autoMemorySync?: boolean; // Mise à jour auto mémoire + jauges par paliers
  responseRules: ChatResponseRules;
  exampleDialoguesOverride?: string;
  createdAt: number;
  updatedAt: number;
}

export interface GalleryItem {
  id: string;
  url: string;
  prompt: string;
  tags: string[];
  characterNames: string[];
  createdAt: number;
}

export interface ContextTokenBreakdown {
  characterTokens: number;
  personaTokens: number;
  memoryAndBaseTokens: number;
  loreTokens: number;
  historyTokens: number;
  totalTokens: number;
  activeLoreTitles: string[];
  includedMessagesCount: number;
}

export interface CharacterCreationBrief {
  name: string;
  physicalBrief: string;
  personalityBrief: string;
}

export interface SuggestedPersonaDraft {
  name: string;
  physicalDescription: string;
  personalityTraits: string;
  personalHistory: string;
  startPosition: string;
  endPosition: string;
  avatarUrl?: string;
  portraitMoodPrompt?: string;
}

export interface GeneratedScenarioDraft {
  scenarioPitch: string;
  world: WorldBook;
  storyTheme: StoryThemeId;
  narrativeBase: string;
  narrator: NarratorConfig;
  characters: Character[];
  groupName: string;
  groupDescription: string;
  salonTitle: string;
  memorySummary: string;
  gauges: StoryGauge[];
  suggestedPersonaStart: string;
  suggestedPersonaEnd: string;
  suggestedPersona?: SuggestedPersonaDraft;
}

