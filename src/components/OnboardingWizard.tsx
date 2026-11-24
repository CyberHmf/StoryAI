import React, { useState } from 'react';
import {
  ApiSettings,
  Character,
  GeneratedScenarioDraft,
  Persona,
  ServerKeyStatus,
} from '../types';
import { compressImageFileToDataUrl } from '../utils/imageUtils';
import { hasAnyConfiguredApiKey, stripSecretsFromSettings } from '../utils/storage';
import { ProviderModelPicker } from './ProviderModelPicker';
import { PortraitGeneratorModal } from './PortraitGeneratorModal';
import { ScenarioAiStudio } from './ScenarioAiStudio';
import { ExpandableTextarea } from './ExpandableTextarea';
import { useImageLightbox } from './ImageLightbox';
import {
  User,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Upload,
  Sparkles,
  Check,
  Cpu,
  Image as ImageIcon,
  Wand2,
  Trash2,
  RotateCcw,
} from 'lucide-react';

interface OnboardingWizardProps {
  initialSettings: ApiSettings;
  initialPersona: Persona;
  serverKeyStatus: ServerKeyStatus;
  onServerKeyStatusChange: (next: ServerKeyStatus) => void;
  onComplete: (result: {
    settings: ApiSettings;
    persona?: Persona;
    firstCharacter?: Character;
    generatedScenario?: GeneratedScenarioDraft;
    startBlankWorkspace?: boolean;
  }) => void;
  onImportJson: (jsonStr: string) => void;
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  initialSettings,
  initialPersona,
  serverKeyStatus,
  onServerKeyStatusChange,
  onComplete,
  onImportJson,
}) => {
  const { openLightbox } = useImageLightbox();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [configSubTab, setConfigSubTab] = useState<'llm' | 'image'>('llm');

  // Étape 1 : Clés, LLM & Modèles Images
  const [settingsForm, setSettingsForm] = useState<ApiSettings>(initialSettings);
  const [testStatus, setTestStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [testing, setTesting] = useState(false);

  // Étapes 2 & 3 : Brouillon du scénario généré via IA One-Shot (ou contournement manuel)
  const [scenarioDraft, setScenarioDraft] = useState<GeneratedScenarioDraft | null>(null);
  const [manualWorkspaceMode, setManualWorkspaceMode] = useState<'demo' | 'blank'>('demo');

  const isGhostDemoPersona = initialPersona?.id === 'persona-ghost';

  const createBlankPersona = (accentColor: Persona['accentColor'] = 'sky'): Persona => ({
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
    accentColor,
  });

  const createDemoPersona = (): Persona => ({
    id: initialPersona?.id || 'persona-ghost',
    name: initialPersona?.name === 'Voyageur' ? '' : initialPersona?.name || 'Le Fantôme',
    description: initialPersona?.description || '',
    physicalDescription: initialPersona?.physicalDescription || initialPersona?.description || '',
    personalityTraits: initialPersona?.personalityTraits || '',
    personalHistory: initialPersona?.personalHistory || '',
    startPosition: initialPersona?.startPosition || initialPersona?.scenario || '',
    endPosition: initialPersona?.endPosition || '',
    portraitMoodPrompt: initialPersona?.portraitMoodPrompt || '',
    scenario: initialPersona?.scenario || '',
    avatarUrl:
      initialPersona?.avatarUrl || '/src/assets/images/portrait_fantome_cyberpunk_1795007668216.jpg',
    accentColor: initialPersona?.accentColor || 'sky',
  });

  const buildPersonaFromSuggestion = (draft: GeneratedScenarioDraft): Persona => {
    const sp = draft.suggestedPersona;
    const startPos = sp?.startPosition?.trim() || draft.suggestedPersonaStart?.trim() || '';
    const endPos = sp?.endPosition?.trim() || draft.suggestedPersonaEnd?.trim() || '';
    const phys = sp?.physicalDescription?.trim() || '';
    const pers = sp?.personalityTraits?.trim() || '';
    return {
      id: 'persona-' + Date.now(),
      name: sp?.name?.trim() || '',
      description: [phys, pers].filter(Boolean).join(' — '),
      physicalDescription: phys,
      personalityTraits: pers,
      personalHistory: sp?.personalHistory?.trim() || '',
      startPosition: startPos,
      endPosition: endPos,
      portraitMoodPrompt: '',
      scenario: startPos,
      avatarUrl: '',
      accentColor: 'sky',
    };
  };

  // Étape 4 : Persona Joueur (vierge par défaut si la seule fiche existante est le Persona démo Néo-Paris)
  const [personaForm, setPersonaForm] = useState<Persona>(() =>
    isGhostDemoPersona ? createBlankPersona() : createDemoPersona()
  );
  const [personaEdited, setPersonaEdited] = useState(false);

  const [personaPortraitOpen, setPersonaPortraitOpen] = useState(false);

  const hasAtLeastOneKey = hasAnyConfiguredApiKey(settingsForm, serverKeyStatus);

  const activeImageModelLabel =
    settingsForm.imageProvider === 'nanogpt'
      ? `NanoGPT · ${settingsForm.nanogptImageModel || 'qwen-image'}`
      : settingsForm.imageProvider === 'openrouter'
      ? `OpenRouter · ${settingsForm.openrouterImageModel || 'image'}`
      : `Gemini · ${settingsForm.geminiImageModel || 'gemini-3.1-flash-lite-image'}`;

  const handleTestConnection = async () => {
    setTesting(true);
    setTestStatus(null);
    try {
      const apiKey =
        settingsForm.provider === 'openrouter'
          ? settingsForm.openrouterKey
          : settingsForm.provider === 'groq'
          ? settingsForm.groqKey
          : settingsForm.provider === 'nanogpt'
          ? settingsForm.nanogptKey
          : settingsForm.geminiKey;
      const model =
        settingsForm.provider === 'openrouter'
          ? settingsForm.openrouterModel
          : settingsForm.provider === 'groq'
          ? settingsForm.groqModel
          : settingsForm.provider === 'nanogpt'
          ? settingsForm.nanogptModel
          : settingsForm.geminiModel;

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: settingsForm.provider,
          apiKey: apiKey?.trim() || undefined,
          model,
          messages: [{ role: 'user', content: 'Réponds uniquement : Connexion opérationnelle.' }],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Échec de connexion.');
      setTestStatus({
        type: 'success',
        text: `Modèle LLM joignable (${model}) : « ${data.text.slice(0, 80)} »`,
      });
    } catch (err: any) {
      setTestStatus({ type: 'error', text: err.message });
    } finally {
      setTesting(false);
    }
  };

  const syncKeysToServerVault = async () => {
    const payload: Record<string, string> = {};
    if (settingsForm.openrouterKey?.trim()) payload.openrouterKey = settingsForm.openrouterKey.trim();
    if (settingsForm.groqKey?.trim()) payload.groqKey = settingsForm.groqKey.trim();
    if (settingsForm.nanogptKey?.trim()) payload.nanogptKey = settingsForm.nanogptKey.trim();
    if (settingsForm.geminiKey?.trim()) payload.geminiKey = settingsForm.geminiKey.trim();
    if (Object.keys(payload).length === 0) return;
    try {
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const next = await res.json();
        onServerKeyStatusChange({
          hasOpenrouterKey: Boolean(next.hasOpenrouterKey),
          hasGroqKey: Boolean(next.hasGroqKey),
          hasNanogptKey: Boolean(next.hasNanogptKey),
          hasGeminiKey: Boolean(next.hasGeminiKey),
        });
      }
    } catch {
      // ignore offline
    }
  };

  const handleStep1Next = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAtLeastOneKey) {
      setTestStatus({
        type: 'error',
        text: 'Veuillez renseigner au moins une clé API valide (OpenRouter, Groq, NanoGPT ou Gemini) pour continuer.',
      });
      return;
    }
    await syncKeysToServerVault();
    setTestStatus(null);
    setStep(2);
  };

  const handleUploadPersonaImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setPersonaEdited(true);
      setPersonaForm((prev) => ({ ...prev, avatarUrl: dataUrl }));
    } catch (err: any) {
      setTestStatus({ type: 'error', text: err.message });
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        onImportJson(ev.target?.result as string);
      } catch (err: any) {
        setTestStatus({ type: 'error', text: `Import invalide : ${err.message}` });
      }
    };
    reader.readAsText(file);
  };

  const buildSyncedPersona = (raw: Persona): Persona => {
    const phys = raw.physicalDescription?.trim() || '';
    const pers = raw.personalityTraits?.trim() || '';
    const summaryDesc =
      [phys, pers].filter(Boolean).join(' — ') || raw.description || 'Explorateur curieux.';
    const startPos = raw.startPosition?.trim() || raw.scenario || '';
    return {
      ...raw,
      name: raw.name.trim() || 'Voyageur',
      description: summaryDesc,
      scenario: startPos,
    };
  };

  const handleFinishAll = async (useDemoScenario = false, forceDefaultPersona = false) => {
    await syncKeysToServerVault();
    const finalSettings: ApiSettings = stripSecretsFromSettings({
      ...settingsForm,
      onboardingCompleted: true,
    });
    const defaultFallbackName =
      !scenarioDraft && manualWorkspaceMode === 'demo' && isGhostDemoPersona
        ? 'Le Fantôme'
        : 'Voyageur';
    const validPersona = buildSyncedPersona(
      forceDefaultPersona && !personaForm.name.trim()
        ? { ...personaForm, name: defaultFallbackName }
        : personaForm
    );

    onComplete({
      settings: finalSettings,
      persona: validPersona,
      generatedScenario: useDemoScenario ? undefined : scenarioDraft || undefined,
      startBlankWorkspace: !scenarioDraft && manualWorkspaceMode === 'blank',
    });
  };

  const steps = [
    { id: 1 as const, label: '1. Modèles LLM & Images' },
    { id: 2 as const, label: '2. Création IA Scénario' },
    { id: 3 as const, label: '3. Validation & Retouche' },
    { id: 4 as const, label: '4. Mon Persona' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="story-surface-alt border rounded-2xl max-w-7xl w-full p-6 md:p-8 space-y-6 my-6 md:my-0 shadow-2xl">
        {/* En-tête + Barre de progression en 4 étapes */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b story-border pb-5">
          <div className="flex items-center gap-3.5">
            <img
              src="/logo.png"
              alt="Logo StoryAI"
              className="w-12 h-12 rounded-xl object-cover border border-white/15 shadow-lg shrink-0"
            />
            <div>
              <h2 className="text-xl font-bold text-white">
                Configuration & Création d’Univers StoryAI
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Configurez vos modèles, générez monde + lorebooks + casting en One-Shot, puis incarnez votre Persona.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
            {steps.map((s, idx) => {
              const canJump =
                s.id < step || (s.id === 3 && Boolean(scenarioDraft));
              return (
                <React.Fragment key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (canJump) {
                        setTestStatus(null);
                        setStep(s.id);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition-colors ${
                      step === s.id
                        ? 'story-accent-btn font-semibold'
                        : step > s.id || canJump
                        ? 'text-emerald-300 bg-emerald-950/50 border border-emerald-800/60 cursor-pointer'
                        : 'text-slate-500 bg-black/35 border story-border cursor-default'
                    }`}
                  >
                    {s.label}
                  </button>
                  {idx < steps.length - 1 && <span className="text-slate-700">/</span>}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {testStatus && (
          <div
            className={`p-3.5 rounded-xl flex items-center gap-2.5 text-xs border ${
              testStatus.type === 'success'
                ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
                : 'bg-rose-950/40 border-rose-800/60 text-rose-300'
            }`}
          >
            {testStatus.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{testStatus.text}</span>
          </div>
        )}

        {/* ÉTAPE 1 : CONFIGURATION INITIALE (LLM + MODÈLES IMAGES) */}
        {step === 1 && (
          <form onSubmit={handleStep1Next} className="space-y-4 max-h-[74vh] overflow-y-auto pr-1">
            {/* Bascule claire entre LLM & Images dans la phase 1 */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-black/40 border story-border text-xs">
                <button
                  type="button"
                  onClick={() => setConfigSubTab('llm')}
                  className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors ${
                    configSubTab === 'llm'
                      ? 'story-accent-btn font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" /> Clés & Modèles Texte (LLM)
                </button>
                <button
                  type="button"
                  onClick={() => setConfigSubTab('image')}
                  className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors ${
                    configSubTab === 'image'
                      ? 'story-accent-btn font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Modèles Images
                </button>
              </div>
              <span className="text-[11px] text-slate-400">
                Image active : <strong className="text-slate-200">{activeImageModelLabel}</strong>
              </span>
            </div>

            <ProviderModelPicker
              settings={settingsForm}
              onChange={setSettingsForm}
              serverKeyStatus={serverKeyStatus}
              onServerKeyStatusChange={onServerKeyStatusChange}
              mode={configSubTab}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t story-border">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testing}
                  className="px-3.5 py-2 story-surface border hover:brightness-125 text-slate-200 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                >
                  {testing ? 'Test en cours...' : 'Tester le modèle LLM'}
                </button>
                <label className="px-3.5 py-2 story-surface border hover:brightness-125 text-slate-300 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Restaurer JSON
                  <input type="file" accept=".json" onChange={handleImportFile} className="hidden" />
                </label>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>Phase 2 : Créer le Scénario via IA</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* ÉTAPE 2 : CRÉATION DU SCÉNARIO + PERSONNAGES VIA IA (ONE-SHOT) */}
        {step === 2 && (
          <div className="space-y-4 max-h-[74vh] overflow-y-auto pr-1">
            {/* Raccourci clair pour zapper l'IA et tout créer manuellement de A à Z */}
            <div className="p-3.5 rounded-xl bg-black/35 border story-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                <span className="font-semibold text-white">Vous préférez tout créer vous-même de A à Z ?</span>{' '}
                <span className="text-slate-400">
                  Zappez le générateur IA et configurez mondes, lorebooks, fiches personnages et salons manuellement dans le studio.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setScenarioDraft(null);
                    setManualWorkspaceMode('blank');
                    if (!personaEdited) {
                      setPersonaForm(createBlankPersona());
                    }
                    setTestStatus(null);
                    setStep(4);
                  }}
                  className="px-3 py-1.5 story-surface border hover:brightness-125 text-slate-200 rounded-lg text-xs font-medium cursor-pointer"
                >
                  Passer l’IA · Atelier vierge
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScenarioDraft(null);
                    setManualWorkspaceMode('demo');
                    if (!personaEdited && isGhostDemoPersona) {
                      setPersonaForm(createDemoPersona());
                    }
                    setTestStatus(null);
                    setStep(4);
                  }}
                  className="px-3 py-1.5 story-surface border hover:brightness-125 text-slate-300 rounded-lg text-xs font-medium cursor-pointer"
                >
                  Passer · Démo Néo-Paris
                </button>
              </div>
            </div>

            <ScenarioAiStudio
              settings={settingsForm}
              serverKeyStatus={serverKeyStatus}
              mode="brief"
              onModeChange={(nextMode) => {
                if (nextMode === 'review') {
                  setPersonaEdited(false);
                  setStep(3);
                }
              }}
              draft={scenarioDraft}
              onDraftChange={setScenarioDraft}
              onStatusMessage={setTestStatus}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t story-border">
              <button
                type="button"
                onClick={() => {
                  setTestStatus(null);
                  setStep(1);
                }}
                className="px-4 py-2 story-surface border hover:brightness-125 text-slate-200 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Retour aux Modèles
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setScenarioDraft(null);
                    setManualWorkspaceMode('blank');
                    if (!personaEdited) {
                      setPersonaForm(createBlankPersona());
                    }
                    setTestStatus(null);
                    setStep(4);
                  }}
                  className="px-3.5 py-2 story-surface border hover:brightness-125 text-slate-200 rounded-xl text-xs font-medium cursor-pointer"
                >
                  Tout créer à la main (vierge)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScenarioDraft(null);
                    setManualWorkspaceMode('demo');
                    if (!personaEdited && isGhostDemoPersona) {
                      setPersonaForm(createDemoPersona());
                    }
                    setTestStatus(null);
                    setStep(4);
                  }}
                  className="px-3.5 py-2 story-surface border hover:brightness-125 text-slate-300 rounded-xl text-xs font-medium cursor-pointer"
                >
                  Utiliser la démo Néo-Paris 2188
                </button>
                {scenarioDraft && (
                  <button
                    type="button"
                    onClick={() => {
                      setTestStatus(null);
                      setStep(3);
                    }}
                    className="px-4 py-2 story-accent-soft border rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Voir le brouillon généré</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ÉTAPE 3 : MODIFICATION & VALIDATION PAR L'UTILISATEUR */}
        {step === 3 && scenarioDraft && (
          <div className="space-y-4 max-h-[74vh] overflow-y-auto pr-1">
            <ScenarioAiStudio
              settings={settingsForm}
              serverKeyStatus={serverKeyStatus}
              mode="review"
              onModeChange={(nextMode) => {
                if (nextMode === 'brief') {
                  setTestStatus(null);
                  setStep(2);
                }
              }}
              draft={scenarioDraft}
              onDraftChange={setScenarioDraft}
              onStatusMessage={setTestStatus}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t story-border">
              <button
                type="button"
                onClick={() => {
                  setTestStatus(null);
                  setStep(2);
                }}
                className="px-4 py-2 story-surface border hover:brightness-125 text-slate-200 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Retour au générateur IA
              </button>

              <button
                type="button"
                onClick={() => {
                  if (scenarioDraft && !personaEdited) {
                    setPersonaForm(buildPersonaFromSuggestion(scenarioDraft));
                  }
                  setTestStatus(null);
                  setStep(4);
                }}
                className="px-5 py-2.5 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <span>Phase 4 : Créer mon Persona</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ÉTAPE 4 : CRÉATION DU PERSONA JOUEUR */}
        {step === 4 && (
          <div className="space-y-5 max-h-[72vh] overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold story-accent-text">
                <User className="w-4 h-4" /> Phase 4 — Définissez votre Persona (le rôle que vous incarnez)
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPersonaEdited(true);
                    setPersonaForm(createBlankPersona(personaForm.accentColor || 'sky'));
                    setTestStatus(null);
                  }}
                  className="px-2.5 py-1.5 bg-black/35 hover:bg-black/55 border story-border text-slate-300 rounded-lg text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Vider tous les champs
                </button>
                <span className="text-[11px] text-slate-400">
                  Moteur portrait actif : <strong className="text-slate-200">{activeImageModelLabel}</strong>
                </span>
              </div>
            </div>

            {!scenarioDraft && (
              <div className="p-3.5 rounded-xl bg-black/35 border story-border flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-300 space-y-0.5">
                  <div className="font-semibold text-white">
                    {manualWorkspaceMode === 'blank'
                      ? 'Mode manuel (Atelier vierge de A à Z)'
                      : 'Mode manuel avec démo de départ (Néo-Paris 2188)'}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {manualWorkspaceMode === 'blank'
                      ? 'Aucun monde ni personnage pré-créé : vous créerez vos Mondes, Lorebooks, Personnages et Salons librement à la main.'
                      : 'Vous pourrez modifier, compléter ou supprimer les fiches de démonstration librement dans les onglets.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextMode = manualWorkspaceMode === 'blank' ? 'demo' : 'blank';
                    setManualWorkspaceMode(nextMode);
                    if (!personaEdited) {
                      setPersonaForm(
                        nextMode === 'demo' && isGhostDemoPersona
                          ? createDemoPersona()
                          : createBlankPersona()
                      );
                    }
                  }}
                  className="px-3 py-1.5 story-surface border hover:brightness-125 text-slate-200 rounded-lg text-xs font-medium shrink-0 cursor-pointer"
                >
                  {manualWorkspaceMode === 'blank'
                    ? 'Inclure la démo Néo-Paris'
                    : 'Démarrer à zéro (vierge)'}
                </button>
              </div>
            )}

            {scenarioDraft && (
              <div className="p-3.5 rounded-xl bg-black/35 border story-border flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-300 space-y-1 max-w-2xl">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <Wand2 className="w-3.5 h-3.5 story-accent-text" />
                    Persona suggéré par l’IA pour « {scenarioDraft.salonTitle} »
                    {scenarioDraft.suggestedPersona?.name && (
                      <span className="story-accent-text">
                        · {scenarioDraft.suggestedPersona.name}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {scenarioDraft.suggestedPersona?.startPosition ||
                      scenarioDraft.suggestedPersonaStart ||
                      'Fiche Persona adaptée à l’époque et au ton du scénario. Modifiez-la librement ou videz tout pour écrire à zéro.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setPersonaEdited(false);
                      setPersonaForm(buildPersonaFromSuggestion(scenarioDraft));
                      setTestStatus(null);
                    }}
                    className="px-3 py-1.5 story-accent-soft border hover:brightness-115 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Réappliquer la suggestion IA
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPersonaEdited(true);
                      setPersonaForm(createBlankPersona(personaForm.accentColor || 'sky'));
                      setTestStatus(null);
                    }}
                    className="px-3 py-1.5 story-surface border hover:brightness-125 text-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Écrire à zéro
                  </button>
                  {!isGhostDemoPersona && initialPersona?.name && (
                    <button
                      type="button"
                      onClick={() => {
                        setPersonaEdited(true);
                        setPersonaForm(createDemoPersona());
                        setTestStatus(null);
                      }}
                      className="px-3 py-1.5 story-surface border hover:brightness-125 text-slate-300 rounded-lg text-xs font-medium cursor-pointer"
                    >
                      Reprendre « {initialPersona.name} »
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-[176px_1fr] gap-6">
              <div className="space-y-2.5">
                {personaForm.avatarUrl ? (
                  <img
                    src={personaForm.avatarUrl}
                    alt={personaForm.name || 'Portrait Persona'}
                    referrerPolicy="no-referrer"
                    onClick={() =>
                      openLightbox({
                        url: personaForm.avatarUrl,
                        title: personaForm.name || 'Portrait Persona',
                        subtitle: 'Persona joueur',
                      })
                    }
                    title="Cliquer pour agrandir"
                    className="w-44 h-44 rounded-xl object-cover object-top border story-border bg-black/40 mx-auto cursor-zoom-in hover:brightness-110 transition-all"
                  />
                ) : (
                  <div className="w-44 h-44 rounded-xl border story-border bg-black/45 mx-auto flex flex-col items-center justify-center gap-2 text-slate-500">
                    <User className="w-12 h-12 text-slate-600" />
                    <span className="text-[11px] text-slate-500">Aucun portrait</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setPersonaPortraitOpen(true)}
                  className="w-full px-3 py-2 story-accent-soft border hover:brightness-115 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Générer le portrait</span>
                </button>
                <label className="w-full px-3 py-1.5 story-surface border hover:brightness-125 text-slate-200 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Importer une image
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadPersonaImage}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Nom de votre Persona *
                  </label>
                  <input
                    type="text"
                    value={personaForm.name}
                    onChange={(e) => {
                      setPersonaEdited(true);
                      setPersonaForm((prev) => ({ ...prev, name: e.target.value }));
                    }}
                    placeholder="Ex: Kaelen, Enquêteur des Brumes..."
                    className="w-full bg-black/45 border story-border rounded-xl px-3 py-2 text-sm text-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Description physique (utilisée pour l’histoire & persistance)
                    </label>
                    <ExpandableTextarea
                      rows={3}
                      value={personaForm.physicalDescription || ''}
                      onChange={(e) => {
                        setPersonaEdited(true);
                        setPersonaForm((prev) => ({
                          ...prev,
                          physicalDescription: e.target.value,
                        }));
                      }}
                      placeholder="Âge, carrure, cheveux, yeux, cicatrices, tenue vestimentaire..."
                      className="w-full bg-black/45 border story-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none leading-relaxed"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Personnalité (caractère, tempérament, attitude)
                    </label>
                    <ExpandableTextarea
                      rows={3}
                      value={personaForm.personalityTraits || ''}
                      onChange={(e) => {
                        setPersonaEdited(true);
                        setPersonaForm((prev) => ({
                          ...prev,
                          personalityTraits: e.target.value,
                        }));
                      }}
                      placeholder="Calme, sarcastique, loyal, rusé, impulsif..."
                      className="w-full bg-black/45 border story-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none leading-relaxed"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Histoire personnelle
                  </label>
                  <ExpandableTextarea
                    rows={2}
                    value={personaForm.personalHistory || ''}
                    onChange={(e) => {
                      setPersonaEdited(true);
                      setPersonaForm((prev) => ({
                        ...prev,
                        personalHistory: e.target.value,
                      }));
                    }}
                    placeholder="Origines, passé marquant, relations ou secrets qui guident vos choix..."
                    className="w-full bg-black/45 border story-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Position de départ
                    </label>
                    <ExpandableTextarea
                      rows={2}
                      value={personaForm.startPosition || ''}
                      onChange={(e) => {
                        setPersonaEdited(true);
                        setPersonaForm((prev) => ({
                          ...prev,
                          startPosition: e.target.value,
                          scenario: e.target.value,
                        }));
                      }}
                      placeholder="Situation initiale, lieu d’arrivée ou rôle au début de la scène..."
                      className="w-full bg-black/45 border story-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none leading-relaxed"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Position finale
                    </label>
                    <ExpandableTextarea
                      rows={2}
                      value={personaForm.endPosition || ''}
                      onChange={(e) => {
                        setPersonaEdited(true);
                        setPersonaForm((prev) => ({
                          ...prev,
                          endPosition: e.target.value,
                        }));
                      }}
                      placeholder="Objectif ultime, issue recherchée ou évolution souhaitée..."
                      className="w-full bg-black/45 border story-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none leading-relaxed"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t story-border">
              <button
                type="button"
                onClick={() => {
                  setTestStatus(null);
                  setStep(scenarioDraft ? 3 : 2);
                }}
                className="px-4 py-2 story-surface border hover:brightness-125 text-slate-200 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />{' '}
                {scenarioDraft ? 'Retour à la validation' : 'Retour au scénario'}
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleFinishAll(!scenarioDraft, true)}
                  className="px-3.5 py-2 story-surface border hover:brightness-125 text-slate-300 rounded-xl text-xs font-medium cursor-pointer"
                >
                  Créer mon Persona plus tard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!personaForm.name.trim()) {
                      setTestStatus({
                        type: 'error',
                        text: 'Veuillez donner un nom à votre Persona ou cliquez sur « Créer mon Persona plus tard ».',
                      });
                      return;
                    }
                    void handleFinishAll(!scenarioDraft);
                  }}
                  className="px-5 py-2.5 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {scenarioDraft
                      ? `Valider et ouvrir « ${scenarioDraft.salonTitle} »`
                      : manualWorkspaceMode === 'blank'
                      ? 'Ouvrir l’atelier manuel (vierge)'
                      : 'Terminer et lancer l’aventure'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modale dédiée au portrait du Persona */}
      <PortraitGeneratorModal
        isOpen={personaPortraitOpen}
        onClose={() => setPersonaPortraitOpen(false)}
        roleLabel="Persona"
        name={personaForm.name}
        physicalDescription={personaForm.physicalDescription || personaForm.description}
        personality={personaForm.personalityTraits}
        contextHint={personaForm.startPosition || scenarioDraft?.world.name || personaForm.personalHistory}
        initialExtraMood={personaForm.portraitMoodPrompt || ''}
        currentAvatarUrl={personaForm.avatarUrl}
        settings={settingsForm}
        onApplyPortrait={(url, extraMood) => {
          setPersonaEdited(true);
          setPersonaForm((prev) => ({
            ...prev,
            avatarUrl: url,
            portraitMoodPrompt: extraMood,
          }));
          setTestStatus({
            type: 'success',
            text: `Portrait du Persona généré et appliqué (${activeImageModelLabel}).`,
          });
        }}
      />
    </div>
  );
};
