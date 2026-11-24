import React from 'react';
import { Settings } from 'lucide-react';
import { ModelProvider, StoryThemeId } from '../types';
import { STORY_THEMES } from '../utils/storyThemes';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  provider: ModelProvider;
  activeThemeId?: StoryThemeId;
}

const providerLabels: Record<ModelProvider, string> = {
  openrouter: 'OpenRouter',
  groq: 'Groq',
  nanogpt: 'NanoGPT',
  gemini: 'Gemini',
};

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  setCurrentTab,
  provider,
  activeThemeId = 'studio',
}) => {
  const navItems = [
    { id: 'chats', label: 'Salons' },
    { id: 'characters', label: 'Personnages' },
    { id: 'groups', label: 'Groupes' },
    { id: 'personas', label: 'Personas' },
    { id: 'worlds', label: 'Mondes & Lore' },
    { id: 'gallery', label: 'Galerie' },
  ];

  const themeInfo = STORY_THEMES[activeThemeId] || STORY_THEMES.studio;

  return (
    <header className="story-surface-alt/95 backdrop-blur-md border-b sticky top-0 z-40 px-4 lg:px-8 py-3">
      <div className="w-full flex items-center justify-between gap-8">
        {/* Zone 1 : Marque seule sur une ligne */}
        <button
          type="button"
          onClick={() => setCurrentTab('chats')}
          className="text-lg font-bold tracking-tight text-slate-100 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2.5"
        >
          <img
            src="/logo.png"
            alt="Logo StoryAI"
            className="w-8 h-8 rounded-lg object-cover border border-white/10 shadow-sm shrink-0"
          />
          <span>StoryAI</span>
          {activeThemeId !== 'studio' && (
            <span
              className="text-xs font-medium hidden sm:inline"
              style={{ color: themeInfo.colors.accentText }}
            >
              · {themeInfo.name}
            </span>
          )}
        </button>

        {/* Zone 2 : Liens de navigation textuels sur une ligne */}
        <nav className="flex items-center gap-6 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCurrentTab(item.id)}
                style={
                  isActive
                    ? {
                        color: 'var(--story-accent-text)',
                        borderColor: 'var(--story-accent)',
                      }
                    : undefined
                }
                className={`py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                  isActive
                    ? ''
                    : 'text-slate-400 border-transparent hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3 : Action principale unique (+ installation PWA si disponible) */}
        <div className="shrink-0 flex items-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => setCurrentTab('settings')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 border cursor-pointer ${
              currentTab === 'settings'
                ? 'story-accent-btn border-transparent'
                : 'story-surface hover:brightness-125 text-slate-200'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Clés & Réglages ({providerLabels[provider]})</span>
          </button>
        </div>
      </div>
    </header>
  );
};
