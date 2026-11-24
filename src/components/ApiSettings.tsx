import React, { useEffect, useState } from 'react';
import { ApiSettings as ApiSettingsType, ServerKeyStatus } from '../types';
import { stripSecretsFromSettings } from '../utils/storage';
import { ProviderModelPicker } from './ProviderModelPicker';
import {
  Key,
  Save,
  CheckCircle2,
  AlertCircle,
  Download,
  Upload,
  RotateCcw,
  Sliders,
  Server,
  Smartphone,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';

interface ApiSettingsProps {
  settings: ApiSettingsType;
  serverKeyStatus: ServerKeyStatus;
  onServerKeyStatusChange: (next: ServerKeyStatus) => void;
  onSaveSettings: (newSettings: ApiSettingsType) => void;
  onExportData: () => void;
  onImportData: (jsonStr: string) => void;
  onResetScenario: () => void;
  onFullReset: () => void;
  onRestartOnboarding: () => void;
  onRefreshFromServer: () => Promise<boolean>;
  lastServerSyncAt?: number | null;
  authProtected?: boolean;
}

export const ApiSettingsComponent: React.FC<ApiSettingsProps> = ({
  settings,
  serverKeyStatus,
  onServerKeyStatusChange,
  onSaveSettings,
  onExportData,
  onImportData,
  onResetScenario,
  onFullReset,
  onRestartOnboarding,
  onRefreshFromServer,
  lastServerSyncAt,
  authProtected = false,
}) => {
  const [form, setForm] = useState<ApiSettingsType>(settings);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [testing, setTesting] = useState(false);
  const [refreshingServer, setRefreshingServer] = useState(false);
  const [confirmScenarioResetOpen, setConfirmScenarioResetOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  useEffect(() => {
    setForm((prev) => ({
      ...settings,
      openrouterKey: prev.openrouterKey || settings.openrouterKey || '',
      groqKey: prev.groqKey || settings.groqKey || '',
      nanogptKey: prev.nanogptKey || settings.nanogptKey || '',
      geminiKey: prev.geminiKey || settings.geminiKey || '',
    }));
  }, [settings]);

  const handleChange = <K extends keyof ApiSettingsType>(field: K, value: ApiSettingsType[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const syncTypedKeysToVault = async (target: ApiSettingsType) => {
    const payload: Record<string, string> = {};
    if (target.openrouterKey?.trim()) payload.openrouterKey = target.openrouterKey.trim();
    if (target.groqKey?.trim()) payload.groqKey = target.groqKey.trim();
    if (target.nanogptKey?.trim()) payload.nanogptKey = target.nanogptKey.trim();
    if (target.geminiKey?.trim()) payload.geminiKey = target.geminiKey.trim();

    if (Object.keys(payload).length === 0) return;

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
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await syncTypedKeysToVault(form);
    } catch {
      // ignore offline
    }
    const clean = stripSecretsFromSettings({ ...form, onboardingCompleted: true });
    setForm(clean);
    onSaveSettings(clean);
    setStatusMessage({
      type: 'success',
      text: 'Paramètres sauvegardés et clés API sécurisées dans le coffre serveur.',
    });
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setStatusMessage(null);
    try {
      const apiKey =
        form.provider === 'openrouter'
          ? form.openrouterKey
          : form.provider === 'groq'
          ? form.groqKey
          : form.provider === 'nanogpt'
          ? form.nanogptKey
          : form.geminiKey;
      const model =
        form.provider === 'openrouter'
          ? form.openrouterModel
          : form.provider === 'groq'
          ? form.groqModel
          : form.provider === 'nanogpt'
          ? form.nanogptModel
          : form.geminiModel;

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: form.provider,
          apiKey,
          model,
          messages: [{ role: 'user', content: 'Dis bonjour en français en trois mots.' }],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Connexion refusée');
      setStatusMessage({
        type: 'success',
        text: `Connexion LLM réussie (${model}) : « ${data.text} »`,
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: `Échec du test : ${err.message}`,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        onImportData(content);
        setStatusMessage({ type: 'success', text: 'Sauvegarde importée avec succès !' });
      } catch (err: any) {
        setStatusMessage({ type: 'error', text: `Échec de l’import : ${err.message}` });
      }
    };
    reader.readAsText(file);
  };

  const handleRefreshFromServer = async () => {
    setRefreshingServer(true);
    setStatusMessage(null);
    try {
      const ok = await onRefreshFromServer();
      if (ok) {
        setStatusMessage({
          type: 'success',
          text: 'État complet rechargé depuis le serveur (salons, personnages, fiches, jauges et réglages à jour).',
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: 'Impossible de contacter le serveur pour recharger l’état.',
        });
      }
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Erreur lors de la synchronisation avec le serveur.',
      });
    } finally {
      setRefreshingServer(false);
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-8 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src="/logo.png"
            alt="StoryAI"
            className="w-10 h-10 rounded-xl object-cover border border-white/10 shadow-md shrink-0"
          />
          <div>
            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
              <Key className="w-5 h-5 story-accent-text" />
              Clés API, Modèles LLM & Images
            </h2>
            <p className="text-slate-400 text-sm mt-0.5">
              Vérification automatique des clés, capacités des modèles (Outils, Vision, Thinking) et gestion séparée des générateurs d’images.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRestartOnboarding}
          className="px-4 py-2 story-surface border hover:brightness-125 text-slate-200 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          Relancer l’assistant guidé
        </button>
      </div>

      {statusMessage && (
        <div
          className={`p-4 rounded-xl flex items-center gap-3 border ${
            statusMessage.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
              : 'bg-rose-950/40 border-rose-800/60 text-rose-300'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span className="text-sm font-medium">{statusMessage.text}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-8">
        {/* SECTION 1 : CLÉS & MODÈLES LLM PAR TÂCHE */}
        <section className="story-surface-alt border rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="border-b story-border pb-3">
            <h3 className="text-base font-bold text-white">
              Section 1 · Clés API & Modèles LLM (Roleplay & Analyse mémoire)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Dès que vous saisissez une clé, les modèles compatibles et leurs pré-conditions sont récupérés automatiquement.
            </p>
          </div>

          <ProviderModelPicker
            settings={form}
            onChange={setForm}
            serverKeyStatus={serverKeyStatus}
            onServerKeyStatusChange={onServerKeyStatusChange}
            mode="llm"
          />
        </section>

        {/* SECTION 2 : CONFIGURATION SÉPARÉE DES MODÈLES IMAGES */}
        <section className="story-surface-alt border rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="border-b story-border pb-3">
            <h3 className="text-base font-bold text-white">
              Section 2 · Modèles de Génération d’Images & Persévérance
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Réutilise vos clés NanoGPT, OpenRouter ou Gemini pour identifier les modèles inclus (ex: Qwen-Image, HiDream, Chroma, Z-Image Turbo) vs payants et le support des portraits en entrée.
            </p>
          </div>

          <ProviderModelPicker
            settings={form}
            onChange={setForm}
            serverKeyStatus={serverKeyStatus}
            onServerKeyStatusChange={onServerKeyStatusChange}
            mode="image"
          />
        </section>

        {/* SECTION 3 : PARAMÈTRES DE GÉNÉRATION TEXTE */}
        <div className="story-surface border rounded-2xl p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-300 mb-2">
              <span className="flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 story-accent-text" /> Température créative
              </span>
              <span className="font-mono-tabular story-accent-text">{form.temperature}</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="1.5"
              step="0.05"
              value={form.temperature}
              onChange={(e) => handleChange('temperature', parseFloat(e.target.value))}
              className="w-full story-range"
            />
          </div>
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-300 mb-2">
              <span>Plafond de tokens par réponse</span>
              <span className="font-mono-tabular story-accent-text">{form.maxTokens} tokens</span>
            </div>
            <input
              type="range"
              min="300"
              max="4096"
              step="100"
              value={form.maxTokens}
              onChange={(e) => handleChange('maxTokens', parseInt(e.target.value, 10))}
              className="w-full story-range"
            />
          </div>
        </div>

        {/* SECTION 4 : SAUVEGARDE SERVEUR & MULTI-APPAREILS (CAS A) */}
        <section className="story-surface-alt border rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b story-border pb-3">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Server className="w-4 h-4 story-accent-text" />
                Section 4 · Synchronisation Serveur (PC ↔ Smartphone) &amp; Sauvegardes JSON
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Toutes vos données (histoires, personnages, états en direct, clés et images) sont persistées sur votre serveur privé (<code className="text-slate-300">data/</code>).
              </p>
            </div>
            {lastServerSyncAt && (
              <span className="text-[11px] text-emerald-300 font-mono-tabular whitespace-nowrap">
                Dernière synchro serveur :{' '}
                {new Date(lastServerSyncAt).toLocaleString('fr-FR', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
            <div className="p-3.5 rounded-xl bg-black/35 border story-border space-y-1.5">
              <div className="font-semibold text-white flex items-center gap-2">
                <Smartphone className="w-3.5 h-3.5 story-accent-text shrink-0" />
                <span>Continuer sur PC ou Smartphone</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Ouvrez exactement la même adresse StoryAI sur votre ordinateur et sur votre mobile : les deux appareils lisent et enregistrent automatiquement dans le même dossier serveur (<code className="text-slate-200">app_state.json</code> &amp; <code className="text-slate-200">images/</code>). Si un onglet est resté ouvert, il se rafraîchit au retour ou via le bouton ci-dessous.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-black/35 border story-border space-y-1.5">
              <div className="font-semibold text-white flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Accès sécurisé ({authProtected ? 'AUTH_TOKEN actif' : 'Mode local / ouvert'})</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                {authProtected
                  ? 'Votre instance est protégée par AUTH_TOKEN : seuls les appareils authentifiés accèdent à votre coffre de clés et vos histoires.'
                  : 'Pour exposer StoryAI à distance sur smartphone (VPN, reverse proxy HTTPS), définissez AUTH_TOKEN dans votre fichier .env ou docker-compose.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={refreshingServer}
              onClick={handleRefreshFromServer}
              className="px-4 py-2 story-accent-btn rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingServer ? 'animate-spin' : ''}`} />
              {refreshingServer ? 'Synchronisation...' : 'Recharger depuis le serveur'}
            </button>

            <span className="text-[11px] text-slate-400">
              Utilisez « Exporter / Importer JSON » ci-dessous pour archiver ou déplacer vos histoires vers un autre serveur.
            </span>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t story-border">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="px-6 py-2.5 story-accent-btn rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" /> Enregistrer les réglages
            </button>
            <button
              type="button"
              disabled={testing}
              onClick={handleTestConnection}
              className="px-4 py-2.5 story-surface border hover:brightness-125 text-slate-200 rounded-xl text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              {testing ? 'Test en cours...' : 'Tester une réponse Roleplay'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExportData}
              className="px-4 py-2.5 story-surface border hover:brightness-125 text-slate-200 rounded-xl text-sm font-medium flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 story-accent-text" /> Exporter JSON
            </button>
            <label className="px-4 py-2.5 story-surface border hover:brightness-125 text-slate-200 rounded-xl text-sm font-medium flex items-center gap-2 cursor-pointer">
              <Upload className="w-4 h-4 story-accent-text" /> Importer JSON
              <input type="file" accept=".json" onChange={handleFileImport} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => setConfirmScenarioResetOpen(true)}
              className="px-4 py-2.5 bg-amber-950/40 hover:bg-amber-900/50 border border-amber-700/60 text-amber-200 rounded-xl text-sm font-medium flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Reset Scénario
            </button>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="px-4 py-2.5 bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800/70 text-rose-300 rounded-xl text-sm font-medium flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Reset Full
            </button>
          </div>
        </div>
      </form>

      {/* Modale de confirmation Reset Scénario (conserve modèles & Persona) */}
      {confirmScenarioResetOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="story-surface border rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-white">Réinitialiser le scénario de départ ?</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Cette action restaure uniquement les <strong>salons</strong>, <strong>personnages</strong>,{' '}
              <strong>groupes</strong> et <strong>mondes &amp; lorebooks</strong> de départ (Néo-Paris 2188).
            </p>
            <p className="text-xs text-emerald-300 bg-emerald-950/35 border border-emerald-800/50 rounded-xl p-3">
              Vos clés API, modèles LLM / Images sélectionnés, réglages serveur et votre Persona joueur sont intégralement conservés.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmScenarioResetOpen(false)}
                className="px-4 py-2 bg-zinc-800 text-slate-200 rounded-xl text-sm cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmScenarioResetOpen(false);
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

      {/* Modale de confirmation Reset Full */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="story-surface border rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-white">Confirmer le Reset Full</h3>
            <p className="text-sm text-slate-400">
              Cette action efface toutes vos clés API locales, personnages personnalisés, personas,
              groupes, mondes et discussions, puis relance l’assistant de configuration initiale.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-2 bg-zinc-800 text-slate-200 rounded-xl text-sm cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmResetOpen(false);
                  onFullReset();
                }}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-sm font-semibold cursor-pointer"
              >
                Tout réinitialiser
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
