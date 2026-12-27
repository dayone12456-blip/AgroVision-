import { useState } from 'react';
import { ArrowLeft, Menu, Moon, Sun, X, Globe } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppView, Language } from '../types';
import { LANGUAGE_OPTIONS, type TranslationKey } from '../data/translations';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  canGoBack: boolean;
  onBack: () => void;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  t: (key: TranslationKey) => string;
}

export function Header({
  activeView,
  onNavigate,
  canGoBack,
  onBack,
  language,
  onLanguageChange,
  darkMode,
  onToggleDark,
  user,
  isAdmin,
  onSignIn,
  onSignOut,
  t,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryLinks: Array<{ view: AppView; label: string }> = [
    { view: 'home', label: t('navHome') },
    { view: 'detect', label: t('navDetect') },
    { view: 'weeds', label: t('navWeeds') },
    { view: 'guide', label: t('navGuide') },
    { view: 'weather', label: t('navWeather') },
  ];

  const handleNav = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#DCE3DD] dark:border-[#1E2E26] bg-[#F6F8F5]/95 dark:bg-[#0B120E]/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
        {/* Zone 1: Back Button + Single-line Brand Wordmark */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
          <button
            type="button"
            onClick={onBack}
            disabled={!canGoBack}
            aria-label="Go back to previous page"
            title={canGoBack ? 'Back to previous page' : 'Back'}
            className={`w-9 h-9 inline-flex items-center justify-center rounded-lg border transition-colors shrink-0 ${
              canGoBack
                ? 'border-[#CFD8D1] dark:border-[#2A4035] bg-white dark:bg-[#111B16] text-[#143628] dark:text-[#ECF2EE] hover:border-[#2E7D4F] dark:hover:border-[#5EB481] hover:bg-[#EDF3EE] dark:hover:bg-[#182820] cursor-pointer'
                : 'border-[#DCE3DD] dark:border-[#1C2B23] bg-[#EFF3EF] dark:bg-[#0E1612] text-[#8CA095] dark:text-[#4D6357] opacity-55 cursor-not-allowed'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => handleNav('home')}
            className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#143628] dark:text-[#ECF2EE] whitespace-nowrap shrink-0 cursor-pointer"
          >
            AgroVision AI
          </button>
        </div>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
          {primaryLinks.map((item) => {
            const isActive =
              activeView === item.view || (item.view === 'detect' && activeView === 'doctor');
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => handleNav(item.view)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#143628] dark:text-[#7CD09E]'
                    : 'text-[#44574D] dark:text-[#A9B8AF] hover:text-[#143628] dark:hover:text-[#ECF2EE]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] bg-[#2E7D4F] dark:bg-[#5EB481] rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Language + Theme + Primary Auth Action */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <label className="flex items-center gap-1 sm:gap-1.5 text-xs font-medium text-[#35483E] dark:text-[#C4D1C9] border border-[#CFD8D1] dark:border-[#24372D] rounded-lg px-1.5 sm:px-2 py-1.5 bg-white dark:bg-[#111B16]">
            <Globe className="w-3.5 h-3.5 shrink-0 opacity-75" />
            <span className="sr-only">Language</span>
            <select
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as Language)}
              aria-label="Select language"
              className="bg-transparent focus:outline-none cursor-pointer pr-0.5 text-xs font-medium max-w-[72px] sm:max-w-none"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-white dark:bg-[#111B16] text-[#14201A] dark:text-[#ECF2EE]">
                  {opt.native}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={onToggleDark}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-9 h-9 flex items-center justify-center rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-white dark:bg-[#111B16] text-[#283B31] dark:text-[#D5E1D9] hover:border-[#2E7D4F] transition-colors cursor-pointer shrink-0"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className="hidden sm:inline-flex items-center px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#143628] text-white hover:bg-[#1B4A36] dark:bg-[#2E7D4F] dark:hover:bg-[#3A9660] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('navProfile')}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="hidden sm:inline-flex items-center px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#143628] text-white hover:bg-[#1B4A36] dark:bg-[#2E7D4F] dark:hover:bg-[#3A9660] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('signIn')}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden w-10 h-10 flex items-center justify-center rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-white dark:bg-[#111B16] text-[#143628] dark:text-[#ECF2EE] cursor-pointer shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#DCE3DD] dark:border-[#1E2E26] bg-white dark:bg-[#0F1813] px-4 py-4 space-y-3">
          <div className="grid grid-cols-1 gap-1">
            {[
              { view: 'home' as AppView, label: t('navHome') },
              { view: 'detect' as AppView, label: t('navDetect') },
              { view: 'weeds' as AppView, label: t('navWeeds') },
              { view: 'doctor' as AppView, label: t('navDoctor') },
              { view: 'guide' as AppView, label: t('navGuide') },
              { view: 'weather' as AppView, label: t('navWeather') },
              { view: 'about' as AppView, label: t('navAbout') },
              { view: 'contact' as AppView, label: t('navContact') },
              { view: 'profile' as AppView, label: t('navProfile') },
              ...(isAdmin ? [{ view: 'admin' as AppView, label: t('navAdmin') }] : []),
            ].map((item) => (
              <button
                key={item.view}
                type="button"
                onClick={() => handleNav(item.view)}
                className={`text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  activeView === item.view
                    ? 'bg-[#EAF2EC] dark:bg-[#1A2D23] text-[#143628] dark:text-[#7CD09E]'
                    : 'text-[#31443A] dark:text-[#C4D1C9] hover:bg-[#F3F6F2] dark:hover:bg-[#16231C]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-[#E1E7E2] dark:border-[#1E2E26] flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[#52655B] dark:text-[#9CB0A4]">Language</span>
              <select
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as Language)}
                className="text-sm font-medium border border-[#CFD8D1] dark:border-[#24372D] rounded-lg px-3 py-2 bg-[#F6F8F5] dark:bg-[#15211A] text-[#14201A] dark:text-[#ECF2EE]"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.native} ({opt.label})
                  </option>
                ))}
              </select>
            </div>

            {user ? (
              <button
                type="button"
                onClick={() => {
                  onSignOut();
                  setMobileOpen(false);
                }}
                className="w-full py-2.5 text-sm font-semibold rounded-lg border border-[#CFD8D1] dark:border-[#2C4135] text-[#143628] dark:text-[#ECF2EE]"
              >
                {t('signOut')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onSignIn();
                  setMobileOpen(false);
                }}
                className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#143628] text-white dark:bg-[#2E7D4F]"
              >
                {t('signIn')}
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
