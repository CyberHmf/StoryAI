import { CharacterColorTheme } from '../types';

export interface ColorPaletteEntry {
  id: CharacterColorTheme;
  label: string;
  swatchClass: string;
  nameTextClass: string;
  dialogueTextClass: string;
  actionTextClass: string;
  borderTintClass: string;
  surfaceTintClass: string;
}

export const CHARACTER_COLOR_PALETTE: Record<CharacterColorTheme, ColorPaletteEntry> = {
  amber: {
    id: 'amber',
    label: 'Or ambré',
    swatchClass: 'bg-amber-400',
    nameTextClass: 'text-amber-300',
    dialogueTextClass: 'text-amber-200',
    actionTextClass: 'text-amber-100/75',
    borderTintClass: 'border-amber-500/25',
    surfaceTintClass: 'bg-amber-950/10',
  },
  sky: {
    id: 'sky',
    label: 'Azur acier',
    swatchClass: 'bg-sky-400',
    nameTextClass: 'text-sky-300',
    dialogueTextClass: 'text-sky-200',
    actionTextClass: 'text-sky-100/75',
    borderTintClass: 'border-sky-500/25',
    surfaceTintClass: 'bg-sky-950/10',
  },
  emerald: {
    id: 'emerald',
    label: 'Émeraude',
    swatchClass: 'bg-emerald-400',
    nameTextClass: 'text-emerald-300',
    dialogueTextClass: 'text-emerald-200',
    actionTextClass: 'text-emerald-100/75',
    borderTintClass: 'border-emerald-500/25',
    surfaceTintClass: 'bg-emerald-950/10',
  },
  violet: {
    id: 'violet',
    label: 'Améthyste',
    swatchClass: 'bg-violet-400',
    nameTextClass: 'text-violet-300',
    dialogueTextClass: 'text-violet-200',
    actionTextClass: 'text-violet-100/75',
    borderTintClass: 'border-violet-500/30',
    surfaceTintClass: 'bg-violet-950/15',
  },
  rose: {
    id: 'rose',
    label: 'Carmin doux',
    swatchClass: 'bg-rose-400',
    nameTextClass: 'text-rose-300',
    dialogueTextClass: 'text-rose-200',
    actionTextClass: 'text-rose-100/75',
    borderTintClass: 'border-rose-500/25',
    surfaceTintClass: 'bg-rose-950/10',
  },
  copper: {
    id: 'copper',
    label: 'Cuivre',
    swatchClass: 'bg-orange-400',
    nameTextClass: 'text-orange-300',
    dialogueTextClass: 'text-orange-200',
    actionTextClass: 'text-orange-100/75',
    borderTintClass: 'border-orange-500/25',
    surfaceTintClass: 'bg-orange-950/10',
  },
};

const THEME_KEYS: CharacterColorTheme[] = ['amber', 'sky', 'emerald', 'rose', 'copper', 'violet'];

export function resolveCharacterTheme(
  explicitColor: CharacterColorTheme | undefined,
  seedString: string,
  isUser = false
): ColorPaletteEntry {
  if (explicitColor && CHARACTER_COLOR_PALETTE[explicitColor]) {
    return CHARACTER_COLOR_PALETTE[explicitColor];
  }
  if (isUser) {
    return CHARACTER_COLOR_PALETTE.violet;
  }
  let hash = 0;
  for (let i = 0; i < seedString.length; i++) {
    hash = (hash * 31 + seedString.charCodeAt(i)) >>> 0;
  }
  const key = THEME_KEYS[hash % (THEME_KEYS.length - 1)];
  return CHARACTER_COLOR_PALETTE[key];
}
