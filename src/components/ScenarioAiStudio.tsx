import React, { useEffect, useState } from 'react';
import {
  ApiSettings,
  Character,
  CharacterColorTheme,
  CharacterCreationBrief,
  GeneratedScenarioDraft,
  LoreEntry,
  ServerKeyStatus,
  StoryGauge,
  StoryThemeId,
} from '../types';
import { STORY_THEME_LIST } from '../utils/storyThemes';
import { CHARACTER_COLOR_PALETTE } from '../utils/roleplayTheme';
import { buildNativePortraitPrompt } from '../utils/portraitPrompt';
import { compressImageFileToDataUrl } from '../utils/imageUtils';
import { PortraitGeneratorModal } from './PortraitGeneratorModal';
import { ExpandableTextarea } from './ExpandableTextarea';
import { useImageLightbox } from './ImageLightbox';
import {
  Sparkles,
  RefreshCw,
  Wand2,
  Globe,
  Users,
  MessageSquare,
  Gauge,
  Plus,
  Trash2,
  Upload,
  Check,
  ArrowLeft,
  Sliders,
  User,
} from 'lucide-react';

interface CommaInputProps {
  resetKey: string;
  values: string[];
  onChangeValues: (next: string[]) => void;
  placeholder?: string;
  className?: string;
}

const CommaInput: React.FC<CommaInputProps> = ({
  resetKey,
  values,
  onChangeValues,
  placeholder,
  className,
}) => {
  const [raw, setRaw] = useState(() => values.join(', '));

  useEffect(() => {
    setRaw(values.join(', '));
  }, [resetKey]);

  return (
    <input
      type="text"
      value={raw}
      onChange={(e) => {
        const nextRaw = e.target.value;
        setRaw(nextRaw);
        onChangeValues(
          nextRaw
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean)
        );
      }}
      placeholder={placeholder}
      className={className}
    />
  );
};

interface ScenarioAiStudioProps {
  settings: ApiSettings;
  serverKeyStatus: ServerKeyStatus;
  mode: 'brief' | 'review';
  onModeChange: (next: 'brief' | 'review') => void;
  draft: GeneratedScenarioDraft | null;
  onDraftChange: (next: GeneratedScenarioDraft | null) => void;
  onStatusMessage?: (status: { type: 'success' | 'error'; text: string } | null) => void;
  showPersonaTab?: boolean;
}

const PITCH_PRESETS: { label: string; theme: StoryThemeId; count: 1 | 2 | 3; pitch: string; briefs: CharacterCreationBrief[] }[] = [
  {
    label: 'Manoir Victorien Occulte',
    theme: 'dark_world',
    count: 2,
    pitch:
      'Enquête occulte en huis clos dans un manoir victorien isolé par une tempête de neige en 1894. Des invités disparaissent à mesure qu’un pacte familial refait surface.',
    briefs: [
      {
        name: 'Lady Éléonore de Valmont',
        physicalBrief: 'Femme de 36 ans, grande, cheveux noir corbeau en chignon strict, yeux gris perçants, robe de deuil en velours noir et broche d’argent',
        personalityBrief: 'Maîtresse de maison glaciale, cultivée, calculatrice, protège un lourd secret familial',
      },
      {
        name: 'Inspecteur Julian Thorne',
        physicalBrief: 'Homme de 42 ans, imperméable en laine sombre, barbe naissante, regard fatigué mais vif, cicatrice discrète à la mâchoire',
        personalityBrief: 'Sceptique, méthodique, pince-sans-rire, suspecte autant les invités que les phénomènes occultes',
      },
    ],
  },
  {
    label: 'Station Orbitale en Péril',
    theme: 'fantastique',
    count: 2,
    pitch:
      'Survie et diplomatie à bord de la station orbitale Hypérion autour de Saturne après une panne critique des réacteurs et la découverte d’un signal inconnu dans la glace d’Encelade.',
    briefs: [
      {
        name: 'Commandante Lyra Solis',
        physicalBrief: 'Femme de 31 ans, cheveux châtains attachés en queue haute, combinaison spatiale bleu nuit et or, tatouage géométrique au cou',
        personalityBrief: 'Autoritaire mais juste, porte le poids de l’équipage, cache son inquiétude derrière le sang-froid',
      },
      {
        name: 'Dr. Kael Aris',
        physicalBrief: 'Homme de 38 ans, lunettes techniques fines, blouse grise sur pull tactique, traits fins, cernes de nuits blanches',
        personalityBrief: 'Xénolinguiste brillant et obsessionnel, fasciné par le signal au détriment de la prudence',
      },
    ],
  },
  {
    label: 'Rivalité & Liaison Nocturne',
    theme: 'sensualite',
    count: 1,
    pitch:
      'Négociation secrète au dernier étage d’un hôtel parisien sous la pluie entre deux rivaux d’influence que le passé n’a jamais vraiment séparés.',
    briefs: [
      {
        name: 'Soren Delacroix',
        physicalBrief: 'Homme de 33 ans, silhouette élancée, costume sombre sans cravate, chemise ouverte au col, cheveux bruns légèrement ébouriffés, regard ambre intense',
        personalityBrief: 'Charismatique, charmeur, stratège, mélange tension professionnelle et attirance contenue',
      },
    ],
  },
];

