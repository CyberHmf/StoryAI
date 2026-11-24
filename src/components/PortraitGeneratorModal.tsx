import React, { useEffect, useState } from 'react';
import { ApiSettings } from '../types';
import { ExpandableTextarea } from './ExpandableTextarea';
import { useImageLightbox } from './ImageLightbox';
import { buildNativePortraitPrompt } from '../utils/portraitPrompt';
import { preparePortraitReferenceForImg2Img } from '../utils/imageUtils';
import {
  AlertCircle,
  Check,
  RefreshCw,
  Sparkles,
  User,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';

interface PortraitGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  roleLabel: 'Persona' | 'Personnage';
  name: string;
  physicalDescription?: string;
  personality?: string;
  contextHint?: string;
  initialExtraMood?: string;
  currentAvatarUrl?: string;
  settings: ApiSettings;
  onApplyPortrait: (imageUrl: string, extraMoodPrompt: string) => void;
}

export const PortraitGeneratorModal: React.FC<PortraitGeneratorModalProps> = ({
  isOpen,
  onClose,
  roleLabel,
  name,
  physicalDescription,
  personality,
  contextHint,
  initialExtraMood = '',
  currentAvatarUrl,
  settings,
  onApplyPortrait,
}) => {
  const { openLightbox } = useImageLightbox();
  const [extraMoodPrompt, setExtraMoodPrompt] = useState(initialExtraMood);
  const [finalPrompt, setFinalPrompt] = useState('');
  const [promptManuallyEdited, setPromptManuallyEdited] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '3:4' | '4:3' | '16:9'>('1:1');
  const [preserveCurrentFace, setPreserveCurrentFace] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setExtraMoodPrompt(initialExtraMood);
    setPromptManuallyEdited(false);
    setPreserveCurrentFace(false);
    setPreviewUrl(null);
    setErrorMsg(null);
  }, [isOpen, initialExtraMood]);

  useEffect(() => {
    if (!isOpen || promptManuallyEdited) return;
    setFinalPrompt(
      buildNativePortraitPrompt({
        roleLabel,
        name,
        physicalDescription,
        personality,
        contextHint,
        extraMoodPrompt,
      })
    );
  }, [
    isOpen,
    promptManuallyEdited,
    roleLabel,
    name,
    physicalDescription,
    personality,
    contextHint,
    extraMoodPrompt,
  ]);

  if (!isOpen) return null;

  const activeModelLabel =
    settings.imageProvider === 'nanogpt'
      ? `NanoGPT · ${settings.nanogptImageModel || 'qwen-image'}`
      : settings.imageProvider === 'openrouter'
      ? `OpenRouter · ${settings.openrouterImageModel || 'image'}`
      : `Gemini · ${settings.geminiImageModel || 'gemini-3.1-flash-lite-image'}`;

  const handleGenerate = async () => {
    const promptToSend = finalPrompt.trim();
    if (!promptToSend) {
      setErrorMsg('Le prompt de génération est vide. Renseignez au moins le nom ou le physique.');
      return;
    }
    setErrorMsg(null);
    setGenerating(true);
    try {
      const refSource = preserveCurrentFace ? (previewUrl || currentAvatarUrl) : '';
      let referenceImages: { name: string; url: string; visualTraits?: string }[] | undefined;
      if (refSource) {
        const croppedFaceUrl = await preparePortraitReferenceForImg2Img(refSource);
        referenceImages = [
          {
            name: name.trim() || roleLabel,
            url: croppedFaceUrl,
            visualTraits: physicalDescription?.trim() || undefined,
          },
        ];
      }

      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptToSend,
          imageProvider: settings.imageProvider,
          nanogptKey: settings.nanogptKey || undefined,
          nanogptImageModel: settings.nanogptImageModel,
          openrouterKey: settings.openrouterKey || undefined,
          openrouterImageModel: settings.openrouterImageModel,
          geminiKey: settings.geminiKey || undefined,
          geminiImageModel: settings.geminiImageModel,
          referenceImages,
          aspectRatio,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Échec de génération du portrait.');
      if (data.imageUrl) {
        setPreviewUrl(data.imageUrl);
      }
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="story-surface-alt border rounded-2xl max-w-3xl w-full p-6 space-y-5 my-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b story-border pb-4">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Wand2 className="w-5 h-5 story-accent-text" />
              Générer le portrait — {name.trim() || roleLabel}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Prompt assemblé nativement depuis vos champs Physique & Personnalité · Moteur :{' '}
              <strong className="text-slate-200">{activeModelLabel}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg bg-black/40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-800 text-rose-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-5">
          {/* Aperçu portrait + ratio */}
          <div className="space-y-3">
            <div className="relative aspect-square w-full rounded-xl overflow-hidden border story-border bg-black/50 flex items-center justify-center">
              {previewUrl || currentAvatarUrl ? (
                <img
                  src={previewUrl || currentAvatarUrl}
                  alt={name || roleLabel}
                  referrerPolicy="no-referrer"
                  onClick={() =>
                    openLightbox({
                      url: previewUrl || currentAvatarUrl || '',
                      title: name.trim() || roleLabel,
                      subtitle: 'Aperçu du portrait',
                    })
                  }
                  title="Cliquer pour agrandir"
                  className="w-full h-full object-cover object-top cursor-zoom-in hover:brightness-110 transition-all"
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-1.5 text-slate-500">
                  <User className="w-12 h-12 text-slate-600" />
                  <span className="text-[11px]">Aucun portrait</span>
                </div>
              )}
              {generating && (
                <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2 text-xs text-white">
                  <RefreshCw className="w-5 h-5 animate-spin story-accent-text" />
                  <span>Génération en cours...</span>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] text-slate-400">Format d’image :</span>
              <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                {(['1:1', '3:4', '4:3', '16:9'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectRatio(ratio)}
                    className={`py-1 rounded-lg border font-mono-tabular cursor-pointer ${
                      aspectRatio === ratio
                        ? 'story-accent-soft font-semibold'
                        : 'bg-black/35 story-border text-slate-400'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>

            {(previewUrl || currentAvatarUrl) && (
              <label className="flex items-start gap-2 p-2.5 rounded-xl bg-black/35 border story-border cursor-pointer hover:brightness-110">
                <input
                  type="checkbox"
                  checked={preserveCurrentFace}
                  onChange={(e) => setPreserveCurrentFace(e.target.checked)}
                  className="accent-violet-500 mt-0.5 shrink-0"
                />
                <span className="text-[11px] text-slate-300 leading-snug">
                  <strong className="text-white flex items-center gap-1">
                    <UserCheck className="w-3 h-3 story-accent-text" />
                    Conserver le visage actuel
                  </strong>
                  Recadre le visage en référence img2img pour garder les traits.
                </span>
              </label>
            )}
          </div>

          {/* Champs sources + ajout ambiance + prompt final */}
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] bg-black/30 border story-border rounded-xl p-3">
              <div>
                <span className="font-semibold text-slate-300 block">Physique détecté :</span>
                <p className="text-slate-400 line-clamp-2 mt-0.5">
                  {physicalDescription?.trim() || 'Non renseigné — complétez la fiche ou le prompt ci-dessous.'}
                </p>
              </div>
              <div>
                <span className="font-semibold text-slate-300 block">Personnalité / Expression :</span>
                <p className="text-slate-400 line-clamp-2 mt-0.5">
                  {personality?.trim() || 'Non renseignée.'}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1">
                Prompt en + (ambiance de fond, décor, lumière, style artistique)
              </label>
              <ExpandableTextarea
                rows={2}
                value={extraMoodPrompt}
                onChange={(e) => {
                  setExtraMoodPrompt(e.target.value);
                  setPromptManuallyEdited(false);
                }}
                placeholder="Ex: ruelle brumeuse éclairée aux lanternes, pluie fine, peinture à l’huile réaliste, clair-obscur..."
                className="w-full bg-black/45 border story-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-200">
                  Prompt final envoyé au générateur
                </label>
                {promptManuallyEdited && (
                  <button
                    type="button"
                    onClick={() => setPromptManuallyEdited(false)}
                    className="text-[11px] story-accent-text hover:underline cursor-pointer"
                  >
                    Recomposer depuis la fiche
                  </button>
                )}
              </div>
              <ExpandableTextarea
                modalTitle="Prompt final envoyé au générateur"
                rows={4}
                value={finalPrompt}
                onChange={(e) => {
                  setPromptManuallyEdited(true);
                  setFinalPrompt(e.target.value);
                }}
                className="w-full bg-black/45 border story-border rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none font-mono leading-relaxed"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t story-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 story-surface border text-slate-200 rounded-xl text-xs font-medium cursor-pointer"
          >
            Fermer
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerate}
              className="px-4 py-2 story-accent-soft border hover:brightness-115 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {generating ? 'Génération...' : previewUrl ? 'Régénérer' : 'Lancer la génération'}
            </button>

            {previewUrl && (
              <button
                type="button"
                onClick={() => {
                  onApplyPortrait(previewUrl, extraMoodPrompt);
                  onClose();
                }}
                className="px-5 py-2 story-accent-btn rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> Valider ce portrait
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
