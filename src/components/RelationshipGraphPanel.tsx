import React, { useMemo, useState } from 'react';
import {
  Character,
  CharacterLiveState,
  CharacterRelationEdge,
  ChatSession,
  Persona,
  RelationSentiment,
} from '../types';
import { resolveCharacterTheme } from '../utils/roleplayTheme';
import { useImageLightbox } from './ImageLightbox';
import {
  Backpack,
  Edit2,
  Eye,
  Heart,
  Link2,
  Lock,
  MapPin,
  Network,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  User,
  X,
} from 'lucide-react';

interface RelationshipGraphPanelProps {
  chat: ChatSession;
  groupChars: Character[];
  persona: Persona;
  loading: boolean;
  onUpdateChat: (updated: ChatSession) => void;
  onRefreshStates: () => void;
}

const SENTIMENT_META: Record<
  RelationSentiment,
  {
    label: string;
    stroke: string;
    textClass: string;
    badgeBg: string;
    dashed?: boolean;
  }
> = {
  ally: {
    label: 'Alliance / Confiance',
    stroke: '#34d399',
    textClass: 'text-emerald-300',
    badgeBg: 'bg-emerald-950/50 border-emerald-700/50 text-emerald-200',
  },
  romantic: {
    label: 'Attirance / Complicité',
    stroke: '#fb7185',
    textClass: 'text-rose-300',
    badgeBg: 'bg-rose-950/50 border-rose-700/50 text-rose-200',
  },
  tension: {
    label: 'Tension / Méfiance',
    stroke: '#f59e0b',
    textClass: 'text-amber-300',
    badgeBg: 'bg-amber-950/50 border-amber-700/50 text-amber-200',
  },
  secret: {
    label: 'Lien caché / Pacte',
    stroke: '#a78bfa',
    textClass: 'text-violet-300',
    badgeBg: 'bg-violet-950/50 border-violet-700/50 text-violet-200',
    dashed: true,
  },
  neutral: {
    label: 'Neutre / Observation',
    stroke: '#94a3b8',
    textClass: 'text-slate-300',
    badgeBg: 'bg-black/45 border-white/15 text-slate-300',
  },
};

const CHAR_THEME_HEX: Record<string, string> = {
  amber: '#fbbf24',
  sky: '#38bdf8',
  emerald: '#34d399',
  violet: '#a78bfa',
  rose: '#fb7185',
  copper: '#fb923c',
};

function getAffinityVisual(score: number): {
  label: string;
  barColor: string;
  textColor: string;
} {
  if (score >= 60) {
    return { label: 'Dévoué / Profond', barColor: '#fb7185', textColor: 'text-rose-300' };
  }
  if (score >= 25) {
    return { label: 'Favorable / Complice', barColor: '#34d399', textColor: 'text-emerald-300' };
  }
  if (score > -20) {
    return { label: 'Neutre / Mesuré', barColor: '#94a3b8', textColor: 'text-slate-300' };
  }
  if (score > -60) {
    return { label: 'Méfiant / Tendu', barColor: '#f59e0b', textColor: 'text-amber-300' };
  }
  return { label: 'Hostile / Rival', barColor: '#ef4444', textColor: 'text-rose-400' };
}

