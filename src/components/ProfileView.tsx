import { useEffect, useState, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { Download, LogOut, Shield, Trash2 } from 'lucide-react';
import type { AppView, CropRecord, Language, SavedAnalysis } from '../types';
import { LANGUAGE_OPTIONS, type TranslationKey } from '../data/translations';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { downloadAnalysisPdf } from '../utils/pdf';

interface ProfileViewProps {
  user: User | null;
  isAdmin: boolean;
  crops: CropRecord[];
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onNavigate: (view: AppView) => void;
  t: (key: TranslationKey) => string;
}

export function ProfileView({
  user,
  isAdmin,
  crops,
  language,
  onLanguageChange,
  onSignIn,
  onSignOut,
  onNavigate,
  t,
}: ProfileViewProps) {
  const [farmName, setFarmName] = useState('');
  const [region, setRegion] = useState('');
  const [farmSize, setFarmSize] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [selectedCrops, setSelectedCrops] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [hasExistingProfile, setHasExistingProfile] = useState(false);

  const [analyses, setAnalyses] = useState<SavedAnalysis[]>([]);
  const [loadingAnalyses, setLoadingAnalyses] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'disease' | 'weed' | 'health_check'>('all');

  useEffect(() => {
    if (!user) return;
    let active = true;

    const loadProfileAndHistory = async () => {
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (active && snap.exists()) {
          const data = snap.data();
          setHasExistingProfile(true);
          setDisplayName(data.displayName || user.displayName || 'Farmer');
          setFarmName(data.farmName || '');
          setRegion(data.region || '');
          setFarmSize(data.farmSizeHectares ? String(data.farmSizeHectares) : '');
          setSelectedCrops(Array.isArray(data.selectedCrops) ? data.selectedCrops : []);
        } else if (active) {
          setHasExistingProfile(false);
          setDisplayName(user.displayName || 'Farmer');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
      }

      if (!active) return;
      setLoadingAnalyses(true);
      try {
        const q = query(
          collection(db, 'analyses'),
          where('ownerId', '==', user.uid),
          limit(50)
        );
        const res = await getDocs(q);
        if (active) {
          const items = res.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SavedAnalysis, 'id'>),
          }));
          items.sort((a, b) => {
            const sa = typeof a.createdAt === 'object' && a.createdAt?.seconds ? a.createdAt.seconds : 0;
            const sb = typeof b.createdAt === 'object' && b.createdAt?.seconds ? b.createdAt.seconds : 0;
            return sb - sa;
          });
          setAnalyses(items);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'analyses');
      } finally {
        if (active) setLoadingAnalyses(false);
      }
    };

    loadProfileAndHistory();
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-8 sm:p-10 space-y-4">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
            {t('signInPromptTitle')}
          </h1>
          <p className="text-sm text-[#4F6258] dark:text-[#A3B4AA] leading-relaxed">
            {t('signInPromptDesc')}
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-2 inline-flex items-center px-6 py-3 rounded-lg bg-[#143628] text-white text-sm font-semibold hover:bg-[#1B4A36] dark:bg-[#2E7D4F] cursor-pointer"
          >
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice('');
    try {
      const sizeNum = Number(farmSize);
      const base = {
        displayName: (displayName.trim() || user.displayName || 'Farmer').slice(0, 100),
        email: (user.email || '').slice(0, 200),
        farmName: farmName.trim().slice(0, 120),
        region: region.trim().slice(0, 120),
        farmSizeHectares: Number.isFinite(sizeNum) && sizeNum >= 0 ? sizeNum : 0,
        preferredLanguage: language,
        selectedCrops: selectedCrops.slice(0, 30),
        updatedAt: serverTimestamp(),
      };
      if (hasExistingProfile) {
        await updateDoc(doc(db, 'users', user.uid), base);
      } else {
        await setDoc(doc(db, 'users', user.uid), {
          uid: user.uid,
          ...base,
          createdAt: serverTimestamp(),
        });
        setHasExistingProfile(true);
      }
      setSavedNotice(t('profileSaved'));
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setSaving(false);
    }
  };

  const toggleCrop = (cropId: string) => {
    setSelectedCrops((prev) =>
      prev.includes(cropId) ? prev.filter((id) => id !== cropId) : [...prev, cropId].slice(0, 30)
    );
  };

  const handleDeleteAnalysis = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'analyses', id));
      setAnalyses((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `analyses/${id}`);
    }
  };

  const visibleAnalyses = analyses.filter((a) => historyFilter === 'all' || a.type === historyFilter);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
            {t('profileTitle')}
          </h1>
          <p className="text-sm text-[#54675D] dark:text-[#9EB0A6] mt-1">
            {user.email}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#E9F1EB] dark:bg-[#1A2D23] text-[#143628] dark:text-[#7CD09E] cursor-pointer"
            >
              <Shield className="w-4 h-4" />
              {t('navAdmin')}
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-[#CFD8D1] dark:border-[#2A3F34] text-[#143628] dark:text-[#ECF2EE] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {t('signOut')}
          </button>
        </div>
      </div>

      {/* Farm Profile Form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-6 sm:p-8 space-y-5"
      >
        <h2 className="text-lg font-semibold font-sans text-[#143628] dark:text-[#ECF2EE]">
          Personal &amp; Farm Profile
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="space-y-1 text-xs font-medium text-[#4F6258] dark:text-[#A3B4AA]">
            <span>Full name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-[#F8FAF8] dark:bg-[#0D1611] text-[#14201A] dark:text-[#ECF2EE]"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-[#4F6258] dark:text-[#A3B4AA]">
            <span>Farm name</span>
            <input
              type="text"
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
              placeholder="e.g., Highland Terrace Farm"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-[#F8FAF8] dark:bg-[#0D1611] text-[#14201A] dark:text-[#ECF2EE]"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-[#4F6258] dark:text-[#A3B4AA]">
            <span>Region / Woreda</span>
            <input
              type="text"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="e.g., Jimma, Oromia"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-[#F8FAF8] dark:bg-[#0D1611] text-[#14201A] dark:text-[#ECF2EE]"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-[#4F6258] dark:text-[#A3B4AA]">
            <span>Size (hectares) &amp; Language</span>
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                step="0.1"
                value={farmSize}
                onChange={(e) => setFarmSize(e.target.value)}
                placeholder="1.5"
                className="w-24 px-2.5 py-2 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-[#F8FAF8] dark:bg-[#0D1611] text-[#14201A] dark:text-[#ECF2EE]"
              />
              <select
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as Language)}
                className="flex-1 px-2.5 py-2 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-[#F8FAF8] dark:bg-[#0D1611] text-[#14201A] dark:text-[#ECF2EE]"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.native}
                  </option>
                ))}
              </select>
            </div>
          </label>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-[#4F6258] dark:text-[#A3B4AA]">
            Selected Crops on Your Farm ({selectedCrops.length}/30)
          </div>
          <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto">
            {crops.slice(0, 32).map((crop) => {
              const active = selectedCrops.includes(crop.id);
              return (
                <button
                  key={crop.id}
                  type="button"
                  onClick={() => toggleCrop(crop.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#143628] text-white border-[#143628] dark:bg-[#2E7D4F] dark:border-[#2E7D4F]'
                      : 'border-[#CFD8D1] dark:border-[#24372D] text-[#35483E] dark:text-[#B4C4BA]'
                  }`}
                >
                  {crop.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-[#143628] text-white text-sm font-semibold hover:bg-[#1B4A36] dark:bg-[#2E7D4F] cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving...' : t('saveProfile')}
          </button>
          {savedNotice && (
            <span className="text-sm text-[#2E7D4F] dark:text-[#7CD09E] font-medium">
              {savedNotice}
            </span>
          )}
        </div>
      </form>

      {/* Saved Analysis History */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
            Saved Analyses &amp; Reports
          </h2>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E8EFE9] dark:bg-[#14221B]">
            {[
              { id: 'all' as const, label: 'All' },
              { id: 'disease' as const, label: 'Disease' },
              { id: 'weed' as const, label: 'Weed' },
              { id: 'health_check' as const, label: 'Health Check' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHistoryFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  historyFilter === tab.id
                    ? 'bg-white dark:bg-[#1E3328] text-[#143628] dark:text-[#ECF2EE] shadow-sm'
                    : 'text-[#4F6258] dark:text-[#A3B4AA]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loadingAnalyses ? (
          <div className="text-sm text-[#54675D] dark:text-[#9EB0A6]">Loading saved reports...</div>
        ) : visibleAnalyses.length === 0 ? (
          <div className="rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-8 text-center text-sm text-[#54675D] dark:text-[#9EB0A6]">
            {t('noSavedAnalyses')}
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {visibleAnalyses.map((item) => {
              const dateLabel =
                typeof item.createdAt === 'object' && item.createdAt?.toDate
                  ? item.createdAt.toDate().toLocaleDateString()
                  : '';
              return (
                <article
                  key={item.id}
                  className="p-5 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-[#5B6F64] dark:text-[#96ABA0] capitalize">
                        {item.cropName} · {item.type.replace('_', ' ')} · {item.certaintyLevel}
                        {dateLabel ? ` · ${dateLabel}` : ''}
                      </div>
                      <h3 className="text-base font-semibold text-[#143628] dark:text-[#ECF2EE] mt-0.5">
                        {item.title}
                      </h3>
                    </div>
                  </div>
                  <p className="text-sm text-[#4A5D52] dark:text-[#A9B8AF] line-clamp-3">
                    {item.summary}
                  </p>
                  <div className="flex items-center gap-2 pt-2 mt-auto">
                    <button
                      type="button"
                      onClick={() =>
                        downloadAnalysisPdf({
                          subtitle: `Saved ${item.type.replace('_', ' ')} report`,
                          title: item.title,
                          cropName: item.cropName,
                          scientificName: item.scientificName,
                          certaintyLevel: item.certaintyLevel,
                          severity: item.severity,
                          confidencePercent: item.confidencePercent,
                          locationName: item.locationName,
                          dateLabel,
                          summary: item.summary,
                          sections: [{ heading: 'Saved Recommendations', items: item.recommendations || [] }],
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#CFD8D1] dark:border-[#2A3F34] text-[#143628] dark:text-[#ECF2EE] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAnalysis(item.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg text-[#8F2D22] dark:text-[#F09A90] hover:bg-[#FDF2F1] dark:hover:bg-[#261614] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
