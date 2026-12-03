import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiSettings,
  DiscoveredImageModel,
  DiscoveredTextModel,
  ImageProvider,
  ModelProvider,
  ProviderCatalogCache,
  ServerKeyStatus,
} from '../types';
import {
  AlertCircle,
  Brain,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Key,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';

interface ProviderModelPickerProps {
  settings: ApiSettings;
  onChange: (updater: (prev: ApiSettings) => ApiSettings) => void;
  serverKeyStatus: ServerKeyStatus;
  onServerKeyStatusChange: (next: ServerKeyStatus) => void;
  mode: 'llm' | 'image';
}

type LlmFilter = 'all' | 'tools' | 'vision' | 'thinking' | 'included';
type ImageFilter = 'all' | 'included' | 'persistence';

function formatContext(ctx?: number): string {
  if (!ctx) return '';
  if (ctx >= 1000000) return `${(ctx / 1000000).toFixed(1).replace('.0', '')}M ctx`;
  if (ctx >= 1000) return `${Math.round(ctx / 1000)}k ctx`;
  return `${ctx} ctx`;
}

function getProviderKey(settings: ApiSettings, provider: ModelProvider): string {
  if (provider === 'openrouter') return settings.openrouterKey || '';
  if (provider === 'groq') return settings.groqKey || '';
  if (provider === 'nanogpt') return settings.nanogptKey || '';
  return settings.geminiKey || '';
}

function hasServerProviderKey(status: ServerKeyStatus, provider: ModelProvider): boolean {
  if (provider === 'openrouter') return status.hasOpenrouterKey;
  if (provider === 'groq') return status.hasGroqKey;
  if (provider === 'nanogpt') return status.hasNanogptKey;
  return status.hasGeminiKey;
}

function getSelectedTextModel(settings: ApiSettings, provider: ModelProvider): string {
  if (provider === 'openrouter') return settings.openrouterModel;
  if (provider === 'groq') return settings.groqModel;
  if (provider === 'nanogpt') return settings.nanogptModel;
  return settings.geminiModel;
}

function setSelectedTextModel(
  prev: ApiSettings,
  provider: ModelProvider,
  modelId: string
): ApiSettings {
  if (provider === 'openrouter') return { ...prev, openrouterModel: modelId };
  if (provider === 'groq') return { ...prev, groqModel: modelId };
  if (provider === 'nanogpt') return { ...prev, nanogptModel: modelId };
  return { ...prev, geminiModel: modelId };
}

function getSelectedImageModel(settings: ApiSettings, provider: ImageProvider): string {
  if (provider === 'nanogpt') return settings.nanogptImageModel;
  if (provider === 'openrouter') return settings.openrouterImageModel || '';
  return settings.geminiImageModel || 'gemini-3.1-flash-lite-image';
}

function setSelectedImageModel(
  prev: ApiSettings,
  provider: ImageProvider,
  modelId: string
): ApiSettings {
  if (provider === 'nanogpt') return { ...prev, nanogptImageModel: modelId };
  if (provider === 'openrouter') return { ...prev, openrouterImageModel: modelId };
  return { ...prev, geminiImageModel: modelId };
}

const FALLBACK_GEMINI_TEXT: DiscoveredTextModel[] = [
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen (Flash)',
    provider: 'gemini',
    contextLength: 1000000,
    capabilities: { tools: true, vision: true, thinking: true },
    pricingTier: 'free',
    priceNote: 'Standard · Rapide',
  },
  {
    id: 'gemini-4-argon',
    name: 'Gemini 4 Argon (Pro)',
    provider: 'gemini',
    contextLength: 1000000,
    capabilities: { tools: true, vision: true, thinking: true },
    pricingTier: 'paid',
    priceNote: 'Clé payante · Narration avancée',
  },
  {
    id: 'gemini-4-carbon',
    name: 'Gemini 4 Carbon (Raisonnement profond)',
    provider: 'gemini',
    contextLength: 1000000,
    capabilities: { tools: true, vision: true, thinking: true },
    pricingTier: 'paid',
    priceNote: 'Clé payante · Thinking avancé',
  },
  {
    id: 'gemini-3.1-flash-lite',
    name: 'Gemini 3.1 Flash Lite',
    provider: 'gemini',
    contextLength: 1000000,
    capabilities: { tools: true, vision: true, thinking: false },
    pricingTier: 'free',
    priceNote: 'Économique · Très rapide',
  },
];