export const ScenarioAiStudio: React.FC<ScenarioAiStudioProps> = ({
  settings,
  serverKeyStatus,
  mode,
  onModeChange,
  draft,
  onDraftChange,
  onStatusMessage,
  showPersonaTab = false,
}) => {
  const { openLightbox } = useImageLightbox();
  const [scenarioPitch, setScenarioPitch] = useState(draft?.scenarioPitch || '');
  const [themeHint, setThemeHint] = useState<'auto' | StoryThemeId>('auto');
  const [charCount, setCharCount] = useState<1 | 2 | 3>(2);
  const [briefs, setBriefs] = useState<CharacterCreationBrief[]>([
    { name: '', physicalBrief: '', personalityBrief: '' },
    { name: '', physicalBrief: '', personalityBrief: '' },
    { name: '', physicalBrief: '', personalityBrief: '' },
  ]);
  const [autoGeneratePortraits, setAutoGeneratePortraits] = useState<boolean>(() => {
    if (settings.imageProvider === 'nanogpt') {
      return Boolean(settings.nanogptKey?.trim()) || serverKeyStatus.hasNanogptKey;
    }
    if (settings.imageProvider === 'openrouter') {
      return Boolean(settings.openrouterKey?.trim()) || serverKeyStatus.hasOpenrouterKey;
    }
    return Boolean(settings.geminiKey?.trim()) || serverKeyStatus.hasGeminiKey;
  });

  const [generatingStep, setGeneratingStep] = useState<string | null>(null);
  const [regeneratingPart, setRegeneratingPart] = useState<'world' | 'cast' | 'salon' | null>(null);
  const [reviewTab, setReviewTab] = useState<'salon' | 'world' | 'cast' | 'persona' | 'gauges'>('cast');
  const [portraitTargetIdx, setPortraitTargetIdx] = useState<number | null>(null);
  const [personaPortraitModalOpen, setPersonaPortraitModalOpen] = useState(false);

  const hasImageKey =
    settings.imageProvider === 'nanogpt'
      ? Boolean(settings.nanogptKey?.trim()) || serverKeyStatus.hasNanogptKey
      : settings.imageProvider === 'openrouter'
      ? Boolean(settings.openrouterKey?.trim()) || serverKeyStatus.hasOpenrouterKey
      : Boolean(settings.geminiKey?.trim()) || serverKeyStatus.hasGeminiKey;

  const resolveGeneratorCredentials = () => {
    const provider = settings.analysisProvider || settings.provider;
    const apiKey =
      provider === 'openrouter'
        ? settings.openrouterKey
        : provider === 'groq'
        ? settings.groqKey
        : provider === 'nanogpt'
        ? settings.nanogptKey
        : settings.geminiKey;
    const defaultModel =
      provider === 'openrouter'
        ? settings.openrouterModel
        : provider === 'groq'
        ? settings.groqModel
        : provider === 'nanogpt'
        ? settings.nanogptModel
        : settings.geminiModel;
    return {
      provider,
      apiKey: apiKey?.trim() || undefined,
      model: (settings.analysisModel || '').trim() || defaultModel,
    };
  };

  const activeLlm = resolveGeneratorCredentials();

  const updateBrief = (index: number, patch: Partial<CharacterCreationBrief>) => {
    setBriefs((prev) => prev.map((b, i) => (i === index ? { ...b, ...patch } : b)));
  };

  const generatePortraitForCharacter = async (char: Character, worldContextName: string) => {
    const prompt = buildNativePortraitPrompt({
      roleLabel: 'Personnage',
      name: char.name,
      physicalDescription: char.visualTraits || char.shortDescription,
      personality: char.personality,
      contextHint: worldContextName,
    });
    const res = await fetch('/api/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        imageProvider: settings.imageProvider,
        nanogptKey: settings.nanogptKey || undefined,
        nanogptImageModel: settings.nanogptImageModel,
        openrouterKey: settings.openrouterKey || undefined,
        openrouterImageModel: settings.openrouterImageModel,
        geminiKey: settings.geminiKey || undefined,
        geminiImageModel: settings.geminiImageModel,
        aspectRatio: '1:1',
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Échec portrait');
    return data.imageUrl as string;
  };

  const handleGenerateOneShot = async (e: React.FormEvent) => {
    e.preventDefault();
    const pitch = scenarioPitch.trim();
    if (!pitch) {
      onStatusMessage?.({
        type: 'error',
        text: 'Décrivez au moins en quelques mots le monde ou l’intrigue souhaitée.',
      });
      return;
    }

    onStatusMessage?.(null);
    const activeBriefs = briefs.slice(0, charCount);

    try {
      // 1. Monde + Lorebooks + Narrateur
      setGeneratingStep('1/4 · Création du Monde, des Lorebooks et du Narrateur...');
      const worldRes = await fetch('/api/scenario/generate-world', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...activeLlm,
          scenarioPitch: pitch,
          themeHint,
          characterBriefs: activeBriefs,
        }),
      });
      const worldData = await worldRes.json();
      if (!worldRes.ok) throw new Error(worldData.error || 'Erreur lors de la création du Monde.');

      // 2. Personnages (avec respect strict de leurs fiches physiques & esprit)
      setGeneratingStep(
        `2/4 · Création des ${charCount} fiche(s) Personnage fidèles à vos indications...`
      );
      const castRes = await fetch('/api/scenario/generate-cast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...activeLlm,
          scenarioPitch: pitch,
          world: {
            name: worldData.world.name,
            description: worldData.world.description,
            narrativeBase: worldData.narrativeBase,
            storyTheme: worldData.storyTheme,
          },
          characterBriefs: activeBriefs,
        }),
      });
      const castData = await castRes.json();
      if (!castRes.ok) throw new Error(castData.error || 'Erreur lors de la création des Personnages.');

      let generatedChars: Character[] = Array.isArray(castData.characters)
        ? castData.characters
        : [];

      // 3. Salon, Groupe, Jauges RPG & Accroche Persona
      setGeneratingStep('3/4 · Mise en scène du Salon, Jauges RPG et Accroche Persona...');
      const salonRes = await fetch('/api/scenario/generate-salon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...activeLlm,
          scenarioPitch: pitch,
          world: {
            name: worldData.world.name,
            description: worldData.world.description,
            narrativeBase: worldData.narrativeBase,
          },
          characters: generatedChars,
        }),
      });
      const salonData = await salonRes.json();
      if (!salonRes.ok) throw new Error(salonData.error || 'Erreur lors de la configuration du Salon.');

      // 4. Optionnel : Portraits IA en série
      let portraitWarnings = 0;
      if (autoGeneratePortraits && hasImageKey && generatedChars.length > 0) {
        const updatedChars: Character[] = [];
        for (let i = 0; i < generatedChars.length; i++) {
          const c = generatedChars[i];
          setGeneratingStep(
            `4/4 · Génération du portrait IA de ${c.name} (${i + 1}/${generatedChars.length})...`
          );
          try {
            const url = await generatePortraitForCharacter(c, worldData.world.name);
            updatedChars.push(url ? { ...c, avatarUrl: url } : c);
          } catch {
            portraitWarnings += 1;
            updatedChars.push(c);
          }
        }
        generatedChars = updatedChars;
      }

      const normalizedSuggestedPersona = salonData.suggestedPersona || {
        name: 'Voyageur',
        physicalDescription: '',
        personalityTraits: '',
        personalHistory: salonData.memorySummary || '',
        startPosition: salonData.suggestedPersonaStart || '',
        endPosition: salonData.suggestedPersonaEnd || '',
      };

      const fullDraft: GeneratedScenarioDraft = {
        scenarioPitch: pitch,
        world: worldData.world,
        storyTheme: worldData.storyTheme || 'studio',
        narrativeBase: worldData.narrativeBase,
        narrator: worldData.narrator,
        characters: generatedChars,
        groupName: salonData.groupName || worldData.world.name,
        groupDescription: salonData.groupDescription || worldData.world.description,
        salonTitle: salonData.salonTitle || worldData.world.name,
        memorySummary: salonData.memorySummary || '',
        gauges: Array.isArray(salonData.gauges) ? salonData.gauges : [],
        suggestedPersonaStart: salonData.suggestedPersonaStart || normalizedSuggestedPersona.startPosition || '',
        suggestedPersonaEnd: salonData.suggestedPersonaEnd || normalizedSuggestedPersona.endPosition || '',
        suggestedPersona: normalizedSuggestedPersona,
      };

      onDraftChange(fullDraft);
      onModeChange('review');
      setReviewTab('cast');
      onStatusMessage?.({
        type: 'success',
        text:
          portraitWarnings > 0
            ? `Scénario généré ! (${portraitWarnings} portrait(s) non générés — vous pouvez les relancer manuellement ci-dessous.)`
            : `Scénario complet généré en One-Shot : « ${fullDraft.salonTitle} ». Retouchez ce que vous voulez ou validez directement.`,
      });
    } catch (err: any) {
      onStatusMessage?.({
        type: 'error',
        text: err.message || 'Impossible de générer le scénario.',
      });
    } finally {
      setGeneratingStep(null);
    }
  };

  const handleRegenerateWorld = async () => {
    if (!draft || regeneratingPart) return;
    setRegeneratingPart('world');
    onStatusMessage?.(null);
    try {
      const res = await fetch('/api/scenario/generate-world', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...activeLlm,
          scenarioPitch: draft.scenarioPitch || scenarioPitch,
          themeHint: draft.storyTheme,
          characterBriefs: draft.characters.map((c) => ({
            name: c.name,
            personalityBrief: c.shortDescription,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Échec régénération du monde.');
      onDraftChange({
        ...draft,
        world: data.world,
        narrativeBase: data.narrativeBase,
        narrator: data.narrator,
      });
      onStatusMessage?.({ type: 'success', text: 'Monde & Lorebooks régénérés.' });
    } catch (err: any) {
      onStatusMessage?.({ type: 'error', text: err.message });
    } finally {
      setRegeneratingPart(null);
    }
  };

  const handleRegenerateCast = async () => {
    if (!draft || regeneratingPart) return;
    setRegeneratingPart('cast');
    onStatusMessage?.(null);
    try {
      const activeBriefs = briefs.slice(0, charCount);
      const res = await fetch('/api/scenario/generate-cast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...activeLlm,
          scenarioPitch: draft.scenarioPitch || scenarioPitch,
          world: {
            name: draft.world.name,
            description: draft.world.description,
            narrativeBase: draft.narrativeBase,
            storyTheme: draft.storyTheme,
          },
          characterBriefs: activeBriefs,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Échec régénération des personnages.');
      onDraftChange({
        ...draft,
        characters: Array.isArray(data.characters) ? data.characters : draft.characters,
      });
      onStatusMessage?.({ type: 'success', text: 'Fiches personnages régénérées selon vos consignes.' });
    } catch (err: any) {
      onStatusMessage?.({ type: 'error', text: err.message });
    } finally {
      setRegeneratingPart(null);
    }
  };

  const handleRegenerateSalon = async () => {
    if (!draft || regeneratingPart) return;
    setRegeneratingPart('salon');
    onStatusMessage?.(null);
    try {
      const res = await fetch('/api/scenario/generate-salon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...activeLlm,
          scenarioPitch: draft.scenarioPitch || scenarioPitch,
          world: {
            name: draft.world.name,
            description: draft.world.description,
            narrativeBase: draft.narrativeBase,
          },
          characters: draft.characters,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Échec régénération du salon.');
      onDraftChange({
        ...draft,
        salonTitle: data.salonTitle || draft.salonTitle,
        groupName: data.groupName || draft.groupName,
        groupDescription: data.groupDescription || draft.groupDescription,
        memorySummary: data.memorySummary || draft.memorySummary,
        gauges: Array.isArray(data.gauges) ? data.gauges : draft.gauges,
        suggestedPersonaStart: data.suggestedPersonaStart || draft.suggestedPersonaStart,
        suggestedPersonaEnd: data.suggestedPersonaEnd || draft.suggestedPersonaEnd,
        suggestedPersona: data.suggestedPersona || draft.suggestedPersona,
      });
      onStatusMessage?.({ type: 'success', text: 'Salon, jauges et accroche régénérés.' });
    } catch (err: any) {
      onStatusMessage?.({ type: 'error', text: err.message });
    } finally {
      setRegeneratingPart(null);
    }
  };

  // =========================================================================
  // VUE 1 : BRIEF SCÉNARIO + BRIEF INDIVIDUEL PERSONNAGES (1 À 3)
  // =========================================================================
  if (mode === 'brief') {
    return (
      <form onSubmit={handleGenerateOneShot} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Wand2 className="w-4 h-4 story-accent-text" />
              Générateur One-Shot : Monde, Lorebooks & Casting
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Modèle utilisé : <strong className="text-slate-200">{activeLlm.provider} · {activeLlm.model}</strong>
              {settings.analysisModel ? ' (modèle dédié Analyse & Création)' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {PITCH_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={Boolean(generatingStep)}
                onClick={() => {
                  setScenarioPitch(preset.pitch);
                  setThemeHint(preset.theme);
                  setCharCount(preset.count);
                  setBriefs((prev) =>
                    prev.map((item, i) => preset.briefs[i] || { name: '', physicalBrief: '', personalityBrief: '' })
                  );
                }}
                className="px-2.5 py-1 rounded-lg bg-black/40 border story-border text-[11px] text-slate-300 hover:text-white hover:brightness-125 cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bloc 1 : Idée du Scénario & Monde */}
        <div className="space-y-3 bg-black/25 border story-border rounded-xl p-4">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                1. Idée du scénario, décor et intrigue (Monde & Lorebooks) *
              </label>
              <ExpandableTextarea
                rows={3}
                value={scenarioPitch}
                onChange={(e) => setScenarioPitch(e.target.value)}
                disabled={Boolean(generatingStep)}
                placeholder="Ex : Enquête occulte dans un manoir victorien isolé par une tempête de neige, ou mission d’infiltration cyberpunk sous pluie acide..."
                className="w-full bg-black/45 border story-border rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none leading-relaxed"
              />
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  Ambiance visuelle du salon
                </label>
                <select
                  value={themeHint}
                  onChange={(e) => setThemeHint(e.target.value as 'auto' | StoryThemeId)}
                  disabled={Boolean(generatingStep)}
                  className="w-full bg-black/45 border story-border rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="auto">Automatique selon le scénario</option>
                  {STORY_THEME_LIST.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} — {t.subtitle}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  Nombre de personnages IA (max 3)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([1, 2, 3] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={Boolean(generatingStep)}
                      onClick={() => setCharCount(n)}
                      className={`py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        charCount === n
                          ? 'story-accent-soft'
                          : 'bg-black/40 story-border text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {n} {n === 1 ? 'Solo' : 'Persos'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bloc 2 : Consignes individuelles des Personnages (séparées du scénario) */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 story-accent-text" />
                2. Vos directives par personnage (optionnel — séparées du pitch scénario)
              </h4>
              <p className="text-[11px] text-slate-400">
                Précisez le physique et l’esprit que vous avez en tête pour chaque personnage (tout champ vide sera imaginé par l’IA).
              </p>
            </div>
          </div>

          <div
            className={`grid grid-cols-1 ${
              charCount === 1
                ? 'md:grid-cols-1'
                : charCount === 2
                ? 'md:grid-cols-2'
                : 'lg:grid-cols-3'
            } gap-3.5`}
          >
            {Array.from({ length: charCount }).map((_, idx) => {
              const brief = briefs[idx] || { name: '', physicalBrief: '', personalityBrief: '' };
              const colorEntry =
                CHARACTER_COLOR_PALETTE[
                  (['emerald', 'copper', 'amber'] as CharacterColorTheme[])[idx]
                ];
              return (
                <div
                  key={idx}
                  className="bg-black/30 border story-border rounded-xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold ${colorEntry.nameTextClass}`}>
                      Personnage {idx + 1}
                    </span>
                    <span className="text-[10px] text-slate-500">Fiche dédiée</span>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Nom / Prénom (ou vide)
                    </label>
                    <input
                      type="text"
                      value={brief.name}
                      disabled={Boolean(generatingStep)}
                      onChange={(e) => updateBrief(idx, { name: e.target.value })}
                      placeholder="Ex: Elena Vance..."
                      className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Physique souhaité (visage, âge, cheveux, tenue)
                    </label>
                    <ExpandableTextarea
                      modalTitle={`Personnage ${idx + 1} — Physique souhaité`}
                      rows={2}
                      value={brief.physicalBrief}
                      disabled={Boolean(generatingStep)}
                      onChange={(e) => updateBrief(idx, { physicalBrief: e.target.value })}
                      placeholder="Ex: grande brune aux yeux verts, manteau long sombre, cicatrice discrète..."
                      className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Esprit, caractère & rôle dans l’histoire
                    </label>
                    <ExpandableTextarea
                      modalTitle={`Personnage ${idx + 1} — Esprit, caractère & rôle`}
                      rows={2}
                      value={brief.personalityBrief}
                      disabled={Boolean(generatingStep)}
                      onChange={(e) => updateBrief(idx, { personalityBrief: e.target.value })}
                      placeholder="Ex: méfiante, répartie mordante, ancienne espionne qui cache ses vraies intentions..."
                      className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Options Portraits + Bouton Lancement */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-black/25 border story-border rounded-xl p-3.5">
          <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={autoGeneratePortraits && hasImageKey}
              disabled={!hasImageKey || Boolean(generatingStep)}
              onChange={(e) => setAutoGeneratePortraits(e.target.checked)}
              className="accent-violet-500"
            />
            <span>
              Générer aussi les portraits IA automatiquement ({settings.imageProvider} ·{' '}
              {settings.imageProvider === 'nanogpt'
                ? settings.nanogptImageModel
                : settings.imageProvider === 'openrouter'
                ? settings.openrouterImageModel
                : settings.geminiImageModel}
              )
            </span>
          </label>

          <button
            type="submit"
            disabled={Boolean(generatingStep) || !scenarioPitch.trim()}
            className="px-5 py-2.5 story-accent-btn rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {generatingStep ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>
              {generatingStep ? 'Génération en cours...' : 'Générer Monde, Lorebooks & Casting'}
            </span>
          </button>
        </div>

        {generatingStep && (
          <div className="p-3.5 rounded-xl story-accent-soft border text-xs flex items-center gap-2.5">
            <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
            <span className="font-medium">{generatingStep}</span>
          </div>
        )}
      </form>
    );
  }

  // =========================================================================
  // VUE 2 : RÉVISION, ÉDITION & VALIDATION PAR L'UTILISATEUR
  // =========================================================================
  if (!draft) {
    return null;
  }

  const updateWorldEntry = (index: number, patch: Partial<LoreEntry>) => {
    const nextEntries = draft.world.entries.map((e, i) => (i === index ? { ...e, ...patch } : e));
    onDraftChange({
      ...draft,
      world: { ...draft.world, entries: nextEntries },
    });
  };

  const updateCharacter = (index: number, patch: Partial<Character>) => {
    const nextChars = draft.characters.map((c, i) => (i === index ? { ...c, ...patch } : c));
    onDraftChange({ ...draft, characters: nextChars });
  };

  const updateGauge = (index: number, patch: Partial<StoryGauge>) => {
    const nextGauges = draft.gauges.map((g, i) => (i === index ? { ...g, ...patch } : g));
    onDraftChange({ ...draft, gauges: nextGauges });
  };

  const handleUploadCharAvatar = async (e: React.ChangeEvent<HTMLInputElement>, idx: number) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageFileToDataUrl(file);
      updateCharacter(idx, { avatarUrl: url });
    } catch (err: any) {
      onStatusMessage?.({ type: 'error', text: err.message });
    }
  };

  const targetPortraitChar =
    portraitTargetIdx !== null ? draft.characters[portraitTargetIdx] : null;

  const resolvedSuggestedPersona = draft.suggestedPersona || {
    name: '',
    physicalDescription: '',
    personalityTraits: '',
    personalHistory: draft.memorySummary || '',
    startPosition: draft.suggestedPersonaStart || '',
    endPosition: draft.suggestedPersonaEnd || '',
  };

  const updateSuggestedPersona = (
    patch: Partial<NonNullable<GeneratedScenarioDraft['suggestedPersona']>>
  ) => {
    const nextSuggested = { ...resolvedSuggestedPersona, ...patch };
    onDraftChange({
      ...draft,
      suggestedPersona: nextSuggested,
      suggestedPersonaStart: nextSuggested.startPosition,
      suggestedPersonaEnd: nextSuggested.endPosition,
    });
  };

  const handleUploadPersonaAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageFileToDataUrl(file);
      updateSuggestedPersona({ avatarUrl: url });
    } catch (err: any) {
      onStatusMessage?.({ type: 'error', text: err.message });
    }
  };

  const reviewTabs = [
    { id: 'cast' as const, label: `Personnages (${draft.characters.length})`, icon: Users },
    ...(showPersonaTab
      ? [
          {
            id: 'persona' as const,
            label: `Persona IA${resolvedSuggestedPersona.name ? ` · ${resolvedSuggestedPersona.name}` : ''}`,
            icon: User,
          },
        ]
      : []),
    { id: 'world' as const, label: `Monde & Lorebooks (${draft.world.entries.length})`, icon: Globe },
    { id: 'salon' as const, label: 'Salon & Narrateur', icon: MessageSquare },
    { id: 'gauges' as const, label: `Jauges (${draft.gauges.length})`, icon: Gauge },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-black/40 border story-border text-xs">
          {reviewTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReviewTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors ${
                  reviewTab === tab.id
                    ? 'story-accent-btn font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onModeChange('brief')}
          className="px-3 py-1.5 story-surface border hover:brightness-125 rounded-lg text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Modifier le brief / Régénérer tout
        </button>
      </div>

      {/* ONGLET PERSONNAGES & PORTRAITS */}
      {reviewTab === 'cast' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-400">
              Vérifiez les traits physiques (utilisés pour la génération de scènes), personnalités et premiers messages.
            </p>
            <button
              type="button"
              disabled={Boolean(regeneratingPart)}
              onClick={handleRegenerateCast}
              className="px-3 py-1.5 story-surface border hover:brightness-125 text-xs text-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${regeneratingPart === 'cast' ? 'animate-spin' : ''}`}
              />
              Régénérer le casting
            </button>
          </div>

          <div className="space-y-4">
            {draft.characters.map((char, idx) => (
              <div
                key={char.id}
                className="bg-black/30 border story-border rounded-xl p-4 space-y-3.5"
              >
                <div className="grid grid-cols-1 md:grid-cols-[136px_1fr] gap-4">
                  <div className="space-y-2">
                    {char.avatarUrl ? (
                      <img
                        src={char.avatarUrl}
                        alt={char.name}
                        referrerPolicy="no-referrer"
                        onClick={() =>
                          openLightbox({
                            url: char.avatarUrl,
                            title: char.name || 'Portrait Personnage',
                            subtitle: char.shortDescription,
                          })
                        }
                        title="Cliquer pour agrandir"
                        className="w-32 h-32 rounded-xl object-cover object-top border story-border mx-auto bg-black/50 cursor-zoom-in hover:brightness-110 transition-all"
                      />
                    ) : (
                      <div className="w-32 h-32 rounded-xl border story-border mx-auto bg-black/45 flex flex-col items-center justify-center gap-1 text-slate-500">
                        <User className="w-8 h-8 text-slate-600" />
                        <span className="text-[10px]">Aucun portrait</span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setPortraitTargetIdx(idx)}
                      className="w-full px-2.5 py-1.5 story-accent-soft border hover:brightness-115 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" /> Portrait IA
                    </button>
                    <label className="w-full px-2.5 py-1 story-surface border hover:brightness-125 rounded-lg text-[11px] text-slate-300 flex items-center justify-center gap-1 cursor-pointer">
                      <Upload className="w-3 h-3" /> Importer
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUploadCharAvatar(e, idx)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Nom</label>
                        <input
                          type="text"
                          value={char.name}
                          onChange={(e) => updateCharacter(idx, { name: e.target.value })}
                          className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Accroche courte</label>
                        <input
                          type="text"
                          value={char.shortDescription}
                          onChange={(e) =>
                            updateCharacter(idx, { shortDescription: e.target.value })
                          }
                          className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Description physique (visage & persistance scènes)
                        </label>
                        <ExpandableTextarea
                          modalTitle={`${char.name || `Personnage ${idx + 1}`} — Description physique`}
                          rows={3}
                          value={char.visualTraits}
                          onChange={(e) => updateCharacter(idx, { visualTraits: e.target.value })}
                          className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Personnalité & Instructions système
                        </label>
                        <ExpandableTextarea
                          modalTitle={`${char.name || `Personnage ${idx + 1}`} — Personnalité`}
                          rows={3}
                          value={char.personality}
                          onChange={(e) => updateCharacter(idx, { personality: e.target.value })}
                          className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Premier message d’ouverture
                      </label>
                      <ExpandableTextarea
                        modalTitle={`${char.name || `Personnage ${idx + 1}`} — Premier message`}
                        rows={2}
                        value={char.firstMessage}
                        onChange={(e) => updateCharacter(idx, { firstMessage: e.target.value })}
                        className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white font-narrative"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ONGLET MONDE & LOREBOOKS */}
      {reviewTab === 'world' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-400">
              Ajustez l’univers et les fiches de Lorebook (activées dynamiquement selon les mots-clés).
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={Boolean(regeneratingPart)}
                onClick={handleRegenerateWorld}
                className="px-3 py-1.5 story-surface border hover:brightness-125 text-xs text-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${regeneratingPart === 'world' ? 'animate-spin' : ''}`}
                />
                Régénérer Monde & Lore
              </button>
              <button
                type="button"
                onClick={() =>
                  onDraftChange({
                    ...draft,
                    world: {
                      ...draft.world,
                      entries: [
                        ...draft.world.entries,
                        {
                          id: `lore-gen-${Date.now()}`,
                          title: 'Nouvelle fiche',
                          keys: ['mot-clé'],
                          content: '',
                          constant: false,
                          minMessages: 0,
                          scanDepth: 4,
                        },
                      ],
                    },
                  })
                }
                className="px-3 py-1.5 story-accent-soft border text-xs rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Entrée
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-black/30 border story-border rounded-xl p-3.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Nom du Monde</label>
              <input
                type="text"
                value={draft.world.name}
                onChange={(e) =>
                  onDraftChange({ ...draft, world: { ...draft.world, name: e.target.value } })
                }
                className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Description générale</label>
              <input
                type="text"
                value={draft.world.description}
                onChange={(e) =>
                  onDraftChange({
                    ...draft,
                    world: { ...draft.world, description: e.target.value },
                  })
                }
                className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            {draft.world.entries.map((entry, idx) => (
              <div
                key={entry.id}
                className="bg-black/30 border story-border rounded-xl p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={entry.title}
                    onChange={(e) => updateWorldEntry(idx, { title: e.target.value })}
                    className="flex-1 min-w-[200px] bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white font-semibold"
                  />
                  <div className="flex items-center gap-3 text-[11px] text-slate-300">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={entry.constant}
                        onChange={(e) => updateWorldEntry(idx, { constant: e.target.checked })}
                        className="accent-violet-500"
                      />
                      Toujours actif
                    </label>
                    <label className="flex items-center gap-1">
                      <span>Min msg:</span>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={entry.minMessages}
                        onChange={(e) =>
                          updateWorldEntry(idx, {
                            minMessages: Math.max(0, parseInt(e.target.value || '0', 10)),
                          })
                        }
                        className="w-12 bg-black/45 border story-border rounded px-1.5 py-0.5 text-xs text-white font-mono-tabular"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onDraftChange({
                          ...draft,
                          world: {
                            ...draft.world,
                            entries: draft.world.entries.filter((_, i) => i !== idx),
                          },
                        })
                      }
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">
                    Mots-clés déclencheurs (séparés par virgule)
                  </label>
                  <CommaInput
                    resetKey={entry.id}
                    values={entry.keys}
                    onChangeValues={(nextKeys) => updateWorldEntry(idx, { keys: nextKeys })}
                    placeholder="mot1, mot2, lieu..."
                    className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-slate-200 font-mono"
                  />
                </div>

                <ExpandableTextarea
                  modalTitle={`Lorebook — ${entry.title || 'Entrée'}`}
                  rows={2}
                  value={entry.content}
                  onChange={(e) => updateWorldEntry(idx, { content: e.target.value })}
                  className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ONGLET SALON, THÈME & NARRATEUR */}
      {reviewTab === 'salon' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-400">
              Paramètres du salon prêt à jouer, groupe éventuel et directives du Scénariste.
            </p>
            <button
              type="button"
              disabled={Boolean(regeneratingPart)}
              onClick={handleRegenerateSalon}
              className="px-3 py-1.5 story-surface border hover:brightness-125 text-xs text-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${regeneratingPart === 'salon' ? 'animate-spin' : ''}`}
              />
              Régénérer Salon & Jauges
            </button>
          </div>

          <div className="bg-black/30 border story-border rounded-xl p-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Titre du Salon</label>
                <input
                  type="text"
                  value={draft.salonTitle}
                  onChange={(e) => onDraftChange({ ...draft, salonTitle: e.target.value })}
                  className="w-full bg-black/45 border story-border rounded-lg px-3 py-2 text-xs text-white font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Thème visuel</label>
                <select
                  value={draft.storyTheme}
                  onChange={(e) =>
                    onDraftChange({ ...draft, storyTheme: e.target.value as StoryThemeId })
                  }
                  className="w-full bg-black/45 border story-border rounded-lg px-3 py-2 text-xs text-white"
                >
                  {STORY_THEME_LIST.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} — {t.subtitle}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {draft.characters.length > 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Nom du Groupe</label>
                  <input
                    type="text"
                    value={draft.groupName}
                    onChange={(e) => onDraftChange({ ...draft, groupName: e.target.value })}
                    className="w-full bg-black/45 border story-border rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Description du Groupe
                  </label>
                  <input
                    type="text"
                    value={draft.groupDescription}
                    onChange={(e) =>
                      onDraftChange({ ...draft, groupDescription: e.target.value })
                    }
                    className="w-full bg-black/45 border story-border rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Base narrative stricte
                </label>
                <ExpandableTextarea
                  rows={3}
                  value={draft.narrativeBase}
                  onChange={(e) => onDraftChange({ ...draft, narrativeBase: e.target.value })}
                  className="w-full bg-black/45 border story-border rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Mémoire de départ (situation initiale)
                </label>
                <ExpandableTextarea
                  rows={3}
                  value={draft.memorySummary}
                  onChange={(e) => onDraftChange({ ...draft, memorySummary: e.target.value })}
                  className="w-full bg-black/45 border story-border rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t story-border">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Nom du Narrateur / Scénariste
                </label>
                <input
                  type="text"
                  value={draft.narrator.name}
                  onChange={(e) =>
                    onDraftChange({
                      ...draft,
                      narrator: { ...draft.narrator, name: e.target.value },
                    })
                  }
                  className="w-full bg-black/45 border story-border rounded-lg px-3 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Directives du Narrateur
                </label>
                <ExpandableTextarea
                  rows={2}
                  value={draft.narrator.directives}
                  onChange={(e) =>
                    onDraftChange({
                      ...draft,
                      narrator: { ...draft.narrator, directives: e.target.value },
                    })
                  }
                  className="w-full bg-black/45 border story-border rounded-lg px-3 py-1.5 text-xs text-white"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ONGLET JAUGES RPG */}
      {reviewTab === 'gauges' && (
        <div className="space-y-3">
          {draft.gauges.map((g, idx) => (
            <div
              key={g.id}
              className="bg-black/30 border story-border rounded-xl p-3.5 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_100px_1fr] gap-3 items-center">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Nom de la jauge</label>
                  <input
                    type="text"
                    value={g.label}
                    onChange={(e) => updateGauge(idx, { label: e.target.value })}
                    className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Départ (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={g.value}
                    onChange={(e) =>
                      updateGauge(idx, {
                        value: Math.max(0, Math.min(100, parseInt(e.target.value || '0', 10))),
                      })
                    }
                    className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Règle</label>
                  <input
                    type="text"
                    value={g.description || ''}
                    onChange={(e) => updateGauge(idx, { description: e.target.value })}
                    className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">
                    Mots-clés positifs (+1%, séparés par virgule)
                  </label>
                  <CommaInput
                    resetKey={`${g.id}-pos`}
                    values={g.positiveKeywords || []}
                    onChangeValues={(vals) => updateGauge(idx, { positiveKeywords: vals })}
                    className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-emerald-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">
                    Mots-clés négatifs (-1%, séparés par virgule)
                  </label>
                  <CommaInput
                    resetKey={`${g.id}-neg`}
                    values={g.negativeKeywords || []}
                    onChangeValues={(vals) => updateGauge(idx, { negativeKeywords: vals })}
                    className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-rose-300 font-mono"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ONGLET PERSONA IA SUGGÉRÉ */}
      {showPersonaTab && reviewTab === 'persona' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-400">
              Persona joueur déduit automatiquement pour ce scénario. Vous pouvez le retoucher, générer son portrait ou choisir un Persona existant dans le sélecteur en bas.
            </p>
            <button
              type="button"
              onClick={() =>
                updateSuggestedPersona({
                  name: '',
                  physicalDescription: '',
                  personalityTraits: '',
                  personalHistory: '',
                  startPosition: '',
                  endPosition: '',
                  avatarUrl: '',
                })
              }
              className="px-3 py-1.5 story-surface border hover:brightness-125 text-xs text-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Vider les champs
            </button>
          </div>

          <div className="bg-black/30 border story-border rounded-xl p-4">
            <div className="grid grid-cols-1 md:grid-cols-[150px_1fr] gap-5">
              <div className="space-y-2">
                {resolvedSuggestedPersona.avatarUrl ? (
                  <img
                    src={resolvedSuggestedPersona.avatarUrl}
                    alt={resolvedSuggestedPersona.name || 'Portrait Persona IA'}
                    referrerPolicy="no-referrer"
                    onClick={() =>
                      openLightbox({
                        url: resolvedSuggestedPersona.avatarUrl!,
                        title: resolvedSuggestedPersona.name || 'Portrait Persona IA',
                        subtitle: 'Persona suggéré',
                      })
                    }
                    title="Cliquer pour agrandir"
                    className="w-36 h-36 rounded-xl object-cover object-top border story-border mx-auto bg-black/50 cursor-zoom-in hover:brightness-110 transition-all"
                  />
                ) : (
                  <div className="w-36 h-36 rounded-xl border story-border mx-auto bg-black/45 flex flex-col items-center justify-center gap-1.5 text-slate-500">
                    <User className="w-10 h-10 text-slate-600" />
                    <span className="text-[11px]">Aucun portrait</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setPersonaPortraitModalOpen(true)}
                  className="w-full px-2.5 py-1.5 story-accent-soft border hover:brightness-115 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" /> Portrait IA
                </button>
                <label className="w-full px-2.5 py-1 story-surface border hover:brightness-125 rounded-lg text-[11px] text-slate-300 flex items-center justify-center gap-1 cursor-pointer">
                  <Upload className="w-3 h-3" /> Importer
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadPersonaAvatar}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Nom de votre Persona
                  </label>
                  <input
                    type="text"
                    value={resolvedSuggestedPersona.name}
                    onChange={(e) => updateSuggestedPersona({ name: e.target.value })}
                    placeholder="Ex: Maître Ethan Cross..."
                    className="w-full bg-black/45 border story-border rounded-lg px-3 py-2 text-xs text-white font-semibold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Description physique
                    </label>
                    <ExpandableTextarea
                      modalTitle="Persona IA — Description physique"
                      rows={3}
                      value={resolvedSuggestedPersona.physicalDescription}
                      onChange={(e) =>
                        updateSuggestedPersona({ physicalDescription: e.target.value })
                      }
                      className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Personnalité & Tempérament
                    </label>
                    <ExpandableTextarea
                      modalTitle="Persona IA — Personnalité"
                      rows={3}
                      value={resolvedSuggestedPersona.personalityTraits}
                      onChange={(e) =>
                        updateSuggestedPersona({ personalityTraits: e.target.value })
                      }
                      className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Histoire personnelle
                  </label>
                  <ExpandableTextarea
                    modalTitle="Persona IA — Histoire personnelle"
                    rows={2}
                    value={resolvedSuggestedPersona.personalHistory}
                    onChange={(e) => updateSuggestedPersona({ personalHistory: e.target.value })}
                    className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Position de départ
                    </label>
                    <ExpandableTextarea
                      modalTitle="Persona IA — Position de départ"
                      rows={2}
                      value={resolvedSuggestedPersona.startPosition}
                      onChange={(e) => updateSuggestedPersona({ startPosition: e.target.value })}
                      className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Position finale / Objectif
                    </label>
                    <ExpandableTextarea
                      modalTitle="Persona IA — Position finale"
                      rows={2}
                      value={resolvedSuggestedPersona.endPosition}
                      onChange={(e) => updateSuggestedPersona({ endPosition: e.target.value })}
                      className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modale Portrait IA pour n'importe lequel des 1 à 3 personnages générés */}
      {targetPortraitChar && portraitTargetIdx !== null && (
        <PortraitGeneratorModal
          isOpen={true}
          onClose={() => setPortraitTargetIdx(null)}
          roleLabel="Personnage"
          name={targetPortraitChar.name}
          physicalDescription={targetPortraitChar.visualTraits || targetPortraitChar.shortDescription}
          personality={targetPortraitChar.personality}
          contextHint={draft.world.name}
          currentAvatarUrl={targetPortraitChar.avatarUrl}
          settings={settings}
          onApplyPortrait={(url) => {
            updateCharacter(portraitTargetIdx, { avatarUrl: url });
            onStatusMessage?.({
              type: 'success',
              text: `Portrait de ${targetPortraitChar.name} mis à jour.`,
            });
          }}
        />
      )}

      {/* Modale Portrait IA pour le Persona suggéré */}
      {showPersonaTab && personaPortraitModalOpen && (
        <PortraitGeneratorModal
          isOpen={true}
          onClose={() => setPersonaPortraitModalOpen(false)}
          roleLabel="Persona"
          name={resolvedSuggestedPersona.name}
          physicalDescription={resolvedSuggestedPersona.physicalDescription}
          personality={resolvedSuggestedPersona.personalityTraits}
          contextHint={resolvedSuggestedPersona.startPosition || draft.world.name}
          initialExtraMood={resolvedSuggestedPersona.portraitMoodPrompt || ''}
          currentAvatarUrl={resolvedSuggestedPersona.avatarUrl}
          settings={settings}
          onApplyPortrait={(url, extraMood) => {
            updateSuggestedPersona({ avatarUrl: url, portraitMoodPrompt: extraMood });
            onStatusMessage?.({
              type: 'success',
              text: `Portrait du Persona ${resolvedSuggestedPersona.name || 'IA'} généré.`,
            });
          }}
        />
      )}
    </div>
  );
};