export const RelationshipGraphPanel: React.FC<RelationshipGraphPanelProps> = ({
  chat,
  groupChars,
  persona,
  loading,
  onUpdateChat,
  onRefreshStates,
}) => {
  const { openLightbox } = useImageLightbox();
  const actors = groupChars.slice(0, 3);
  const statesMap = chat.characterStates || {};
  const links = chat.relationshipLinks || [];

  const [focusedActorId, setFocusedActorId] = useState<string | null>(
    actors[0]?.id || null
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [showAddEdge, setShowAddEdge] = useState(false);
  const [newEdgeFrom, setNewEdgeFrom] = useState<string>('__user__');
  const [newEdgeTo, setNewEdgeTo] = useState<string>(actors[0]?.id || '');
  const [newEdgeLabel, setNewEdgeLabel] = useState('');
  const [newEdgeSentiment, setNewEdgeSentiment] = useState<RelationSentiment>('ally');
  const [newEdgeStrength, setNewEdgeStrength] = useState(3);

  const [editingCharId, setEditingCharId] = useState<string | null>(null);
  const [draftState, setDraftState] = useState<CharacterLiveState | null>(null);
  const [newItemMap, setNewItemMap] = useState<Record<string, string>>({});
  const [newSecretMap, setNewSecretMap] = useState<Record<string, string>>({});

  // Positions géométriques équilibrées dans SVG 360x220 (Persona + 1 à 3 personnages)
  const graphNodes = useMemo(() => {
    const userNode = {
      id: '__user__',
      name: persona?.name || 'Vous',
      shortName: (persona?.name || 'Vous').split(' ')[0],
      avatarUrl: persona?.avatarUrl || '',
      ringColor: '#38bdf8',
      x: 180,
      y: 44,
      isUser: true,
    };

    const charCoords: Record<number, { x: number; y: number }[]> = {
      1: [{ x: 180, y: 168 }],
      2: [
        { x: 86, y: 166 },
        { x: 274, y: 166 },
      ],
      3: [
        { x: 72, y: 126 },
        { x: 288, y: 126 },
        { x: 180, y: 184 },
      ],
    };

    const coords = charCoords[actors.length] || charCoords[3];
    const charNodes = actors.map((c, idx) => {
      const theme = resolveCharacterTheme(c.accentColor, c.name || c.id);
      return {
        id: c.id,
        name: c.name,
        shortName: c.name.split(' ')[0],
        avatarUrl: c.avatarUrl,
        ringColor: CHAR_THEME_HEX[theme.id] || '#fbbf24',
        x: coords[idx]?.x ?? 180,
        y: coords[idx]?.y ?? 160,
        isUser: false,
      };
    });

    return [userNode, ...charNodes];
  }, [actors, persona]);

  const nodeById = useMemo(() => {
    const m = new Map<string, (typeof graphNodes)[number]>();
    graphNodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [graphNodes]);

  const selectedEdge = links.find((l) => l.id === selectedEdgeId) || null;

  const ensureStateForChar = (charId: string): CharacterLiveState => {
    return (
      statesMap[charId] || {
        characterId: charId,
        attitudeTowardUser: 'Observation initiale',
        affinityScore: 0,
        currentMood: 'Neutre',
        location: 'Scène principale',
        discoveredSecrets: [],
        inventory: [],
        updatedAt: Date.now(),
      }
    );
  };

  const commitStateForChar = (charId: string, nextState: CharacterLiveState) => {
    onUpdateChat({
      ...chat,
      characterStates: {
        ...(chat.characterStates || {}),
        [charId]: { ...nextState, updatedAt: Date.now() },
      },
      updatedAt: Date.now(),
    });
  };

  const handleAddEdge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEdgeFrom || !newEdgeTo || newEdgeFrom === newEdgeTo || !newEdgeLabel.trim()) {
      return;
    }
    const edge: CharacterRelationEdge = {
      id: 'rel-' + Date.now(),
      fromId: newEdgeFrom,
      toId: newEdgeTo,
      label: newEdgeLabel.trim(),
      sentiment: newEdgeSentiment,
      strength: Math.max(1, Math.min(5, newEdgeStrength)),
    };
    onUpdateChat({
      ...chat,
      relationshipLinks: [...links, edge],
      updatedAt: Date.now(),
    });
    setSelectedEdgeId(edge.id);
    setNewEdgeLabel('');
    setShowAddEdge(false);
  };

  const handleDeleteEdge = (edgeId: string) => {
    onUpdateChat({
      ...chat,
      relationshipLinks: links.filter((l) => l.id !== edgeId),
      updatedAt: Date.now(),
    });
    if (selectedEdgeId === edgeId) setSelectedEdgeId(null);
  };

  const handleAddInventoryItem = (charId: string) => {
    const text = (newItemMap[charId] || '').trim();
    if (!text) return;
    const cur = ensureStateForChar(charId);
    if (cur.inventory.includes(text)) return;
    commitStateForChar(charId, {
      ...cur,
      inventory: [...cur.inventory, text],
    });
    setNewItemMap((prev) => ({ ...prev, [charId]: '' }));
  };

  const handleRemoveInventoryItem = (charId: string, idx: number) => {
    const cur = ensureStateForChar(charId);
    commitStateForChar(charId, {
      ...cur,
      inventory: cur.inventory.filter((_, i) => i !== idx),
    });
  };

  const handleAddSecret = (charId: string) => {
    const text = (newSecretMap[charId] || '').trim();
    if (!text) return;
    const cur = ensureStateForChar(charId);
    commitStateForChar(charId, {
      ...cur,
      discoveredSecrets: [...cur.discoveredSecrets, text],
    });
    setNewSecretMap((prev) => ({ ...prev, [charId]: '' }));
  };

  const handleRemoveSecret = (charId: string, idx: number) => {
    const cur = ensureStateForChar(charId);
    commitStateForChar(charId, {
      ...cur,
      discoveredSecrets: cur.discoveredSecrets.filter((_, i) => i !== idx),
    });
  };

  const sortedActors = useMemo(() => {
    if (!focusedActorId) return actors;
    return [...actors].sort((a, b) =>
      a.id === focusedActorId ? -1 : b.id === focusedActorId ? 1 : 0
    );
  }, [actors, focusedActorId]);

  const resolveActorName = (id: string) => {
    if (id === '__user__') return persona?.name || 'Vous';
    return actors.find((a) => a.id === id)?.name || 'Acteur';
  };

  return (
    <div className="space-y-4">
      {/* En-tête + Rafraîchissement IA */}
      <div className="bg-black/30 border story-border rounded-xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Network className="w-3.5 h-3.5 story-accent-text shrink-0" />
              <span>Graphe & États en direct</span>
            </h3>
            <p className="text-[10px] text-slate-400 mt-0.5">
              Relations, humeurs, lieux, secrets et objets injectés avec précision dans le récit.
            </p>
          </div>
          <button
            type="button"
            disabled={loading || actors.length === 0}
            onClick={onRefreshStates}
            title="Analyser les derniers échanges et mettre à jour le graphe via l’IA d’analyse"
            className="px-2.5 py-1.5 story-accent-btn rounded-lg text-[11px] font-semibold flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Analyse...' : 'Analyser IA'}</span>
          </button>
        </div>
      </div>

      {/* 1. GRAPHE RELATIONNEL INTERACTIF (SVG) */}
      <div className="bg-black/35 border story-border rounded-xl p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5 story-accent-text" />
            Graphe relationnel ({links.length})
          </span>
          <button
            type="button"
            onClick={() => {
              setNewEdgeFrom('__user__');
              setNewEdgeTo(actors[0]?.id || '');
              setShowAddEdge((prev) => !prev);
            }}
            className="text-[11px] story-accent-text hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Lien manuel
          </button>
        </div>

        {/* Formulaire d'ajout rapide de lien */}
        {showAddEdge && (
          <form
            onSubmit={handleAddEdge}
            className="p-2.5 rounded-lg bg-black/50 border story-border space-y-2 text-[11px]"
          >
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={newEdgeFrom}
                onChange={(e) => setNewEdgeFrom(e.target.value)}
                className="bg-black/60 border story-border rounded-lg px-2 py-1 text-white"
              >
                <option value="__user__">{persona?.name || 'Vous'}</option>
                {actors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <select
                value={newEdgeTo}
                onChange={(e) => setNewEdgeTo(e.target.value)}
                className="bg-black/60 border story-border rounded-lg px-2 py-1 text-white"
              >
                <option value="__user__">{persona?.name || 'Vous'}</option>
                {actors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              required
              value={newEdgeLabel}
              onChange={(e) => setNewEdgeLabel(e.target.value)}
              placeholder="Nature du lien (ex: Pacte secret, Rivalité...)"
              className="w-full bg-black/60 border story-border rounded-lg px-2.5 py-1 text-white focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <select
                value={newEdgeSentiment}
                onChange={(e) => setNewEdgeSentiment(e.target.value as RelationSentiment)}
                className="bg-black/60 border story-border rounded-lg px-2 py-1 text-slate-200"
              >
                <option value="ally">Alliance</option>
                <option value="romantic">Complicité / Attirance</option>
                <option value="tension">Tension / Méfiance</option>
                <option value="secret">Secret caché</option>
                <option value="neutral">Neutre</option>
              </select>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400">Force</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={newEdgeStrength}
                  onChange={(e) => setNewEdgeStrength(Number(e.target.value) || 3)}
                  className="w-11 bg-black/60 border story-border rounded-lg px-1.5 py-1 text-center text-white font-mono-tabular"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 story-accent-btn rounded-lg font-semibold cursor-pointer"
                >
                  Ajouter
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Canvas SVG */}
        <div className="rounded-xl bg-black/45 border story-border overflow-hidden">
          <svg
            viewBox="0 0 360 220"
            className="w-full h-52 select-none"
            role="img"
            aria-label="Graphe des relations entre personnages"
          >
            <defs>
              {graphNodes.map((n) => (
                <clipPath key={`clip-${n.id}`} id={`node-clip-${n.id}`}>
                  <circle cx={n.x} cy={n.y} r={20} />
                </clipPath>
              ))}
            </defs>

            {/* Arêtes / Relations */}
            {links.map((edge, idx) => {
              const a = nodeById.get(edge.fromId);
              const b = nodeById.get(edge.toId);
              if (!a || !b) return null;
              const meta = SENTIMENT_META[edge.sentiment] || SENTIMENT_META.neutral;
              const isSelected = selectedEdgeId === edge.id;
              const isFocused =
                focusedActorId &&
                (edge.fromId === focusedActorId || edge.toId === focusedActorId);
              const dimmed = focusedActorId && !isFocused && !isSelected;

              // Légère courbure pour éviter superposition d'arêtes parallèles
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2;
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const curveSign = idx % 2 === 0 ? 1 : -1;
              const cx = mx - dy * 0.12 * curveSign;
              const cy = my + dx * 0.12 * curveSign;
              const pathD = `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`;

              return (
                <g
                  key={edge.id}
                  onClick={() => setSelectedEdgeId(isSelected ? null : edge.id)}
                  className="cursor-pointer"
                  style={{ opacity: dimmed ? 0.28 : 1 }}
                >
                  {/* Zone cliquable élargie */}
                  <path d={pathD} fill="none" stroke="transparent" strokeWidth={14} />
                  <path
                    d={pathD}
                    fill="none"
                    stroke={meta.stroke}
                    strokeWidth={isSelected ? edge.strength + 2 : Math.max(1.5, edge.strength)}
                    strokeDasharray={meta.dashed ? '5 4' : undefined}
                    strokeOpacity={isSelected ? 1 : 0.82}
                  />
                  {/* Pastille milieu sur l'arête */}
                  <circle
                    cx={(a.x + 2 * cx + b.x) / 4}
                    cy={(a.y + 2 * cy + b.y) / 4}
                    r={isSelected ? 5.5 : 4}
                    fill={meta.stroke}
                    stroke="#09090b"
                    strokeWidth={1.5}
                  />
                </g>
              );
            })}

            {/* Nœuds (Persona + Personnages) */}
            {graphNodes.map((n) => {
              const isFocused = focusedActorId === n.id;
              const state = !n.isUser ? statesMap[n.id] : undefined;
              return (
                <g
                  key={n.id}
                  onClick={() =>
                    setFocusedActorId((prev) => (prev === n.id ? null : n.id))
                  }
                  className="cursor-pointer"
                >
                  {isFocused && (
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={26}
                      fill="none"
                      stroke={n.ringColor}
                      strokeWidth={1.5}
                      strokeOpacity={0.55}
                    />
                  )}
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={22}
                    fill="#111216"
                    stroke={n.ringColor}
                    strokeWidth={isFocused ? 3 : 2}
                  />
                  {n.avatarUrl ? (
                    <image
                      href={n.avatarUrl}
                      x={n.x - 20}
                      y={n.y - 20}
                      width={40}
                      height={40}
                      preserveAspectRatio="xMidYMin slice"
                      clipPath={`url(#node-clip-${n.id})`}
                    />
                  ) : (
                    <text
                      x={n.x}
                      y={n.y + 5}
                      textAnchor="middle"
                      fill="#e2e8f0"
                      fontSize="13"
                      fontWeight="700"
                    >
                      {n.shortName.slice(0, 2).toUpperCase()}
                    </text>
                  )}
                  <rect
                    x={n.x - 42}
                    y={n.y + 24}
                    width={84}
                    height={15}
                    rx={4}
                    fill="rgba(9, 10, 14, 0.85)"
                  />
                  <text
                    x={n.x}
                    y={n.y + 34}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {n.isUser ? `${n.shortName} (Vous)` : n.shortName}
                  </text>
                  {state && (
                    <text
                      x={n.x + 22}
                      y={n.y - 16}
                      textAnchor="start"
                      fill={getAffinityVisual(state.affinityScore).barColor}
                      fontSize="9"
                      fontWeight="700"
                    >
                      {state.affinityScore > 0 ? `+${state.affinityScore}` : state.affinityScore}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Détail du lien sélectionné ou liste concise */}
        {selectedEdge ? (
          <div className="p-2.5 rounded-lg bg-black/50 border story-border flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-white truncate">
                {resolveActorName(selectedEdge.fromId)} ↔ {resolveActorName(selectedEdge.toId)}
              </div>
              <div className="flex items-center gap-1.5 mt-0.5 text-[11px]">
                <span
                  className={`font-medium ${
                    (SENTIMENT_META[selectedEdge.sentiment] || SENTIMENT_META.neutral).textClass
                  }`}
                >
                  {selectedEdge.label}
                </span>
                <span className="text-slate-500">· Intensité {selectedEdge.strength}/5</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleDeleteEdge(selectedEdge.id)}
              title="Supprimer ce lien"
              className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg bg-black/40 cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : links.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {links.map((edge) => {
              const meta = SENTIMENT_META[edge.sentiment] || SENTIMENT_META.neutral;
              return (
                <button
                  key={edge.id}
                  type="button"
                  onClick={() => setSelectedEdgeId(edge.id)}
                  className={`px-2 py-1 rounded-lg border text-[10px] flex items-center gap-1.5 cursor-pointer hover:brightness-125 ${meta.badgeBg}`}
                >
                  <span className="font-semibold">
                    {resolveActorName(edge.fromId).split(' ')[0]} ↔{' '}
                    {resolveActorName(edge.toId).split(' ')[0]}
                  </span>
                  <span className="opacity-85">· {edge.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-[11px] text-slate-400">
            Cliquez sur <strong>Analyser IA</strong> pour cartographier automatiquement les relations ou créez un lien manuel.
          </p>
        )}

        {/* Légende discrète */}
        <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-400 pt-1 border-t story-border">
          <span className="flex items-center gap-1">
            <Shield className="w-2.5 h-2.5 text-emerald-400" /> Alliance
          </span>
          <span className="flex items-center gap-1">
            <Heart className="w-2.5 h-2.5 text-rose-400" /> Attirance
          </span>
          <span className="flex items-center gap-1">
            <Swords className="w-2.5 h-2.5 text-amber-400" /> Tension
          </span>
          <span className="flex items-center gap-1">
            <Eye className="w-2.5 h-2.5 text-violet-400" /> Lien secret
          </span>
        </div>
      </div>

      {/* 2. FICHES D'ÉTAT EN DIRECT PAR PERSONNAGE */}
      <div className="space-y-3">
        {sortedActors.map((char) => {
          const st = statesMap[char.id];
          const theme = resolveCharacterTheme(char.accentColor, char.name || char.id);
          const hexAccent = CHAR_THEME_HEX[theme.id] || '#fbbf24';
          const isEditing = editingCharId === char.id && draftState;
          const isFocused = focusedActorId === char.id;
          const affScore = st?.affinityScore ?? 0;
          const affVis = getAffinityVisual(affScore);
          const hasSecretRoom = Boolean(
            chat.type === 'group' && chat.secretRooms?.[char.id]?.messages?.length
          );

          return (
            <div
              key={char.id}
              className={`rounded-xl border p-3.5 space-y-3 transition-all ${
                isFocused
                  ? 'bg-black/45 border-white/25 shadow-lg'
                  : 'bg-black/30 story-border'
              }`}
            >
              {/* Header Personnage */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {char.avatarUrl ? (
                    <img
                      src={char.avatarUrl}
                      alt={char.name}
                      referrerPolicy="no-referrer"
                      onClick={() =>
                        openLightbox({
                          url: char.avatarUrl,
                          title: char.name,
                          subtitle: st ? `${st.currentMood} · ${st.location}` : char.shortDescription,
                        })
                      }
                      title="Cliquer pour agrandir"
                      className="w-10 h-10 rounded-lg object-cover object-top border shrink-0 cursor-zoom-in hover:brightness-115"
                      style={{ borderColor: hexAccent }}
                    />
                  ) : (
                    <div
                      className="w-10 h-10 rounded-lg bg-black/50 border flex items-center justify-center shrink-0 text-slate-400"
                      style={{ borderColor: hexAccent }}
                    >
                      <User className="w-4 h-4" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-xs font-bold truncate ${theme.nameTextClass}`}>
                        {char.name}
                      </span>
                      {hasSecretRoom && (
                        <span
                          title="Aparté privé actif : ses secrets propres restent confidentiels"
                          className="text-violet-300"
                        >
                          <Lock className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-300 mt-0.5">
                      <span className="flex items-center gap-1">
                        <Sparkles className="w-2.5 h-2.5 story-accent-text" />
                        {st?.currentMood || 'Non analysé'}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="flex items-center gap-1 text-slate-400 truncate">
                        <MapPin className="w-2.5 h-2.5" />
                        {st?.location || 'Lieu inconnu'}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (isEditing) {
                      setEditingCharId(null);
                      setDraftState(null);
                    } else {
                      setEditingCharId(char.id);
                      setDraftState({ ...ensureStateForChar(char.id) });
                    }
                  }}
                  title="Modifier cette fiche d'état"
                  className="p-1.5 rounded-lg bg-black/40 border story-border text-slate-400 hover:text-white cursor-pointer shrink-0"
                >
                  {isEditing ? <X className="w-3 h-3" /> : <Edit2 className="w-3 h-3" />}
                </button>
              </div>

              {isEditing && draftState ? (
                <div className="space-y-2 p-2.5 rounded-lg bg-black/50 border story-border text-[11px]">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Humeur</label>
                      <input
                        type="text"
                        value={draftState.currentMood}
                        onChange={(e) =>
                          setDraftState({ ...draftState, currentMood: e.target.value })
                        }
                        className="w-full bg-black/60 border story-border rounded px-2 py-1 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Localisation</label>
                      <input
                        type="text"
                        value={draftState.location}
                        onChange={(e) =>
                          setDraftState({ ...draftState, location: e.target.value })
                        }
                        className="w-full bg-black/60 border story-border rounded px-2 py-1 text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-0.5">
                      Ressenti envers {persona?.name || 'vous'}
                    </label>
                    <input
                      type="text"
                      value={draftState.attitudeTowardUser}
                      onChange={(e) =>
                        setDraftState({ ...draftState, attitudeTowardUser: e.target.value })
                      }
                      className="w-full bg-black/60 border story-border rounded px-2 py-1 text-white"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400 mb-0.5">
                      <span>Affinité (-100 à +100)</span>
                      <span className="font-mono-tabular text-white">
                        {draftState.affinityScore > 0 ? `+${draftState.affinityScore}` : draftState.affinityScore}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={draftState.affinityScore}
                      onChange={(e) =>
                        setDraftState({
                          ...draftState,
                          affinityScore: parseInt(e.target.value, 10) || 0,
                        })
                      }
                      className="w-full story-range"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCharId(null);
                        setDraftState(null);
                      }}
                      className="px-2.5 py-1 bg-black/50 border story-border text-slate-300 rounded text-[10px] cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        commitStateForChar(char.id, draftState);
                        setEditingCharId(null);
                        setDraftState(null);
                      }}
                      className="px-2.5 py-1 story-accent-btn rounded text-[10px] font-semibold cursor-pointer"
                    >
                      Enregistrer
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Barre d'affinité & Attitude envers le Persona */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-400">
                        Envers {persona?.name?.split(' ')[0] || 'vous'} :{' '}
                        <strong className={affVis.textColor}>{affVis.label}</strong>
                      </span>
                      <span className={`font-mono-tabular font-bold ${affVis.textColor}`}>
                        {affScore > 0 ? `+${affScore}` : affScore}
                      </span>
                    </div>
                    <div className="relative h-1.5 w-full rounded bg-black/60 border story-border overflow-hidden">
                      {/* Repère central 0 */}
                      <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/25 z-10" />
                      {affScore >= 0 ? (
                        <div
                          className="absolute top-0 bottom-0 left-1/2 transition-all duration-300"
                          style={{
                            width: `${Math.min(50, affScore / 2)}%`,
                            backgroundColor: affVis.barColor,
                          }}
                        />
                      ) : (
                        <div
                          className="absolute top-0 bottom-0 transition-all duration-300"
                          style={{
                            right: '50%',
                            width: `${Math.min(50, Math.abs(affScore) / 2)}%`,
                            backgroundColor: affVis.barColor,
                          }}
                        />
                      )}
                    </div>
                    {st?.attitudeTowardUser && (
                      <p className="text-[11px] text-slate-300 italic leading-snug">
                        « {st.attitudeTowardUser} »
                      </p>
                    )}
                  </div>

                  {/* Secrets connus */}
                  <div className="space-y-1.5 pt-2 border-t story-border">
                    <div className="text-[10px] font-semibold text-slate-300 flex items-center gap-1">
                      <Lock className="w-3 h-3 text-violet-400" />
                      Secrets connus ({st?.discoveredSecrets.length || 0})
                    </div>
                    {st && st.discoveredSecrets.length > 0 && (
                      <ul className="space-y-1">
                        {st.discoveredSecrets.map((sec, sIdx) => (
                          <li
                            key={sIdx}
                            className="flex items-start justify-between gap-1.5 text-[11px] text-slate-300 bg-black/35 border story-border rounded-lg px-2 py-1"
                          >
                            <span className="leading-snug">{sec}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSecret(char.id, sIdx)}
                              className="text-slate-500 hover:text-rose-400 shrink-0 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={newSecretMap[char.id] || ''}
                        onChange={(e) =>
                          setNewSecretMap((prev) => ({ ...prev, [char.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddSecret(char.id);
                          }
                        }}
                        placeholder="+ Ajouter un secret connu..."
                        className="flex-1 bg-black/40 border story-border rounded-lg px-2 py-1 text-[10px] text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddSecret(char.id)}
                        className="px-2 py-1 bg-black/45 border story-border rounded-lg text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Inventaire / Objets détenus */}
                  <div className="space-y-1.5 pt-2 border-t story-border">
                    <div className="text-[10px] font-semibold text-slate-300 flex items-center gap-1">
                      <Backpack className="w-3 h-3 story-accent-text" />
                      Objets & Indices ({st?.inventory.length || 0})
                    </div>
                    {st && st.inventory.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {st.inventory.map((obj, oIdx) => (
                          <span
                            key={oIdx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/45 border story-border text-[10px] text-slate-200"
                          >
                            <span>{obj}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveInventoryItem(char.id, oIdx)}
                              className="text-slate-500 hover:text-rose-400 cursor-pointer"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={newItemMap[char.id] || ''}
                        onChange={(e) =>
                          setNewItemMap((prev) => ({ ...prev, [char.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddInventoryItem(char.id);
                          }
                        }}
                        placeholder="+ Ajouter un objet ou indice..."
                        className="flex-1 bg-black/40 border story-border rounded-lg px-2 py-1 text-[10px] text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddInventoryItem(char.id)}
                        className="px-2 py-1 bg-black/45 border story-border rounded-lg text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
