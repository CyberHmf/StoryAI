import React, { useState } from 'react';
import {
  CharacterColorTheme,
  ChatSession,
  GaugeThreshold,
  KeywordCounter,
  NarratorConfig,
  StoryGauge,
} from '../types';
import { CHARACTER_COLOR_PALETTE } from '../utils/roleplayTheme';
import { evaluateGaugeThresholds, TriggeredGaugeEvent } from '../utils/contextEngine';
import { ExpandableTextarea } from './ExpandableTextarea';
import {
  BellRing,
  BookOpen,
  Clapperboard,
  Flame,
  Hash,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';

interface StoryDirectorPanelProps {
  chat: ChatSession;
  loading: boolean;
  onUpdateChat: (updated: ChatSession) => void;
  onTriggerNarrator: () => void;
  onThresholdsTriggered?: (events: TriggeredGaugeEvent[]) => void;
}

const GAUGE_PRESETS: Omit<StoryGauge, 'id'>[] = [
  {
    label: 'Relation / Confiance',
    value: 15,
    color: 'sky',
    description: 'Monte lors d’échanges sincères, d’aide mutuelle ou de loyauté ; baisse si trahison.',
    positiveKeywords: ['merci', 'confiance', 'alliance', 'ami', 'promets'],
    negativeKeywords: ['mensonge', 'trahison', 'fuis', 'mens'],
    thresholds: [
      {
        id: 'th-preset-rel',
        atValue: 75,
        direction: 'above',
        directive: 'Confiance totale acquise : partage un secret personnel ou une faiblesse cachée.',
        triggerNarrator: false,
      },
    ],
  },
  {
    label: 'Attirance',
    value: 10,
    color: 'rose',
    description: 'Monte lors de regards prolongés, proximité, confidences ou séduction.',
    positiveKeywords: ['sourire', 'frisson', 'regard', 'proche', 'touche', 'baiser'],
    negativeKeywords: ['dégoût', 'recule', 'froid'],
    thresholds: [
      {
        id: 'th-preset-att',
        atValue: 75,
        direction: 'above',
        directive: 'Attirance irrésistible : ne résiste plus à la proximité physique et aux sous-entendus intimes.',
        triggerNarrator: false,
      },
    ],
  },
  {
    label: 'Possession / Emprise',
    value: 10,
    color: 'violet',
    description: 'Monte quand un personnage cherche à retenir, protéger jalousement ou contrôler.',
    positiveKeywords: ['mien', 'mienne', 'reste', 'interdis', 'appartiens', 'surveille'],
    negativeKeywords: ['libre', 'pars', 'indépendant'],
    thresholds: [
      {
        id: 'th-preset-pos',
        atValue: 80,
        direction: 'above',
        directive: 'Emprise critique : refuse de laisser le joueur s’éloigner et impose sa protection exclusive.',
        triggerNarrator: true,
      },
    ],
  },
  {
    label: 'Tension / Danger',
    value: 15,
    color: 'amber',
    description: 'Monte face aux menaces, secrets découverts, armes ou conflits imminents.',
    positiveKeywords: ['arme', 'épée', 'sang', 'danger', 'menace', 'ombre', 'cri'],
    negativeKeywords: ['calme', 'paix', 'repos', 'sûr'],
    thresholds: [
      {
        id: 'th-preset-ten',
        atValue: 80,
        direction: 'above',
        directive: 'Point de rupture imminent : un incident dramatique ou une confrontation ouverte éclate.',
        triggerNarrator: true,
      },
    ],
  },
];

export const StoryDirectorPanel: React.FC<StoryDirectorPanelProps> = ({
  chat,
  loading,
  onUpdateChat,
  onTriggerNarrator,
  onThresholdsTriggered,
}) => {
  const [showCustomGauge, setShowCustomGauge] = useState(false);
  const [newGaugeLabel, setNewGaugeLabel] = useState('');
  const [newGaugeDesc, setNewGaugeDesc] = useState('');
  const [newGaugeColor, setNewGaugeColor] = useState<CharacterColorTheme>('rose');
  const [newGaugePosKeys, setNewGaugePosKeys] = useState('');

  const [addingThresholdGaugeId, setAddingThresholdGaugeId] = useState<string | null>(null);
  const [thValue, setThValue] = useState(80);
  const [thDirection, setThDirection] = useState<'above' | 'below'>('above');
  const [thDirective, setThDirective] = useState('');
  const [thTriggerNarrator, setThTriggerNarrator] = useState(false);

  const [newKeyword, setNewKeyword] = useState('');
  const [linkedGaugeId, setLinkedGaugeId] = useState('');
  const [deltaPerHit, setDeltaPerHit] = useState(2);

  const narrator: NarratorConfig = chat.narrator || {
    enabled: false,
    name: 'Narrateur · Scénariste',
    directives:
      'Décris l’atmosphère, les transitions de décor, les événements imprévus et mets en scène le prochain personnage cité.',
    autoOrchestrate: true,
  };

  const gauges = chat.gauges || [];
  const counters = chat.keywordCounters || [];

  const updateNarrator = (patch: Partial<NarratorConfig>) => {
    onUpdateChat({
      ...chat,
      narrator: { ...narrator, ...patch },
      updatedAt: Date.now(),
    });
  };

  const addPresetGauge = (preset: Omit<StoryGauge, 'id'>) => {
    if (gauges.some((g) => g.label.toLowerCase() === preset.label.toLowerCase())) return;
    const item: StoryGauge = {
      ...preset,
      id: 'gauge-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    };
    onUpdateChat({
      ...chat,
      gauges: [...gauges, item],
      updatedAt: Date.now(),
    });
  };

  const handleCreateCustomGauge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGaugeLabel.trim()) return;
    const item: StoryGauge = {
      id: 'gauge-' + Date.now(),
      label: newGaugeLabel.trim(),
      value: 12,
      color: newGaugeColor,
      description: newGaugeDesc.trim() || undefined,
      positiveKeywords: newGaugePosKeys
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
    };
    onUpdateChat({
      ...chat,
      gauges: [...gauges, item],
      updatedAt: Date.now(),
    });
    setNewGaugeLabel('');
    setNewGaugeDesc('');
    setNewGaugePosKeys('');
    setShowCustomGauge(false);
  };

  const adjustGauge = (id: string, delta: number) => {
    const rawUpdated = gauges.map((g) =>
      g.id === id
        ? {
            ...g,
            value: Math.max(0, Math.min(100, Math.round(g.value + delta))),
            lastReason: 'Ajustement manuel',
          }
        : g
    );
    const { updatedGauges, newlyTriggered } = evaluateGaugeThresholds(rawUpdated);
    onUpdateChat({
      ...chat,
      gauges: updatedGauges,
      updatedAt: Date.now(),
    });
    if (newlyTriggered.length > 0 && onThresholdsTriggered) {
      onThresholdsTriggered(newlyTriggered);
    }
  };

  const handleAddThreshold = (e: React.FormEvent, gaugeId: string) => {
    e.preventDefault();
    if (!thDirective.trim()) return;
    const newTh: GaugeThreshold = {
      id: 'th-' + Date.now(),
      atValue: Math.max(0, Math.min(100, thValue)),
      direction: thDirection,
      directive: thDirective.trim(),
      triggerNarrator: thTriggerNarrator,
    };
    const rawUpdated = gauges.map((g) =>
      g.id === gaugeId
        ? { ...g, thresholds: [...(g.thresholds || []), newTh] }
        : g
    );
    const { updatedGauges, newlyTriggered } = evaluateGaugeThresholds(rawUpdated);
    onUpdateChat({
      ...chat,
      gauges: updatedGauges,
      updatedAt: Date.now(),
    });
    if (newlyTriggered.length > 0 && onThresholdsTriggered) {
      onThresholdsTriggered(newlyTriggered);
    }
    setThDirective('');
    setAddingThresholdGaugeId(null);
  };

  const removeThreshold = (gaugeId: string, thresholdId: string) => {
    onUpdateChat({
      ...chat,
      gauges: gauges.map((g) =>
        g.id === gaugeId
          ? {
              ...g,
              thresholds: (g.thresholds || []).filter((t) => t.id !== thresholdId),
            }
          : g
      ),
      updatedAt: Date.now(),
    });
  };

  const removeGauge = (id: string) => {
    onUpdateChat({
      ...chat,
      gauges: gauges.filter((g) => g.id !== id),
      updatedAt: Date.now(),
    });
  };

  const handleAddCounter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyword.trim()) return;
    const item: KeywordCounter = {
      id: 'kw-' + Date.now(),
      keyword: newKeyword.trim(),
      count: 0,
      linkedGaugeId: linkedGaugeId || undefined,
      deltaPerHit: linkedGaugeId ? deltaPerHit : undefined,
    };
    onUpdateChat({
      ...chat,
      keywordCounters: [...counters, item],
      updatedAt: Date.now(),
    });
    setNewKeyword('');
  };

  const removeCounter = (id: string) => {
    onUpdateChat({
      ...chat,
      keywordCounters: counters.filter((c) => c.id !== id),
      updatedAt: Date.now(),
    });
  };

  return (
    <div className="space-y-5">
      {/* 1. NARRATEUR / SCÉNARISTE PAR HISTOIRE */}
      <div className="bg-black/30 border story-border rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-white flex items-center gap-1.5">
            <Clapperboard className="w-3.5 h-3.5 story-accent-text" />
            Narrateur · Scénariste
          </span>
          <button
            type="button"
            onClick={() => updateNarrator({ enabled: !narrator.enabled })}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer ${
              narrator.enabled
                ? 'story-accent-soft font-semibold'
                : 'bg-black/40 story-border text-slate-400'
            }`}
          >
            {narrator.enabled ? 'Activé' : 'Inactif'}
          </button>
        </div>

        {narrator.enabled && (
          <div className="space-y-2.5 pt-1">
            <input
              type="text"
              value={narrator.name}
              onChange={(e) => updateNarrator({ name: e.target.value })}
              placeholder="Nom du Narrateur..."
              className="w-full bg-black/45 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
            />
            <ExpandableTextarea
              modalTitle="Directives du Narrateur / Scénariste"
              rows={2}
              value={narrator.directives}
              onChange={(e) => updateNarrator({ directives: e.target.value })}
              placeholder="Rôle du scénariste (décrire les décors, gérer les PNJ, transitions)..."
              className="w-full bg-black/45 border story-border rounded-lg p-2 text-[11px] text-slate-200 focus:outline-none"
            />
            <label className="flex items-center justify-between gap-2 text-[11px] text-slate-300 cursor-pointer">
              <span>Déclencher le bon perso cité</span>
              <input
                type="checkbox"
                checked={narrator.autoOrchestrate}
                onChange={(e) => updateNarrator({ autoOrchestrate: e.target.checked })}
                className="accent-violet-500"
              />
            </label>
            <button
              type="button"
              disabled={loading}
              onClick={onTriggerNarrator}
              className="w-full px-3 py-1.5 story-accent-btn rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Faire parler le Narrateur
            </button>
          </div>
        )}
      </div>

      {/* 2. JAUGES DYNAMIQUES (RELATION, ATTIRANCE, POSSESSION...) */}
      <div className="bg-black/30 border story-border rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-white flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 story-accent-text" />
            Jauges dynamiques ({gauges.length})
          </span>
          <button
            type="button"
            onClick={() => setShowCustomGauge((prev) => !prev)}
            className="text-[11px] story-accent-text hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Perso
          </button>
        </div>

        {/* Ajout rapide en 1 clic */}
        <div className="flex flex-wrap gap-1.5">
          {GAUGE_PRESETS.map((preset) => {
            const exists = gauges.some(
              (g) => g.label.toLowerCase() === preset.label.toLowerCase()
            );
            if (exists) return null;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => addPresetGauge(preset)}
                className="px-2 py-1 rounded-lg bg-black/45 border story-border hover:brightness-125 text-[10px] text-slate-300 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-2.5 h-2.5 story-accent-text" />
                {preset.label.split(' ')[0]}
              </button>
            );
          })}
        </div>

        {showCustomGauge && (
          <form
            onSubmit={handleCreateCustomGauge}
            className="p-2.5 rounded-lg bg-black/45 border story-border space-y-2"
          >
            <input
              type="text"
              required
              value={newGaugeLabel}
              onChange={(e) => setNewGaugeLabel(e.target.value)}
              placeholder="Nom (ex: Complicité, Rage, Peur...)"
              className="w-full bg-black/50 border story-border rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
            />
            <input
              type="text"
              value={newGaugeDesc}
              onChange={(e) => setNewGaugeDesc(e.target.value)}
              placeholder="Quand monte/baisse-t-elle ? (pour le LLM)"
              className="w-full bg-black/50 border story-border rounded-lg px-2.5 py-1.5 text-[11px] text-white focus:outline-none"
            />
            <input
              type="text"
              value={newGaugePosKeys}
              onChange={(e) => setNewGaugePosKeys(e.target.value)}
              placeholder="Mots-clés bonus (ex: secret, promesse)"
              className="w-full bg-black/50 border story-border rounded-lg px-2.5 py-1.5 text-[11px] text-white focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {(Object.keys(CHARACTER_COLOR_PALETTE) as CharacterColorTheme[]).map((ck) => (
                  <button
                    key={ck}
                    type="button"
                    onClick={() => setNewGaugeColor(ck)}
                    className={`w-4 h-4 rounded-md ${CHARACTER_COLOR_PALETTE[ck].swatchClass} ${
                      newGaugeColor === ck ? 'ring-2 ring-white' : 'opacity-60'
                    } cursor-pointer`}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="px-2.5 py-1 story-accent-btn rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                Ajouter
              </button>
            </div>
          </form>
        )}

        {gauges.length === 0 ? (
          <p className="text-[11px] text-slate-400">
            Ajoutez une jauge ci-dessus : elle évolue avec les mots-clés et lors des synthèses mémoire IA.
          </p>
        ) : (
          <div className="space-y-2.5">
            {gauges.map((g) => {
              const palette = CHARACTER_COLOR_PALETTE[g.color] || CHARACTER_COLOR_PALETTE.amber;
              return (
                <div key={g.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={`font-semibold truncate ${palette.nameTextClass}`}>
                      {g.label}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => adjustGauge(g.id, -5)}
                        className="p-0.5 rounded bg-black/40 border story-border text-slate-400 hover:text-white cursor-pointer"
                        title="-5"
                      >
                        <Minus className="w-2.5 h-2.5" />
                      </button>
                      <span className="font-mono-tabular text-slate-200 w-9 text-center">
                        {Math.round(g.value)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustGauge(g.id, 5)}
                        className="p-0.5 rounded bg-black/40 border story-border text-slate-400 hover:text-white cursor-pointer"
                        title="+5"
                      >
                        <Plus className="w-2.5 h-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAddingThresholdGaugeId((prev) => (prev === g.id ? null : g.id))
                        }
                        className="p-0.5 rounded bg-black/40 border story-border text-slate-400 hover:text-amber-300 cursor-pointer"
                        title="Ajouter un palier / événement automatique"
                      >
                        <Zap className="w-2.5 h-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeGauge(g.id)}
                        className="p-0.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                        title="Supprimer la jauge"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded bg-black/55 overflow-hidden border story-border">
                    <div
                      className={`h-full transition-all duration-300 ${palette.swatchClass}`}
                      style={{ width: `${Math.max(0, Math.min(100, g.value))}%` }}
                    />
                  </div>
                  {g.lastReason && (
                    <div className="text-[10px] text-slate-400 italic truncate">
                      {g.lastReason}
                    </div>
                  )}

                  {/* Paliers / Événements automatiques configurés sur cette jauge */}
                  {(g.thresholds || []).length > 0 && (
                    <div className="space-y-1 pt-1">
                      {(g.thresholds || []).map((th) => {
                        const isActive =
                          th.direction === 'above'
                            ? g.value >= th.atValue
                            : g.value <= th.atValue;
                        return (
                          <div
                            key={th.id}
                            className={`flex items-start justify-between gap-1.5 px-2 py-1 rounded-lg border text-[10px] ${
                              isActive
                                ? 'story-accent-soft text-white'
                                : 'bg-black/35 story-border text-slate-400'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-semibold">
                                <Zap className="w-2.5 h-2.5 shrink-0" />
                                <span className="font-mono-tabular">
                                  {th.direction === 'above' ? '≥' : '≤'} {th.atValue}%
                                </span>
                                <span>· {isActive ? 'Actif' : 'En attente'}</span>
                                {th.triggerNarrator && (
                                  <span title="Déclenche le Narrateur" className="inline-flex">
                                    <BellRing className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[10px] opacity-90">{th.directive}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeThreshold(g.id, th.id)}
                              className="text-slate-500 hover:text-rose-400 shrink-0 cursor-pointer"
                              title="Supprimer ce palier"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {addingThresholdGaugeId === g.id && (
                    <form
                      onSubmit={(e) => handleAddThreshold(e, g.id)}
                      className="mt-1 p-2 rounded-lg bg-black/50 border story-border space-y-1.5"
                    >
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <select
                          value={thDirection}
                          onChange={(e) => setThDirection(e.target.value as 'above' | 'below')}
                          className="bg-black/60 border story-border rounded px-1.5 py-1 text-white"
                        >
                          <option value="above">Si ≥</option>
                          <option value="below">Si ≤</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={thValue}
                          onChange={(e) => setThValue(parseInt(e.target.value, 10) || 0)}
                          className="w-14 bg-black/60 border story-border rounded px-1.5 py-1 text-center text-white font-mono-tabular"
                        />
                        <span className="text-slate-400">%</span>
                      </div>
                      <input
                        type="text"
                        required
                        value={thDirective}
                        onChange={(e) => setThDirective(e.target.value)}
                        placeholder="Événement / comportement débloqué..."
                        className="w-full bg-black/60 border story-border rounded px-2 py-1 text-[10px] text-white focus:outline-none"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1 text-[10px] text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={thTriggerNarrator}
                            onChange={(e) => setThTriggerNarrator(e.target.checked)}
                            className="accent-violet-500"
                          />
                          <span>Scène Narrateur</span>
                        </label>
                        <button
                          type="submit"
                          className="px-2 py-0.5 story-accent-btn rounded text-[10px] font-semibold cursor-pointer"
                        >
                          Créer palier
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. COMPTEURS DE MOTS-CLÉS AUTOMATIQUES */}
      <div className="bg-black/30 border story-border rounded-xl p-3.5 space-y-2.5">
        <div className="text-xs font-bold text-white flex items-center gap-1.5">
          <Hash className="w-3.5 h-3.5 story-accent-text" />
          Compteurs de mots-clés ({counters.length})
        </div>

        <form onSubmit={handleAddCounter} className="space-y-1.5">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newKeyword}
              onChange={(e) => setNewKeyword(e.target.value)}
              placeholder="Mot-clé suivi (ex: secret, baiser)..."
              className="flex-1 bg-black/45 border story-border rounded-lg px-2.5 py-1 text-[11px] text-white focus:outline-none"
            />
            <button
              type="submit"
              className="px-2.5 py-1 story-accent-soft border rounded-lg text-[11px] font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          {gauges.length > 0 && newKeyword.trim() && (
            <div className="flex items-center gap-1.5 text-[10px]">
              <select
                value={linkedGaugeId}
                onChange={(e) => setLinkedGaugeId(e.target.value)}
                className="flex-1 bg-black/45 border story-border rounded-lg px-2 py-1 text-slate-200"
              >
                <option value="">Sans impact sur une jauge</option>
                {gauges.map((g) => (
                  <option key={g.id} value={g.id}>
                    Impacte : {g.label}
                  </option>
                ))}
              </select>
              {linkedGaugeId && (
                <input
                  type="number"
                  min={-25}
                  max={25}
                  value={deltaPerHit}
                  onChange={(e) => setDeltaPerHit(parseInt(e.target.value, 10) || 0)}
                  className="w-14 bg-black/45 border story-border rounded-lg px-1.5 py-1 text-center text-white font-mono-tabular"
                  title="Variation par apparition"
                />
              )}
            </div>
          )}
        </form>

        {counters.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {counters.map((c) => (
              <div
                key={c.id}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/45 border story-border text-[11px] text-slate-200"
              >
                <Sparkles className="w-2.5 h-2.5 story-accent-text" />
                <span>{c.keyword}</span>
                <span className="font-mono-tabular font-bold story-accent-text">
                  ×{c.count}
                </span>
                <button
                  type="button"
                  onClick={() => removeCounter(c.id)}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