const FALLBACK_GEMINI_IMAGES: DiscoveredImageModel[] = [
  {
    id: 'gemini-3.1-flash-lite-image',
    name: 'Gemini 3.1 Flash Lite Image (Nano Banana)',
    provider: 'gemini',
    supportsImageInput: true,
    maxReferenceImages: 3,
    pricingTier: 'paid',
    priceNote: 'Clé Gemini · Rapide & Multimodal',
    description: 'Accepte jusqu’à 3 portraits de référence en entrée + prompt.',
  },
  {
    id: 'gemini-nano-banana-2.1',
    name: 'Gemini Nano Banana 2.1',
    provider: 'gemini',
    supportsImageInput: true,
    maxReferenceImages: 3,
    pricingTier: 'paid',
    priceNote: 'Clé Gemini · Haute résolution',
    description: 'Haute fidélité avec persévérance jusqu’à 3 portraits.',
  },
  {
    id: 'gemini-3-pro-image',
    name: 'Gemini 3 Pro Image',
    provider: 'gemini',
    supportsImageInput: true,
    maxReferenceImages: 3,
    pricingTier: 'paid',
    priceNote: 'Clé Gemini · Qualité Studio',
    description: 'Rendu éditorial avancé avec respect des références.',
  },
];

export const ProviderModelPicker: React.FC<ProviderModelPickerProps> = ({
  settings,
  onChange,
  serverKeyStatus,
  onServerKeyStatusChange,
  mode,
}) => {
  const [loadingMap, setLoadingMap] = useState<Partial<Record<ModelProvider, boolean>>>({});
  const [showKeyMap, setShowKeyMap] = useState<Partial<Record<ModelProvider, boolean>>>({});
  const [llmTab, setLlmTab] = useState<'roleplay' | 'analysis'>('roleplay');
  const [llmSearch, setLlmSearch] = useState('');
  const [llmFilter, setLlmFilter] = useState<LlmFilter>('all');
  const [imgSearch, setImgSearch] = useState('');
  const [imgFilter, setImgFilter] = useState<ImageFilter>('all');

  const lastTestedKeyRef = useRef<Partial<Record<ModelProvider, string>>>({});
  const debounceRefs = useRef<Partial<Record<ModelProvider, ReturnType<typeof setTimeout>>>>({});

  const catalogs = settings.discoveredCatalogs || {};

  const persistKeyToVault = async (provider: ModelProvider, keyVal: string) => {
    const trimmed = keyVal.trim();
    if (!trimmed) return;
    const fieldName =
      provider === 'openrouter'
        ? 'openrouterKey'
        : provider === 'groq'
        ? 'groqKey'
        : provider === 'nanogpt'
        ? 'nanogptKey'
        : 'geminiKey';
    try {
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [fieldName]: trimmed }),
      });
      if (res.ok) {
        const nextStatus = await res.json();
        onServerKeyStatusChange({
          hasOpenrouterKey: Boolean(nextStatus.hasOpenrouterKey),
          hasGroqKey: Boolean(nextStatus.hasGroqKey),
          hasNanogptKey: Boolean(nextStatus.hasNanogptKey),
          hasGeminiKey: Boolean(nextStatus.hasGeminiKey),
        });
      }
    } catch {
      // Silencieux si hors ligne
    }
  };

  const deleteServerKey = async (provider: ModelProvider) => {
    try {
      const res = await fetch(`/api/keys/${provider}`, { method: 'DELETE' });
      if (res.ok) {
        const nextStatus = await res.json();
        onServerKeyStatusChange({
          hasOpenrouterKey: Boolean(nextStatus.hasOpenrouterKey),
          hasGroqKey: Boolean(nextStatus.hasGroqKey),
          hasNanogptKey: Boolean(nextStatus.hasNanogptKey),
          hasGeminiKey: Boolean(nextStatus.hasGeminiKey),
        });
      }
    } catch {
      // ignore
    }
    const keyField =
      provider === 'openrouter'
        ? 'openrouterKey'
        : provider === 'groq'
        ? 'groqKey'
        : provider === 'nanogpt'
        ? 'nanogptKey'
        : 'geminiKey';
    lastTestedKeyRef.current[provider] = '';
    onChange((prev) => {
      const nextCats = { ...(prev.discoveredCatalogs || {}) };
      delete nextCats[provider];
      return {
        ...prev,
        [keyField]: '',
        discoveredCatalogs: nextCats,
      };
    });
  };

  const fetchProviderCatalog = async (provider: ModelProvider, keyOverride?: string) => {
    const keyToUse =
      keyOverride !== undefined ? keyOverride : getProviderKey(settings, provider);
    const trimmed = keyToUse.trim();
    const hasVaultKey = hasServerProviderKey(serverKeyStatus, provider);

    if (trimmed.length < 8 && !hasVaultKey) {
      return;
    }

    setLoadingMap((prev) => ({ ...prev, [provider]: true }));
    try {
      const res = await fetch('/api/provider/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          apiKey: trimmed || undefined,
        }),
      });
      const data = await res.json();

      const cacheEntry: ProviderCatalogCache = {
        valid: Boolean(res.ok && data.valid),
        checkedAt: Date.now(),
        balanceNote: data.balanceNote,
        error: !res.ok || !data.valid ? data.error || 'Clé refusée.' : undefined,
        textModels: Array.isArray(data.textModels) ? data.textModels : [],
        imageModels: Array.isArray(data.imageModels) ? data.imageModels : [],
      };

      lastTestedKeyRef.current[provider] = trimmed || '__server__';

      if (cacheEntry.valid && trimmed) {
        await persistKeyToVault(provider, trimmed);
      }

      onChange((prev) => {
        let updated: ApiSettings = {
          ...prev,
          discoveredCatalogs: {
            ...(prev.discoveredCatalogs || {}),
            [provider]: cacheEntry,
          },
        };

        if (cacheEntry.valid && cacheEntry.textModels.length > 0) {
          const currentTxt = getSelectedTextModel(updated, provider);
          const exists = cacheEntry.textModels.some((m) => m.id === currentTxt);
          if (!currentTxt || (!exists && provider === 'nanogpt')) {
            const preferred =
              cacheEntry.textModels.find((m) => m.pricingTier === 'subscription') ||
              cacheEntry.textModels[0];
            if (!currentTxt) {
              updated = setSelectedTextModel(updated, provider, preferred.id);
            }
          }
        }

        if (cacheEntry.valid && cacheEntry.imageModels.length > 0 && provider !== 'groq') {
          const imgProv = provider as ImageProvider;
          const currentImg = getSelectedImageModel(updated, imgProv);
          if (!currentImg) {
            const preferredImg =
              cacheEntry.imageModels.find((m) => m.pricingTier === 'subscription') ||
              cacheEntry.imageModels[0];
            updated = setSelectedImageModel(updated, imgProv, preferredImg.id);
          }
        }
        return updated;
      });
    } catch (err: any) {
      onChange((prev) => ({
        ...prev,
        discoveredCatalogs: {
          ...(prev.discoveredCatalogs || {}),
          [provider]: {
            valid: false,
            checkedAt: Date.now(),
            error: err.message || 'Erreur réseau lors du test de la clé.',
            textModels: [],
            imageModels: [],
          },
        },
      }));
    } finally {
      setLoadingMap((prev) => ({ ...prev, [provider]: false }));
    }
  };

  // Auto-test avec debounce dès la saisie d'une clé API (OpenRouter, Groq, NanoGPT, Gemini)
  useEffect(() => {
    const providersToWatch: ModelProvider[] = ['openrouter', 'groq', 'nanogpt', 'gemini'];
    for (const prov of providersToWatch) {
      const currentKey = getProviderKey(settings, prov).trim();
      const hasVaultKey = hasServerProviderKey(serverKeyStatus, prov);
      const existingCache = catalogs[prov];

      if (!currentKey) {
        if (hasVaultKey && !existingCache) {
          fetchProviderCatalog(prov, '');
        }
        if (!hasVaultKey && existingCache) {
          onChange((prev) => {
            const nextCats = { ...(prev.discoveredCatalogs || {}) };
            delete nextCats[prov];
            return { ...prev, discoveredCatalogs: nextCats };
          });
        }
        if (!hasVaultKey) {
          lastTestedKeyRef.current[prov] = '';
        }
        continue;
      }

      if (currentKey.length >= 10 && lastTestedKeyRef.current[prov] !== currentKey) {
        const isStale = !existingCache || Date.now() - existingCache.checkedAt > 60000;
        if (existingCache && lastTestedKeyRef.current[prov] === undefined && !isStale) {
          lastTestedKeyRef.current[prov] = currentKey;
          continue;
        }
        if (debounceRefs.current[prov]) {
          clearTimeout(debounceRefs.current[prov]);
        }
        debounceRefs.current[prov] = setTimeout(() => {
          fetchProviderCatalog(prov, currentKey);
        }, existingCache ? 200 : 650);
      }
    }

    return () => {
      Object.values(debounceRefs.current).forEach((t) => t && clearTimeout(t));
    };
  }, [
    settings.openrouterKey,
    settings.groqKey,
    settings.nanogptKey,
    settings.geminiKey,
    serverKeyStatus.hasOpenrouterKey,
    serverKeyStatus.hasGroqKey,
    serverKeyStatus.hasNanogptKey,
    serverKeyStatus.hasGeminiKey,
  ]);

  // En mode image, si le fournisseur sélectionné a une clé (locale ou serveur) mais pas encore de catalogue, le charger
  useEffect(() => {
    if (mode !== 'image') return;
    const prov = settings.imageProvider;
    const key = getProviderKey(settings, prov).trim();
    const hasVaultKey = hasServerProviderKey(serverKeyStatus, prov);
    if ((key.length >= 10 || hasVaultKey) && !catalogs[prov]) {
      fetchProviderCatalog(prov, key);
    }
  }, [mode, settings.imageProvider, serverKeyStatus]);

  const activeTaskProvider: ModelProvider =
    llmTab === 'roleplay'
      ? settings.provider
      : settings.analysisProvider || settings.provider;

  const activeTaskModelId: string =
    llmTab === 'roleplay'
      ? getSelectedTextModel(settings, activeTaskProvider)
      : settings.analysisModel || getSelectedTextModel(settings, activeTaskProvider);

  const allTextModelsForProvider = useMemo(() => {
    const cached = catalogs[activeTaskProvider]?.textModels || [];
    return cached.length > 0
      ? cached
      : activeTaskProvider === 'gemini'
      ? FALLBACK_GEMINI_TEXT
      : [];
  }, [catalogs, activeTaskProvider]);

  const activeTextModels = useMemo(() => {
    const tokens = llmSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return allTextModelsForProvider.filter((m) => {
      if (tokens.length > 0) {
        const haystack = `${m.id} ${m.name}`.toLowerCase();
        if (!tokens.every((tok) => haystack.includes(tok))) return false;
      }
      if (llmFilter === 'tools' && !m.capabilities.tools) return false;
      if (llmFilter === 'vision' && !m.capabilities.vision) return false;
      if (llmFilter === 'thinking' && !m.capabilities.thinking) return false;
      if (llmFilter === 'included' && m.pricingTier === 'paid') return false;
      return true;
    });
  }, [allTextModelsForProvider, llmSearch, llmFilter]);

  const allImageModelsForProvider = useMemo(() => {
    const prov = settings.imageProvider;
    const cached = catalogs[prov]?.imageModels || [];
    return cached.length > 0 ? cached : prov === 'gemini' ? FALLBACK_GEMINI_IMAGES : [];
  }, [catalogs, settings.imageProvider]);

  const activeImageModels = useMemo(() => {
    const tokens = imgSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return allImageModelsForProvider.filter((m) => {
      if (tokens.length > 0) {
        const haystack = `${m.id} ${m.name} ${m.description || ''}`.toLowerCase();
        if (!tokens.every((tok) => haystack.includes(tok))) return false;
      }
      if (imgFilter === 'included' && m.pricingTier === 'paid') return false;
      if (imgFilter === 'persistence' && !m.supportsImageInput) return false;
      return true;
    });
  }, [allImageModelsForProvider, imgSearch, imgFilter]);

  const renderProviderStatus = (prov: ModelProvider) => {
    const isLoading = Boolean(loadingMap[prov]);
    const cache = catalogs[prov];
    const hasLocalKey = getProviderKey(settings, prov).trim().length > 0;
    const hasVaultKey = hasServerProviderKey(serverKeyStatus, prov);

    if (isLoading) {
      return (
        <span className="flex items-center gap-1.5 text-[11px] text-slate-300">
          <Loader2 className="w-3.5 h-3.5 animate-spin story-accent-text shrink-0" />
          <span>Vérification et récupération des modèles...</span>
        </span>
      );
    }
    if (!hasLocalKey && !hasVaultKey) {
      return <span className="text-[11px] text-slate-500">Aucune clé enregistrée</span>;
    }
    if (cache?.valid) {
      return (
        <span className="flex items-center gap-1.5 text-[11px] text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {cache.balanceNote || 'Clé valide'} · {cache.textModels.length} LLM
            {cache.imageModels.length > 0 ? ` · ${cache.imageModels.length} Image` : ''}
          </span>
        </span>
      );
    }
    if (cache && !cache.valid) {
      return (
        <span className="flex items-center gap-1.5 text-[11px] text-rose-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{cache.error || 'Clé invalide'}</span>
        </span>
      );
    }
    if (hasVaultKey) {
      return (
        <span className="flex items-center gap-1.5 text-[11px] text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Clé enregistrée côté serveur</span>
        </span>
      );
    }
    return (
      <span className="text-[11px] text-slate-400">Saisissez au moins 10 caractères pour tester</span>
    );
  };

  if (mode === 'llm') {
    const providerCards: {
      id: ModelProvider;
      title: string;
      placeholder: string;
      keyField: 'openrouterKey' | 'groqKey' | 'nanogptKey' | 'geminiKey';
      subtitle: string;
    }[] = [
      {
        id: 'openrouter',
        title: 'OpenRouter',
        keyField: 'openrouterKey',
        placeholder: 'sk-or-v1-...',
        subtitle: 'Claude, DeepSeek, Mistral, modèles gratuits',
      },
      {
        id: 'groq',
        title: 'Groq',
        keyField: 'groqKey',
        placeholder: 'gsk_...',
        subtitle: 'Llama, Qwen, DeepSeek ultra-rapides',
      },
      {
        id: 'nanogpt',
        title: 'NanoGPT',
        keyField: 'nanogptKey',
        placeholder: 'Clé API NanoGPT...',
        subtitle: 'Modèles Abo Pro 12$ & Pay-per-use',
      },
      {
        id: 'gemini',
        title: 'Gemini',
        keyField: 'geminiKey',
        placeholder: 'AIza...',
        subtitle: 'Hydrogen, Argon, Carbon, Nano Banana',
      },
    ];

    return (
      <div className="space-y-6">
        {/* 1. Cartes de saisie des clés avec test, stockage coffre serveur & découverte automatiques */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              1. Vos clés API (coffre serveur protégé · zéro clé dans le navigateur)
            </h3>
            <span className="text-[11px] text-slate-400">
              Les mêmes clés alimenteront la configuration Images à l’étape suivante
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {providerCards.map((card) => {
              const cache = catalogs[card.id];
              const isValid = Boolean(cache?.valid);
              const isError = Boolean(cache && !cache.valid);
              const showSecret = Boolean(showKeyMap[card.id]);
              const hasVaultKey = hasServerProviderKey(serverKeyStatus, card.id);
              const typedVal = settings[card.keyField] || '';

              return (
                <div
                  key={card.id}
                  className={`rounded-xl border p-4 space-y-2.5 transition-colors ${
                    isValid || hasVaultKey
                      ? 'bg-emerald-950/15 border-emerald-700/50'
                      : isError
                      ? 'bg-rose-950/20 border-rose-700/60'
                      : 'story-surface'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white flex items-center gap-1.5">
                        <Key className="w-3.5 h-3.5 story-accent-text" />
                        <span>{card.title}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">{card.subtitle}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {hasVaultKey && (
                        <button
                          type="button"
                          onClick={() => deleteServerKey(card.id)}
                          title={`Supprimer la clé ${card.title} du serveur`}
                          className="p-1.5 bg-rose-950/40 hover:bg-rose-900/60 border border-rose-800/50 text-rose-300 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={Boolean(loadingMap[card.id])}
                        onClick={() => fetchProviderCatalog(card.id)}
                        className="px-2.5 py-1 bg-black/40 border story-border hover:brightness-125 text-slate-200 rounded-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${loadingMap[card.id] ? 'animate-spin' : ''}`}
                        />
                        <span>Tester</span>
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <input
                      type={showSecret ? 'text' : 'password'}
                      value={typedVal}
                      onChange={(e) => {
                        const val = e.target.value;
                        onChange((prev) => ({ ...prev, [card.keyField]: val }));
                      }}
                      placeholder={
                        hasVaultKey && !typedVal
                          ? '•••••••••••• (clé enregistrée sur le serveur)'
                          : card.placeholder
                      }
                      className="w-full bg-black/45 border story-border rounded-lg pl-3 pr-9 py-2 text-xs text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowKeyMap((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                      }
                      aria-label="Afficher ou masquer la clé"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div className="pt-0.5">{renderProviderStatus(card.id)}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. Pré-conditions et attribution des LLM par tâche */}
        <div className="story-surface border rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b story-border pb-3.5">
            <div>
              <h3 className="text-sm font-bold text-white">
                2. Attribution des modèles LLM par tâche (avec capacités)
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Vérifiez les pré-conditions : Outils, Vision, Raisonnement (Thinking) et tarification.
              </p>
            </div>

            <div className="flex items-center p-0.5 bg-black/40 border story-border rounded-lg text-xs shrink-0">
              <button
                type="button"
                onClick={() => setLlmTab('roleplay')}
                className={`px-3 py-1.5 rounded-md whitespace-nowrap cursor-pointer ${
                  llmTab === 'roleplay'
                    ? 'story-accent-btn font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Roleplay & Narration
              </button>
              <button
                type="button"
                onClick={() => setLlmTab('analysis')}
                className={`px-3 py-1.5 rounded-md whitespace-nowrap cursor-pointer ${
                  llmTab === 'analysis'
                    ? 'story-accent-btn font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Mémoire & Analyse scène
              </button>
            </div>
          </div>

          {/* Sélecteur du fournisseur pour cette tâche */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-400 mr-1">Fournisseur :</span>
              {(['openrouter', 'groq', 'nanogpt', 'gemini'] as ModelProvider[]).map((prov) => {
                const selected = activeTaskProvider === prov;
                const count = catalogs[prov]?.textModels.length || 0;
                return (
                  <button
                    key={prov}
                    type="button"
                    onClick={() =>
                      onChange((prev) =>
                        llmTab === 'roleplay'
                          ? { ...prev, provider: prov }
                          : {
                              ...prev,
                              analysisProvider: prov,
                              analysisModel: getSelectedTextModel(prev, prov),
                            }
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
                      selected
                        ? 'story-accent-soft'
                        : 'bg-black/30 story-border text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {prov === 'openrouter'
                      ? 'OpenRouter'
                      : prov === 'groq'
                      ? 'Groq'
                      : prov === 'nanogpt'
                      ? 'NanoGPT'
                      : 'Gemini'}
                    {count > 0 ? ` (${count})` : ''}
                  </button>
                );
              })}
            </div>

            {llmTab === 'analysis' && (
              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    analysisProvider: prev.provider,
                    analysisModel: getSelectedTextModel(prev, prev.provider),
                  }))
                }
                className="text-[11px] story-accent-text hover:underline cursor-pointer"
              >
                Aligner sur le modèle Roleplay
              </button>
            )}
          </div>

          {/* Barre de recherche & filtres par capacité */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={llmSearch}
                onChange={(e) => setLlmSearch(e.target.value)}
                placeholder="Filtrer par nom de modèle (ex: claude, deepseek, llama, gemini)..."
                className="w-full bg-black/40 border story-border rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {(
                [
                  { id: 'all', label: 'Tous' },
                  { id: 'tools', label: 'Outils' },
                  { id: 'vision', label: 'Vision' },
                  { id: 'thinking', label: 'Thinking' },
                  { id: 'included', label: 'Abo / Gratuit' },
                ] as { id: LlmFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLlmFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg border whitespace-nowrap cursor-pointer ${
                    llmFilter === f.id
                      ? 'story-accent-soft font-semibold'
                      : 'bg-black/30 story-border text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Liste des LLM découverts avec leurs capacités */}
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>
              {activeTextModels.length} affiché(s) sur {allTextModelsForProvider.length} modèle(s)
              {allTextModelsForProvider.some((m) => m.pricingTier === 'subscription') &&
                ` · ${
                  allTextModelsForProvider.filter((m) => m.pricingTier === 'subscription').length
                } inclus dans l’abonnement`}
            </span>
            {llmSearch && (
              <button
                type="button"
                onClick={() => setLlmSearch('')}
                className="story-accent-text hover:underline cursor-pointer"
              >
                Effacer la recherche
              </button>
            )}
          </div>

          {activeTextModels.length > 0 ? (
            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {activeTextModels.map((m) => {
                const isSelected = activeTaskModelId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onChange((prev) =>
                        llmTab === 'roleplay'
                          ? setSelectedTextModel(prev, activeTaskProvider, m.id)
                          : { ...prev, analysisProvider: activeTaskProvider, analysisModel: m.id }
                      )
                    }
                    className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'story-accent-soft'
                        : 'bg-black/30 story-border hover:bg-black/50 text-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {isSelected && <Check className="w-3.5 h-3.5 story-accent-text shrink-0" />}
                        <span className="text-xs font-semibold text-white truncate">{m.name}</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                        {m.id}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[10px] shrink-0">
                      {m.capabilities.tools && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/40 border story-border text-sky-300">
                          <Wrench className="w-2.5 h-2.5" /> Outils
                        </span>
                      )}
                      {m.capabilities.vision && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/40 border story-border text-emerald-300">
                          <Eye className="w-2.5 h-2.5" /> Vision
                        </span>
                      )}
                      {m.capabilities.thinking && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/40 border story-border text-violet-300">
                          <Brain className="w-2.5 h-2.5" /> Thinking
                        </span>
                      )}
                      {m.contextLength && (
                        <span className="font-mono-tabular text-slate-400">
                          {formatContext(m.contextLength)}
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded font-medium ${
                          m.pricingTier === 'subscription' || m.pricingTier === 'free'
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/60'
                            : 'bg-amber-950/50 text-amber-300 border border-amber-800/60'
                        }`}
                      >
                        {m.priceNote}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="bg-black/30 border story-border rounded-lg p-4 text-xs text-slate-400">
              {loadingMap[activeTaskProvider]
                ? 'Chargement des modèles du fournisseur...'
                : 'Renseignez une clé API valide ci-dessus pour lister automatiquement les modèles avec leurs capacités (Outils, Vision, Thinking), ou saisissez un ID manuellement ci-dessous.'}
            </div>
          )}

          {/* Saisie manuelle / modèle sélectionné actuel */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t story-border">
            <label className="text-[11px] font-medium text-slate-300 whitespace-nowrap">
              {llmTab === 'roleplay'
                ? 'Modèle Roleplay sélectionné :'
                : 'Modèle Mémoire & Analyse sélectionné :'}
            </label>
            <input
              type="text"
              value={activeTaskModelId}
              onChange={(e) => {
                const val = e.target.value;
                onChange((prev) =>
                  llmTab === 'roleplay'
                    ? setSelectedTextModel(prev, activeTaskProvider, val)
                    : { ...prev, analysisProvider: activeTaskProvider, analysisModel: val }
                );
              }}
              placeholder="ID exact du modèle..."
              className="flex-1 bg-black/45 border story-border rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none"
            />
          </div>
        </div>
      </div>
    );
  }

  // MODE IMAGE (Phase 2 strictement séparée)
  const currentImgProvider = settings.imageProvider;
  const currentImgModelId = getSelectedImageModel(settings, currentImgProvider);
  const currentImgCatalog = catalogs[currentImgProvider];
  const selectedImgMeta = activeImageModels.find((m) => m.id === currentImgModelId) ||
    (currentImgCatalog?.imageModels || []).find((m) => m.id === currentImgModelId);

  return (
    <div className="space-y-5">
      {/* Sélection du moteur de génération d'images (réutilise les clés de la phase 1) */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 story-accent-text" />
              Configuration des modèles Images (clés réutilisées)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Séparez le rendu visuel du modèle de texte et vérifiez quels modèles gèrent les portraits en entrée pour la persévérance.
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(loadingMap[currentImgProvider])}
            onClick={() => fetchProviderCatalog(currentImgProvider)}
            className="px-3 py-1.5 bg-black/40 border story-border hover:brightness-125 text-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingMap[currentImgProvider] ? 'animate-spin' : ''}`}
            />
            <span>Actualiser le catalogue</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'nanogpt',
                label: 'NanoGPT Image',
                sub: 'Qwen-Image, HiDream, Chroma, Z-Image & Flux Kontext',
                hasKey: Boolean(settings.nanogptKey?.trim()) || serverKeyStatus.hasNanogptKey,
              },
              {
                id: 'gemini',
                label: 'Gemini Multimodal',
                sub: 'Persévérance native jusqu’à 3 portraits (clé Gemini)',
                hasKey: Boolean(settings.geminiKey?.trim()) || serverKeyStatus.hasGeminiKey,
              },
              {
                id: 'openrouter',
                label: 'OpenRouter Image',
                sub: 'Modèles multimodaux via clé OpenRouter',
                hasKey: Boolean(settings.openrouterKey?.trim()) || serverKeyStatus.hasOpenrouterKey,
              },
            ] as { id: ImageProvider; label: string; sub: string; hasKey: boolean }[]
          ).map((eng) => {
            const active = currentImgProvider === eng.id;
            const cat = catalogs[eng.id];
            return (
              <button
                key={eng.id}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, imageProvider: eng.id }))}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'story-accent-soft'
                    : 'bg-black/30 story-border text-slate-300 hover:brightness-125'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white">{eng.label}</span>
                  {eng.hasKey ? (
                    <span className="text-[10px] text-emerald-400 font-medium">Clé prête</span>
                  ) : (
                    <span className="text-[10px] text-amber-400 font-medium">Clé requise</span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">{eng.sub}</div>
                {cat?.imageModels && cat.imageModels.length > 0 && (
                  <div className="text-[10px] story-accent-text mt-1.5 font-medium">
                    {cat.imageModels.length} modèle(s) image détecté(s)
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Note si clé manquante pour le moteur image sélectionné */}
      {!(
        Boolean(getProviderKey(settings, currentImgProvider).trim()) ||
        hasServerProviderKey(serverKeyStatus, currentImgProvider)
      ) && (
        <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-800/60 text-amber-200 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            Aucune clé{' '}
            {currentImgProvider === 'nanogpt'
              ? 'NanoGPT'
              : currentImgProvider === 'openrouter'
              ? 'OpenRouter'
              : 'Gemini'}{' '}
            n’est enregistrée. Renseignez-la à l’étape Clés & LLM ou choisissez un fournisseur déjà configuré.
          </span>
        </div>
      )}

      {/* Liste des modèles images avec pré-conditions (Abo Pro 12$ vs Payant & Images en entrée) */}
      <div className="story-surface border rounded-xl p-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={imgSearch}
              onChange={(e) => setImgSearch(e.target.value)}
              placeholder="Rechercher un modèle image (hidream, chroma, z-image, qwen, kontext)..."
              className="w-full bg-black/40 border story-border rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {(
              [
                { id: 'all', label: 'Tous' },
                { id: 'included', label: 'Inclus Abo 12$ / Gratuit' },
                { id: 'persistence', label: 'Avec portraits en entrée' },
              ] as { id: ImageFilter; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setImgFilter(f.id)}
                className={`px-2.5 py-1.5 rounded-lg border whitespace-nowrap cursor-pointer ${
                  imgFilter === f.id
                    ? 'story-accent-soft font-semibold'
                    : 'bg-black/30 story-border text-slate-400 hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {activeImageModels.length > 0 ? (
          <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
            {activeImageModels.map((m) => {
              const isSelected = currentImgModelId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    onChange((prev) => setSelectedImageModel(prev, currentImgProvider, m.id))
                  }
                  className={`w-full text-left p-3 rounded-lg border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer ${
                    isSelected
                      ? 'story-accent-soft'
                      : 'bg-black/30 story-border hover:bg-black/50 text-slate-300'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      {isSelected && <Check className="w-3.5 h-3.5 story-accent-text shrink-0" />}
                      <span className="text-xs font-bold text-white truncate">{m.name}</span>
                      <span className="text-[10px] font-mono text-slate-400 truncate">({m.id})</span>
                    </div>
                    {m.description && (
                      <div className="text-[11px] text-slate-400 line-clamp-1">{m.description}</div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[10px] shrink-0">
                    {m.supportsImageInput ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 font-medium">
                        <Layers className="w-3 h-3" />
                        Entrée : Prompt + jusqu’à {m.maxReferenceImages || 3} portrait(s)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/45 border story-border text-slate-400">
                        <Sparkles className="w-3 h-3" />
                        Prompt texte uniquement
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded font-medium ${
                        m.pricingTier === 'subscription' || m.pricingTier === 'free'
                          ? 'bg-sky-950/60 text-sky-300 border border-sky-800/60'
                          : 'bg-amber-950/50 text-amber-300 border border-amber-800/60'
                      }`}
                    >
                      {m.priceNote}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="bg-black/30 border story-border rounded-lg p-4 text-xs text-slate-400">
            {loadingMap[currentImgProvider]
              ? 'Récupération du catalogue image en cours...'
              : 'Aucun modèle ne correspond à ce filtre ou à cette recherche.'}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t story-border">
          <div className="flex items-center gap-2 flex-1">
            <label className="text-[11px] text-slate-300 whitespace-nowrap">
              Modèle image actif :
            </label>
            <input
              type="text"
              value={currentImgModelId}
              onChange={(e) => {
                const val = e.target.value;
                onChange((prev) => setSelectedImageModel(prev, currentImgProvider, val));
              }}
              placeholder="Identifiant du modèle image..."
              className="flex-1 bg-black/45 border story-border rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none"
            />
          </div>
          {selectedImgMeta && (
            <span className="text-[11px] text-slate-400">
              {selectedImgMeta.supportsImageInput
                ? 'Persévérance par portraits activée'
                : 'Mode prompt texte seul'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
