import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, limit, query } from 'firebase/firestore';
import { MessageSquare } from 'lucide-react';
import type {
  AppView,
  CropRecord,
  DiseaseCatalogRecord,
  KnowledgeArticle,
  Language,
  TranslationOverride,
  TrustedSource,
  WeatherData,
  WeedCatalogRecord,
} from './types';
import {
  DEFAULT_ARTICLES,
  DEFAULT_CROPS,
  DEFAULT_DISEASES,
  DEFAULT_SOURCES,
  DEFAULT_WEEDS,
  ETHIOPIA_REGIONS,
} from './data/catalog';
import { createTranslator } from './data/translations';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { DetectWorkspace } from './components/DetectWorkspace';
import { KnowledgeView } from './components/KnowledgeView';
import { WeatherView } from './components/WeatherView';
import { AgroBotDrawer } from './components/AgroBotDrawer';
import { ProfileView } from './components/ProfileView';
import { AdminView } from './components/AdminView';
import { apiUrl, readApiJson } from './utils/api';

const LANG_KEY = 'agrovision_lang';
const THEME_KEY = 'agrovision_theme';

const VALID_VIEWS: ReadonlySet<AppView> = new Set([
  'home',
  'detect',
  'weeds',
  'doctor',
  'guide',
  'weather',
  'about',
  'contact',
  'profile',
  'admin',
]);

