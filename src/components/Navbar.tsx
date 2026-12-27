import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { t } from '../lib/i18n';
import type { Language } from '../lib/types';

export type NavTab = 'explore' | 'trending' | 'community' | 'messages' | 'dashboard';

interface NavbarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isSignedIn: boolean;
  onPrimaryAction: () => void;
  language: Language;
  unreadCount: number;
}

export function Navbar({
  activeTab,
  onSelectTab,
  isSignedIn,
  onPrimaryAction,
  language,
  unreadCount,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: NavTab; label: string }[] = [
    { id: 'explore', label: t(language, 'navExplore') },
    { id: 'trending', label: t(language, 'navTrending') },
    { id: 'community', label: t(language, 'navCommunity') },
    { id: 'messages', label: t(language, 'navMessages') },
    { id: 'dashboard', label: t(language, 'navDashboard') },
  ];

  const handleNav = (id: NavTab) => {
    onSelectTab(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-[#F8F9FB]/92 dark:bg-[#0B0F17]/92 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
      <div className="max-w-[1280px] mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          onClick={() => handleNav('explore')}
          className="text-[17px] font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
        >
          {t(language, 'brand')}
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded ${
                  active
                    ? 'text-slate-950 dark:text-white'
                    : 'hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
                {item.id === 'dashboard' && unreadCount > 0 && (
                  <span className="ml-1 font-mono text-[11px] tabular-nums text-[#1D4ED8] dark:text-blue-400">
                    ({unreadCount})
                  </span>
                )}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#1D4ED8] dark:bg-blue-500" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onPrimaryAction}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1D4ED8]"
          >
            {isSignedIn ? t(language, 'shareIdea') : t(language, 'signIn')}
          </button>

          <button
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-5 py-3 flex flex-col gap-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              className={`w-full text-left px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'bg-slate-100 dark:bg-slate-800 text-[#1D4ED8] dark:text-blue-400'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              {item.label}
              {item.id === 'dashboard' && unreadCount > 0 && (
                <span className="ml-2 font-mono text-xs tabular-nums text-[#1D4ED8] dark:text-blue-400">
                  ({unreadCount})
                </span>
              )}
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}
