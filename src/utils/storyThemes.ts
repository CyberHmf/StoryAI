import { StoryThemeId } from '../types';

export interface StoryThemeDefinition {
  id: StoryThemeId;
  name: string;
  subtitle: string;
  description: string;
  defaultNarrativeBase: string;
  colors: {
    bg: string; // Fond global noir / anthracite profond (sans teinte brun-ocre)
    surface: string; // Cartes et panneaux principaux
    surfaceAlt: string; // En-têtes, barres latérales et barres de saisie
    border: string; // Bordures structurelles 1px
    accent: string; // Boutons principaux et états actifs
    accentHover: string;
    accentSoft: string; // Fond doux des états sélectionnés
    accentText: string; // Texte clair d'accentuation
    secondarySwatch: string; // Couleur d'aperçu secondaire
  };
}

export const STORY_THEMES: Record<StoryThemeId, StoryThemeDefinition> = {
  studio: {
    id: 'studio',
    name: 'Studio Neutre',
    subtitle: 'Anthracite & Améthyste',
    description: 'Équilibre sombre et épuré sur fond anthracite profond, idéal pour tout type de récit.',
    defaultNarrativeBase:
      'Récit immersif et cohérent. Respect strict des personnalités et du décor.',
    colors: {
      bg: '#09090b',
      surface: '#121215',
      surfaceAlt: '#18181b',
      border: '#27272a',
      accent: '#7c3aed',
      accentHover: '#8b5cf6',
      accentSoft: 'rgba(124, 58, 237, 0.16)',
      accentText: '#c4b5fd',
      secondarySwatch: '#27272a',
    },
  },
  dark_world: {
    id: 'dark_world',
    name: 'Dark World',
    subtitle: 'Noir Absolu & Cramoisi',
    description: 'Noir profond et anthracite ténébreux, relevé d’éclats rouge cramoisi.',
    defaultNarrativeBase:
      'Atmosphère sombre, grave et impitoyable. Enjeux vitaux, tension constante et réalisme cru.',
    colors: {
      bg: '#050505',
      surface: '#0d0c0d',
      surfaceAlt: '#131113',
      border: '#32161d',
      accent: '#be123c',
      accentHover: '#e11d48',
      accentSoft: 'rgba(190, 18, 60, 0.20)',
      accentText: '#fda4af',
      secondarySwatch: '#7f1d1d',
    },
  },
  sensualite: {
    id: 'sensualite',
    name: 'Sensualité',
    subtitle: 'Noir Velours & Prune',
    description: 'Feutré, intime et magnétique. Noir velours, prune sombre et reflets rosés.',
    defaultNarrativeBase:
      'Atmosphère intime, sensuelle et feutrée, centrée sur la complicité, les regards, les non-dits et l’émotion.',
    colors: {
      bg: '#07060a',
      surface: '#110d17',
      surfaceAlt: '#171120',
      border: '#351d47',
      accent: '#a21caf',
      accentHover: '#c026d3',
      accentSoft: 'rgba(162, 28, 175, 0.20)',
      accentText: '#f0abfc',
      secondarySwatch: '#701a75',
    },
  },
  fantastique: {
    id: 'fantastique',
    name: 'Fantastique',
    subtitle: 'Nuit Astrale & Saphir',
    description: 'Onirique et merveilleux. Noir astral, bleu nuit et éclats saphir.',
    defaultNarrativeBase:
      'Épopée fantastique riche en magie ancienne, créatures, artefacts mystérieux et sens du merveilleux.',
    colors: {
      bg: '#05070c',
      surface: '#0c111e',
      surfaceAlt: '#101729',
      border: '#1d335c',
      accent: '#2563eb',
      accentHover: '#3b82f6',
      accentSoft: 'rgba(37, 99, 235, 0.20)',
      accentText: '#93c5fd',
      secondarySwatch: '#1e40af',
    },
  },
  historique: {
    id: 'historique',
    name: 'Épique & Historique',
    subtitle: 'Anthracite & Or Ancien',
    description: 'Solennel et patiné. Fond anthracite pur, acier sombre et lueur dorée.',
    defaultNarrativeBase:
      'Récit historique fidèle à l’époque, aux mœurs, à la diplomatie et au souffle épique.',
    colors: {
      bg: '#09090b',
      surface: '#121213',
      surfaceAlt: '#171719',
      border: '#2e291f',
      accent: '#d97706',
      accentHover: '#f59e0b',
      accentSoft: 'rgba(217, 119, 6, 0.18)',
      accentText: '#fcd34d',
      secondarySwatch: '#78350f',
    },
  },
  polar: {
    id: 'polar',
    name: 'Néo & Polar',
    subtitle: 'Obsidienne & Néon Émeraude',
    description: 'Noir urbain & cybernétique. Anthracite fumé et reflets néon émeraude-cyan.',
    defaultNarrativeBase:
      'Atmosphère nocturne, enquête tendue ou intrigue cyberpunk sous les néons et la pluie.',
    colors: {
      bg: '#060809',
      surface: '#0c1214',
      surfaceAlt: '#11191b',
      border: '#1b3438',
      accent: '#0d9488',
      accentHover: '#14b8a6',
      accentSoft: 'rgba(13, 148, 136, 0.19)',
      accentText: '#5eead4',
      secondarySwatch: '#115e59',
    },
  },
};

export const STORY_THEME_LIST: StoryThemeDefinition[] = Object.values(STORY_THEMES);

export function applyStoryThemeToDocument(themeId: StoryThemeId | undefined) {
  const theme = STORY_THEMES[themeId || 'studio'] || STORY_THEMES.studio;
  const root = document.documentElement;
  root.style.setProperty('--story-bg', theme.colors.bg);
  root.style.setProperty('--story-surface', theme.colors.surface);
  root.style.setProperty('--story-surface-alt', theme.colors.surfaceAlt);
  root.style.setProperty('--story-border', theme.colors.border);
  root.style.setProperty('--story-accent', theme.colors.accent);
  root.style.setProperty('--story-accent-hover', theme.colors.accentHover);
  root.style.setProperty('--story-accent-soft', theme.colors.accentSoft);
  root.style.setProperty('--story-accent-text', theme.colors.accentText);
}