function readViewFromHash(): AppView {
  if (typeof window === 'undefined') return 'home';
  const raw = window.location.hash.replace(/^#/, '').trim() as AppView;
  return VALID_VIEWS.has(raw) ? raw : 'home';
}

function viewToUrl(view: AppView): string {
  const base = window.location.pathname + window.location.search;
  return view === 'home' ? base : `${base}#${view}`;
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>(() => {
    const initial = readViewFromHash();
    return initial === 'contact' ? 'home' : initial;
  });
  const historyIdxRef = useRef<number>(0);
  const [canGoBack, setCanGoBack] = useState<boolean>(() => {
    const initial = readViewFromHash();
    return initial !== 'home' && initial !== 'contact';
  });
  const [preselectedCrop, setPreselectedCrop] = useState<CropRecord | null>(null);
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'am' || saved === 'om' || saved === 'aa') return saved;
    return 'en';
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light') return false;
    return true; // Default to dark mode
  });

  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Catalog state (seeded seamlessly with bundled agricultural reference data, merged with Firestore admin additions)
  const [crops, setCrops] = useState<CropRecord[]>(DEFAULT_CROPS);
  const [diseases, setDiseases] = useState<DiseaseCatalogRecord[]>(DEFAULT_DISEASES);
  const [weeds, setWeeds] = useState<WeedCatalogRecord[]>(DEFAULT_WEEDS);
  const [articles, setArticles] = useState<KnowledgeArticle[]>(DEFAULT_ARTICLES);
  const [sources, setSources] = useState<TrustedSource[]>(DEFAULT_SOURCES);
  const [translationOverrides, setTranslationOverrides] = useState<TranslationOverride[]>([]);

  // Weather context
  const [selectedRegion, setSelectedRegion] = useState<{ name: string; lat: number; lon: number }>({
    name: ETHIOPIA_REGIONS[0].name,
    lat: ETHIOPIA_REGIONS[0].lat,
    lon: ETHIOPIA_REGIONS[0].lon,
  });
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  // AgroBot drawer
  const [agroBotOpen, setAgroBotOpen] = useState(false);
  const [activeContext, setActiveContext] = useState('');

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    localStorage.setItem(LANG_KEY, language);
    document.documentElement.lang = language;
    document.documentElement.dir = 'ltr';
  }, [language]);

  useEffect(() => {
    localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Sync page navigation with browser & mobile device back/forward buttons
  useEffect(() => {
    const initialHash = readViewFromHash();
    const existingIdx =
      typeof window.history.state?.idx === 'number' ? window.history.state.idx : 0;
    historyIdxRef.current = existingIdx;
    window.history.replaceState(
      { view: initialHash, idx: existingIdx },
      '',
      viewToUrl(initialHash)
    );
    setCanGoBack(existingIdx > 0 || (initialHash !== 'home' && initialHash !== 'contact'));

    if (initialHash === 'contact') {
      setTimeout(() => {
        document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
    }

    const handlePopState = (event: PopStateEvent) => {
      const stateView = event.state?.view as AppView | undefined;
      const targetView =
        stateView && VALID_VIEWS.has(stateView) ? stateView : readViewFromHash();
      const nextIdx = typeof event.state?.idx === 'number' ? event.state.idx : 0;
      historyIdxRef.current = nextIdx;

      if (targetView === 'contact') {
        setActiveView('home');
        setCanGoBack(nextIdx > 0);
        setTimeout(() => {
          document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
        return;
      }

      setActiveView(targetView);
      setCanGoBack(nextIdx > 0 || targetView !== 'home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Auth listener & admin check
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setIsAdmin(false);
        return;
      }
      if (u.email === BOOTSTRAPPED_ADMIN_EMAIL && u.emailVerified) {
        setIsAdmin(true);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'admins', u.uid));
        setIsAdmin(snap.exists());
      } catch {
        setIsAdmin(false);
      }
    });
    return unsub;
  }, []);

  // Load Firestore catalog overrides/additions gracefully
  const loadCatalogs = useCallback(async () => {
    try {
      const [cropSnap, disSnap, weedSnap, artSnap, srcSnap, trSnap] = await Promise.all([
        getDocs(query(collection(db, 'crops'), limit(100))),
        getDocs(query(collection(db, 'diseases'), limit(50))),
        getDocs(query(collection(db, 'weeds'), limit(50))),
        getDocs(query(collection(db, 'articles'), limit(50))),
        getDocs(query(collection(db, 'sources'), limit(30))),
        getDocs(query(collection(db, 'translations'), limit(100))),
      ]);

      if (!cropSnap.empty) {
        const custom = cropSnap.docs.map((d) => d.data() as CropRecord);
        const map = new Map(DEFAULT_CROPS.map((c) => [c.id, c]));
        for (const item of custom) map.set(item.id, { ...map.get(item.id), ...item });
        setCrops(Array.from(map.values()));
      }
      if (!disSnap.empty) {
        const custom = disSnap.docs.map((d) => d.data() as DiseaseCatalogRecord);
        const map = new Map(DEFAULT_DISEASES.map((d) => [d.id, d]));
        for (const item of custom) map.set(item.id, { ...map.get(item.id), ...item });
        setDiseases(Array.from(map.values()));
      }
      if (!weedSnap.empty) {
        const custom = weedSnap.docs.map((d) => d.data() as WeedCatalogRecord);
        const map = new Map(DEFAULT_WEEDS.map((w) => [w.id, w]));
        for (const item of custom) map.set(item.id, { ...map.get(item.id), ...item });
        setWeeds(Array.from(map.values()));
      }
      if (!artSnap.empty) {
        const custom = artSnap.docs.map((d) => d.data() as KnowledgeArticle);
        const map = new Map(DEFAULT_ARTICLES.map((a) => [a.id, a]));
        for (const item of custom) map.set(item.id, { ...map.get(item.id), ...item });
        setArticles(Array.from(map.values()));
      }
      if (!srcSnap.empty) {
        const custom = srcSnap.docs.map((d) => d.data() as TrustedSource);
        const map = new Map(DEFAULT_SOURCES.map((s) => [s.id, s]));
        for (const item of custom) map.set(item.id, { ...map.get(item.id), ...item });
        setSources(Array.from(map.values()));
      }
      if (!trSnap.empty) {
        setTranslationOverrides(trSnap.docs.map((d) => d.data() as TranslationOverride));
      }
    } catch {
      // Quietly continue with bundled agricultural catalog if Firestore reads are temporarily offline
    }
  }, []);

  useEffect(() => {
    loadCatalogs();
  }, [loadCatalogs]);

  // Fetch live Open-Meteo weather when region changes
  useEffect(() => {
    let active = true;
    const fetchWeather = async () => {
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const resp = await fetch(
          apiUrl(`/api/weather?lat=${selectedRegion.lat}&lon=${selectedRegion.lon}`)
        );
        const data = await readApiJson<WeatherData & Record<string, unknown>>(
          resp,
          'Weather request failed.'
        );
        if (active) setWeather(data);
      } catch (err) {
        if (active) {
          setWeatherError(err instanceof Error ? err.message : 'Unable to load weather.');
        }
      } finally {
        if (active) setWeatherLoading(false);
      }
    };
    fetchWeather();
    return () => {
      active = false;
    };
  }, [selectedRegion]);

  const t = useMemo(
    () => createTranslator(language, translationOverrides),
    [language, translationOverrides]
  );

  const weatherSummary = useMemo(() => {
    if (!weather?.current) return undefined;
    return `Location: ${selectedRegion.name}, Temp: ${weather.current.temperature_2m}°C, Humidity: ${weather.current.relative_humidity_2m}%, Rain: ${weather.current.precipitation}mm, Wind: ${weather.current.wind_speed_10m}km/h`;
  }, [weather, selectedRegion.name]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google sign-in error:', err);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    if (activeView === 'admin') {
      window.history.replaceState({ view: 'home', idx: historyIdxRef.current }, '', viewToUrl('home'));
      setActiveView('home');
      setCanGoBack(historyIdxRef.current > 0);
    }
  };

  const handleNavigate = useCallback((view: AppView) => {
    const currentHashView =
      (window.history.state?.view as AppView | undefined) || readViewFromHash();

    if (view === 'contact') {
      if (currentHashView !== 'contact') {
        const nextIdx = historyIdxRef.current + 1;
        historyIdxRef.current = nextIdx;
        window.history.pushState({ view: 'contact', idx: nextIdx }, '', viewToUrl('contact'));
      }
      setActiveView('home');
      setCanGoBack(historyIdxRef.current > 0);
      setTimeout(() => {
        document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }

    if (currentHashView !== view) {
      const nextIdx = historyIdxRef.current + 1;
      historyIdxRef.current = nextIdx;
      window.history.pushState({ view, idx: nextIdx }, '', viewToUrl(view));
    }
    setActiveView(view);
    setCanGoBack(historyIdxRef.current > 0 || view !== 'home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleBack = useCallback(() => {
    if (historyIdxRef.current > 0) {
      window.history.back();
      return;
    }
    if (activeView !== 'home') {
      window.history.replaceState({ view: 'home', idx: 0 }, '', viewToUrl('home'));
      setActiveView('home');
      setCanGoBack(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [activeView]);

  const handleSelectCropAndDetect = useCallback(
    (crop: CropRecord) => {
      setPreselectedCrop(crop);
      handleNavigate('detect');
    },
    [handleNavigate]
  );

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F6F8F5] dark:bg-[#0B120E] text-[#14201A] dark:text-[#ECF2EE]">
        <Header
          activeView={activeView}
          onNavigate={handleNavigate}
          canGoBack={canGoBack}
          onBack={handleBack}
          language={language}
          onLanguageChange={setLanguage}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          user={user}
          isAdmin={isAdmin}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          t={t}
        />

        <main className="flex-1">
          {activeView === 'home' && (
            <HomeView
              crops={crops}
              diseases={diseases}
              weeds={weeds}
              articles={articles}
              language={language}
              onLanguageChange={setLanguage}
              darkMode={darkMode}
              onToggleDark={() => setDarkMode((d) => !d)}
              onNavigate={handleNavigate}
              onSelectCropAndDetect={handleSelectCropAndDetect}
              onOpenAgroBot={() => setAgroBotOpen(true)}
              t={t}
            />
          )}

          {(activeView === 'detect' || activeView === 'weeds' || activeView === 'doctor') && (
            <DetectWorkspace
              initialMode={
                activeView === 'weeds' ? 'weed' : activeView === 'doctor' ? 'health' : 'disease'
              }
              crops={crops}
              preselectedCrop={preselectedCrop}
              language={language}
              user={user}
              locationName={selectedRegion.name}
              weatherSummary={weatherSummary}
              weather={weather}
              onSignIn={handleSignIn}
              onContextUpdate={setActiveContext}
              onOpenAgroBot={() => setAgroBotOpen(true)}
              t={t}
            />
          )}

          {activeView === 'guide' && (
            <KnowledgeView articles={articles} sources={sources} t={t} />
          )}

          {activeView === 'weather' && (
            <WeatherView
              weather={weather}
              loading={weatherLoading}
              error={weatherError}
              selectedRegion={selectedRegion}
              onSelectRegion={setSelectedRegion}
              t={t}
            />
          )}

          {activeView === 'about' && (
            <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
                About AgroVision AI
              </h1>
              <p className="text-base text-[#3E5248] dark:text-[#B8C8BE] leading-relaxed">
                AgroVision AI is built to make practical crop health guidance accessible to farmers
                in Ethiopia and across Africa in four regional languages — English, Amharic
                (አማርኛ), Afaan Oromoo, and Afar (Qafar af).
              </p>
              <p className="text-base text-[#3E5248] dark:text-[#B8C8BE] leading-relaxed">
                Unlike simple photo classifiers that guess a single disease name, AgroVision AI
                combines image analysis with interactive field-condition questions, live local
                weather risk context, and authoritative agricultural research references while
                clearly separating possible visual findings from confirmed laboratory diagnoses.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => handleNavigate('detect')}
                  className="px-6 py-3 rounded-lg bg-[#143628] text-white text-sm font-semibold hover:bg-[#1B4A36] dark:bg-[#2E7D4F] cursor-pointer"
                >
                  {t('heroPrimaryCta')}
                </button>
              </div>
            </div>
          )}

          {activeView === 'profile' && (
            <ProfileView
              user={user}
              isAdmin={isAdmin}
              crops={crops}
              language={language}
              onLanguageChange={setLanguage}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onNavigate={handleNavigate}
              t={t}
            />
          )}

          {activeView === 'admin' && (
            <AdminView
              isAdmin={isAdmin}
              crops={crops}
              diseases={diseases}
              weeds={weeds}
              articles={articles}
              sources={sources}
              translations={translationOverrides}
              onRefreshCatalog={loadCatalogs}
              t={t}
            />
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-[#DCE3DD] dark:border-[#1E2E26] bg-white dark:bg-[#0D1510] py-10 mt-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-1">
              <div className="font-display text-lg font-semibold text-[#143628] dark:text-[#ECF2EE]">
                AgroVision AI
              </div>
              <p className="text-xs text-[#5B6F64] dark:text-[#96ABA0] max-w-md">
                Intelligent agricultural disease, weed, and farm health assistance for Ethiopia and
                Africa. Advisory information never replaces local extension inspection.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#44574D] dark:text-[#A9B8AF]">
              <button type="button" onClick={() => handleNavigate('detect')} className="hover:text-[#143628] dark:hover:text-[#ECF2EE] cursor-pointer">
                {t('navDetect')}
              </button>
              <button type="button" onClick={() => handleNavigate('weeds')} className="hover:text-[#143628] dark:hover:text-[#ECF2EE] cursor-pointer">
                {t('navWeeds')}
              </button>
              <button type="button" onClick={() => handleNavigate('guide')} className="hover:text-[#143628] dark:hover:text-[#ECF2EE] cursor-pointer">
                {t('navGuide')}
              </button>
              <button type="button" onClick={() => handleNavigate('weather')} className="hover:text-[#143628] dark:hover:text-[#ECF2EE] cursor-pointer">
                {t('navWeather')}
              </button>
              <button type="button" onClick={() => handleNavigate('about')} className="hover:text-[#143628] dark:hover:text-[#ECF2EE] cursor-pointer">
                {t('navAbout')}
              </button>
              <button type="button" onClick={() => handleNavigate('contact')} className="hover:text-[#143628] dark:hover:text-[#ECF2EE] cursor-pointer">
                {t('navContact')}
              </button>
              {isAdmin && (
                <button type="button" onClick={() => handleNavigate('admin')} className="hover:text-[#143628] dark:hover:text-[#ECF2EE] cursor-pointer">
                  {t('navAdmin')}
                </button>
              )}
            </div>
          </div>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-6 pt-6 border-t border-[#E6ECE7] dark:border-[#1B2922] text-xs text-[#64786D] dark:text-[#84998D]">
            © {new Date().getFullYear()} AgroVision AI. All rights reserved.
          </div>
        </footer>

        {/* Floating AgroBot Button */}
        {!agroBotOpen && (
          <button
            type="button"
            onClick={() => setAgroBotOpen(true)}
            className="no-print fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#143628] dark:bg-[#2E7D4F] text-white text-sm font-semibold shadow-lg hover:bg-[#1B4A36] dark:hover:bg-[#3A9660] transition-colors cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            <span>{t('askAgroBot')}</span>
          </button>
        )}

        <AgroBotDrawer
          open={agroBotOpen}
          onClose={() => setAgroBotOpen(false)}
          language={language}
          activeContext={activeContext}
          t={t}
        />
      </div>
    </ErrorBoundary>
  );
}
