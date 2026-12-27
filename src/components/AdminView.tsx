import { useEffect, useState, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { Plus, Trash2 } from 'lucide-react';
import type {
  ContactMessageRecord,
  CropCategory,
  CropRecord,
  DiseaseCatalogRecord,
  KnowledgeArticle,
  TranslationOverride,
  TrustedSource,
  WeedCatalogRecord,
} from '../types';
import type { TranslationKey } from '../data/translations';
import { db, handleFirestoreError, OperationType } from '../firebase';

type AdminTab = 'overview' | 'crops' | 'diseases' | 'weeds' | 'articles' | 'sources' | 'translations' | 'messages';

interface AdminViewProps {
  isAdmin: boolean;
  crops: CropRecord[];
  diseases: DiseaseCatalogRecord[];
  weeds: WeedCatalogRecord[];
  articles: KnowledgeArticle[];
  sources: TrustedSource[];
  translations: TranslationOverride[];
  onRefreshCatalog: () => void;
  t: (key: TranslationKey) => string;
}

const slugify = (val: string) =>
  val
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || `item-${Date.now()}`;

export function AdminView({
  isAdmin,
  crops,
  diseases,
  weeds,
  articles,
  sources,
  translations,
  onRefreshCatalog,
  t,
}: AdminViewProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [status, setStatus] = useState('');
  const [counts, setCounts] = useState({ users: 0, analyses: 0, messages: 0 });
  const [messages, setMessages] = useState<ContactMessageRecord[]>([]);

  // Form states
  const [cropForm, setCropForm] = useState({
    name: '',
    scientificName: '',
    category: 'cereal' as CropCategory,
    description: '',
  });
  const [diseaseForm, setDiseaseForm] = useState({
    name: '',
    scientificName: '',
    cropCategory: 'Maize',
    category: 'fungal' as DiseaseCatalogRecord['category'],
    symptoms: '',
    management: '',
  });
  const [weedForm, setWeedForm] = useState({
    commonName: '',
    scientificName: '',
    family: '',
    category: 'broadleaf' as WeedCatalogRecord['category'],
    invasive: false,
    description: '',
    controlSummary: '',
  });
  const [articleForm, setArticleForm] = useState({
    title: '',
    category: 'Crop diseases',
    summary: '',
    explanation: '',
    prevention: '',
    referenceUrl: '',
  });
  const [sourceForm, setSourceForm] = useState({
    name: '',
    url: 'https://',
    region: 'Ethiopia',
    category: 'Research',
  });
  const [trForm, setTrForm] = useState({ key: '', en: '', am: '', om: '', aa: '' });

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;

    const loadStats = async () => {
      try {
        const [uCount, aCount, mCount, msgSnap] = await Promise.all([
          getCountFromServer(collection(db, 'users')),
          getCountFromServer(collection(db, 'analyses')),
          getCountFromServer(collection(db, 'contactMessages')),
          getDocs(query(collection(db, 'contactMessages'), limit(30))),
        ]);
        if (active) {
          setCounts({
            users: uCount.data().count,
            analyses: aCount.data().count,
            messages: mCount.data().count,
          });
          setMessages(
            msgSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ContactMessageRecord, 'id'>),
            }))
          );
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'admin-stats');
      }
    };

    loadStats();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-8 space-y-2">
          <h1 className="font-display text-2xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
            {t('adminTitle')}
          </h1>
          <p className="text-sm text-[#4F6258] dark:text-[#A3B4AA]">{t('adminAccessDenied')}</p>
        </div>
      </div>
    );
  }

  const addCrop = async (e: FormEvent) => {
    e.preventDefault();
    const id = slugify(cropForm.name);
    try {
      await setDoc(doc(db, 'crops', id), {
        id,
        name: cropForm.name.trim().slice(0, 100),
        scientificName: cropForm.scientificName.trim().slice(0, 140),
        category: cropForm.category,
        description: cropForm.description.trim().slice(0, 600),
        isCustom: true,
        updatedAt: serverTimestamp(),
      });
      setCropForm({ name: '', scientificName: '', category: 'cereal', description: '' });
      setStatus(`Added crop "${id}".`);
      onRefreshCatalog();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `crops/${id}`);
    }
  };

  const addDisease = async (e: FormEvent) => {
    e.preventDefault();
    const id = slugify(diseaseForm.name);
    try {
      await setDoc(doc(db, 'diseases', id), {
        id,
        name: diseaseForm.name.trim().slice(0, 140),
        scientificName: diseaseForm.scientificName.trim().slice(0, 140),
        cropCategory: diseaseForm.cropCategory.trim().slice(0, 80),
        category: diseaseForm.category,
        symptoms: diseaseForm.symptoms.trim().slice(0, 1000),
        management: diseaseForm.management.trim().slice(0, 1000),
        updatedAt: serverTimestamp(),
      });
      setDiseaseForm({ name: '', scientificName: '', cropCategory: 'Maize', category: 'fungal', symptoms: '', management: '' });
      setStatus(`Saved disease "${id}".`);
      onRefreshCatalog();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `diseases/${id}`);
    }
  };

  const addWeed = async (e: FormEvent) => {
    e.preventDefault();
    const id = slugify(weedForm.commonName);
    try {
      await setDoc(doc(db, 'weeds', id), {
        id,
        commonName: weedForm.commonName.trim().slice(0, 140),
        scientificName: weedForm.scientificName.trim().slice(0, 140),
        family: weedForm.family.trim().slice(0, 100),
        category: weedForm.category,
        invasive: weedForm.invasive,
        description: weedForm.description.trim().slice(0, 1000),
        controlSummary: weedForm.controlSummary.trim().slice(0, 1000),
        updatedAt: serverTimestamp(),
      });
      setWeedForm({ commonName: '', scientificName: '', family: '', category: 'broadleaf', invasive: false, description: '', controlSummary: '' });
      setStatus(`Saved weed "${id}".`);
      onRefreshCatalog();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `weeds/${id}`);
    }
  };

  const addArticle = async (e: FormEvent) => {
    e.preventDefault();
    const id = slugify(articleForm.title);
    try {
      await setDoc(doc(db, 'articles', id), {
        id,
        title: articleForm.title.trim().slice(0, 180),
        category: articleForm.category.trim().slice(0, 80),
        summary: articleForm.summary.trim().slice(0, 500),
        explanation: articleForm.explanation.trim().slice(0, 4000),
        prevention: articleForm.prevention.trim().slice(0, 1500),
        referenceUrl: articleForm.referenceUrl.trim().slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      setArticleForm({ title: '', category: 'Crop diseases', summary: '', explanation: '', prevention: '', referenceUrl: '' });
      setStatus(`Published article "${id}".`);
      onRefreshCatalog();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `articles/${id}`);
    }
  };

  const addSource = async (e: FormEvent) => {
    e.preventDefault();
    if (!sourceForm.url.startsWith('https://')) {
      setStatus('Source URL must begin with https://');
      return;
    }
    const id = slugify(sourceForm.name);
    try {
      await setDoc(doc(db, 'sources', id), {
        id,
        name: sourceForm.name.trim().slice(0, 160),
        url: sourceForm.url.trim().slice(0, 400),
        region: sourceForm.region.trim().slice(0, 100),
        category: sourceForm.category.trim().slice(0, 80),
        updatedAt: serverTimestamp(),
      });
      setSourceForm({ name: '', url: 'https://', region: 'Ethiopia', category: 'Research' });
      setStatus(`Saved trusted source "${id}".`);
      onRefreshCatalog();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `sources/${id}`);
    }
  };

  const addTranslation = async (e: FormEvent) => {
    e.preventDefault();
    const id = slugify(trForm.key);
    try {
      await setDoc(doc(db, 'translations', id), {
        id,
        key: trForm.key.trim().slice(0, 120),
        en: trForm.en.trim().slice(0, 500),
        am: trForm.am.trim().slice(0, 500),
        om: trForm.om.trim().slice(0, 500),
        aa: trForm.aa.trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      });
      setTrForm({ key: '', en: '', am: '', om: '', aa: '' });
      setStatus(`Updated translation override "${trForm.key}".`);
      onRefreshCatalog();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `translations/${id}`);
    }
  };

  const removeDoc = async (col: string, id: string) => {
    try {
      await deleteDoc(doc(db, col, id));
      if (col === 'contactMessages') {
        setMessages((prev) => prev.filter((m) => m.id !== id));
      } else {
        onRefreshCatalog();
      }
      setStatus(`Deleted ${col}/${id}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${col}/${id}`);
    }
  };

  const inputCls =
    'px-3 py-2 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-[#F8FAF8] dark:bg-[#0D1611] text-[#14201A] dark:text-[#ECF2EE]';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
            {t('adminTitle')}
          </h1>
          <p className="text-sm text-[#54675D] dark:text-[#9EB0A6]">
            Manage crops, diseases, weeds, articles, trusted sources, translations, and messages.
          </p>
        </div>
        {status && (
          <div className="text-xs font-medium text-[#2E7D4F] dark:text-[#7CD09E]">{status}</div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['overview', 'Overview'],
            ['crops', 'Crops'],
            ['diseases', 'Diseases'],
            ['weeds', 'Weeds'],
            ['articles', 'Articles'],
            ['sources', 'Sources'],
            ['translations', 'Translations'],
            ['messages', 'Messages'],
          ] as Array<[AdminTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
              tab === id
                ? 'bg-[#143628] text-white dark:bg-[#2E7D4F]'
                : 'bg-[#E9EFEA] dark:bg-[#15221B] text-[#35483E] dark:text-[#B4C4BA]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Registered Farmers', val: counts.users },
            { label: 'Saved Analyses', val: counts.analyses },
            { label: 'Contact Inquiries', val: counts.messages },
            { label: 'Total Crops in Catalog', val: crops.length },
            { label: 'Diseases Listed', val: diseases.length },
            { label: 'Weeds Listed', val: weeds.length },
            { label: 'Knowledge Articles', val: articles.length },
            { label: 'Trusted Sources', val: sources.length },
          ].map((k) => (
            <div
              key={k.label}
              className="p-5 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16]"
            >
              <div className="text-xs text-[#5B6F64] dark:text-[#96ABA0]">{k.label}</div>
              <div className="mt-1 font-display text-3xl font-semibold tabular-nums text-[#143628] dark:text-[#ECF2EE]">
                {k.val}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'crops' && (
        <div className="space-y-6">
          <form
            onSubmit={addCrop}
            className="p-6 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] grid sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <input required placeholder="Crop name" value={cropForm.name} onChange={(e) => setCropForm((p) => ({ ...p, name: e.target.value }))} className={inputCls} />
            <input placeholder="Scientific name" value={cropForm.scientificName} onChange={(e) => setCropForm((p) => ({ ...p, scientificName: e.target.value }))} className={inputCls} />
            <select value={cropForm.category} onChange={(e) => setCropForm((p) => ({ ...p, category: e.target.value as CropCategory }))} className={inputCls}>
              <option value="cereal">Cereal</option>
              <option value="legume">Legume</option>
              <option value="vegetable">Vegetable</option>
              <option value="fruit">Fruit</option>
              <option value="cash">Cash &amp; Industrial</option>
              <option value="other">Other</option>
            </select>
            <input required placeholder="Short description" value={cropForm.description} onChange={(e) => setCropForm((p) => ({ ...p, description: e.target.value }))} className={inputCls} />
            <button type="submit" className="sm:col-span-2 lg:col-span-4 justify-self-start inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#143628] text-white dark:bg-[#2E7D4F] cursor-pointer">
              <Plus className="w-4 h-4" /> Add Crop to Firestore
            </button>
          </form>
          <SimpleTable
            rows={crops.map((c) => ({
              id: c.id,
              primary: c.name,
              meta: `${c.category} · ${c.scientificName}`,
              onDelete: c.isCustom ? () => removeDoc('crops', c.id) : undefined,
            }))}
          />
        </div>
      )}

      {tab === 'diseases' && (
        <div className="space-y-6">
          <form onSubmit={addDisease} className="p-6 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] grid sm:grid-cols-2 gap-3">
            <input required placeholder="Disease name" value={diseaseForm.name} onChange={(e) => setDiseaseForm((p) => ({ ...p, name: e.target.value }))} className={inputCls} />
            <input placeholder="Scientific name" value={diseaseForm.scientificName} onChange={(e) => setDiseaseForm((p) => ({ ...p, scientificName: e.target.value }))} className={inputCls} />
            <input placeholder="Crop group (e.g., Maize)" value={diseaseForm.cropCategory} onChange={(e) => setDiseaseForm((p) => ({ ...p, cropCategory: e.target.value }))} className={inputCls} />
            <select value={diseaseForm.category} onChange={(e) => setDiseaseForm((p) => ({ ...p, category: e.target.value as DiseaseCatalogRecord['category'] }))} className={inputCls}>
              <option value="fungal">Fungal</option>
              <option value="bacterial">Bacterial</option>
              <option value="viral">Viral</option>
              <option value="pest">Pest</option>
              <option value="environmental">Environmental</option>
            </select>
            <textarea required placeholder="Symptoms" value={diseaseForm.symptoms} onChange={(e) => setDiseaseForm((p) => ({ ...p, symptoms: e.target.value }))} className={`${inputCls} sm:col-span-2`} />
            <textarea placeholder="Management guidance" value={diseaseForm.management} onChange={(e) => setDiseaseForm((p) => ({ ...p, management: e.target.value }))} className={`${inputCls} sm:col-span-2`} />
            <button type="submit" className="justify-self-start inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#143628] text-white dark:bg-[#2E7D4F] cursor-pointer">
              <Plus className="w-4 h-4" /> Save Disease
            </button>
          </form>
          <SimpleTable
            rows={diseases.map((d) => ({
              id: d.id,
              primary: d.name,
              meta: `${d.cropCategory} · ${d.category}`,
              onDelete: () => removeDoc('diseases', d.id),
            }))}
          />
        </div>
      )}

      {tab === 'weeds' && (
        <div className="space-y-6">
          <form onSubmit={addWeed} className="p-6 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] grid sm:grid-cols-2 gap-3">
            <input required placeholder="Common name" value={weedForm.commonName} onChange={(e) => setWeedForm((p) => ({ ...p, commonName: e.target.value }))} className={inputCls} />
            <input placeholder="Scientific name" value={weedForm.scientificName} onChange={(e) => setWeedForm((p) => ({ ...p, scientificName: e.target.value }))} className={inputCls} />
            <input placeholder="Plant family" value={weedForm.family} onChange={(e) => setWeedForm((p) => ({ ...p, family: e.target.value }))} className={inputCls} />
            <select value={weedForm.category} onChange={(e) => setWeedForm((p) => ({ ...p, category: e.target.value as WeedCatalogRecord['category'] }))} className={inputCls}>
              <option value="grasses">Grasses</option>
              <option value="broadleaf">Broadleaf</option>
              <option value="sedges">Sedges</option>
              <option value="parasitic">Parasitic</option>
              <option value="invasive">Invasive</option>
            </select>
            <textarea required placeholder="Description" value={weedForm.description} onChange={(e) => setWeedForm((p) => ({ ...p, description: e.target.value }))} className={`${inputCls} sm:col-span-2`} />
            <label className="flex items-center gap-2 text-xs text-[#35483E] dark:text-[#C4D1C9]">
              <input type="checkbox" checked={weedForm.invasive} onChange={(e) => setWeedForm((p) => ({ ...p, invasive: e.target.checked }))} />
              Potentially invasive species
            </label>
            <button type="submit" className="sm:col-span-2 justify-self-start inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#143628] text-white dark:bg-[#2E7D4F] cursor-pointer">
              <Plus className="w-4 h-4" /> Save Weed
            </button>
          </form>
          <SimpleTable
            rows={weeds.map((w) => ({
              id: w.id,
              primary: w.commonName,
              meta: `${w.category} · ${w.scientificName}`,
              onDelete: () => removeDoc('weeds', w.id),
            }))}
          />
        </div>
      )}

      {tab === 'articles' && (
        <div className="space-y-6">
          <form onSubmit={addArticle} className="p-6 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] grid sm:grid-cols-2 gap-3">
            <input required placeholder="Article title" value={articleForm.title} onChange={(e) => setArticleForm((p) => ({ ...p, title: e.target.value }))} className={inputCls} />
            <input required placeholder="Category" value={articleForm.category} onChange={(e) => setArticleForm((p) => ({ ...p, category: e.target.value }))} className={inputCls} />
            <input required placeholder="Summary" value={articleForm.summary} onChange={(e) => setArticleForm((p) => ({ ...p, summary: e.target.value }))} className={`${inputCls} sm:col-span-2`} />
            <textarea required rows={3} placeholder="Explanation" value={articleForm.explanation} onChange={(e) => setArticleForm((p) => ({ ...p, explanation: e.target.value }))} className={`${inputCls} sm:col-span-2`} />
            <input placeholder="Prevention" value={articleForm.prevention} onChange={(e) => setArticleForm((p) => ({ ...p, prevention: e.target.value }))} className={inputCls} />
            <input placeholder="Reference URL (https://...)" value={articleForm.referenceUrl} onChange={(e) => setArticleForm((p) => ({ ...p, referenceUrl: e.target.value }))} className={inputCls} />
            <button type="submit" className="sm:col-span-2 justify-self-start inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#143628] text-white dark:bg-[#2E7D4F] cursor-pointer">
              <Plus className="w-4 h-4" /> Publish Article
            </button>
          </form>
          <SimpleTable
            rows={articles.map((a) => ({
              id: a.id,
              primary: a.title,
              meta: a.category,
              onDelete: () => removeDoc('articles', a.id),
            }))}
          />
        </div>
      )}

      {tab === 'sources' && (
        <div className="space-y-6">
          <form onSubmit={addSource} className="p-6 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input required placeholder="Institution name" value={sourceForm.name} onChange={(e) => setSourceForm((p) => ({ ...p, name: e.target.value }))} className={inputCls} />
            <input required placeholder="https://..." value={sourceForm.url} onChange={(e) => setSourceForm((p) => ({ ...p, url: e.target.value }))} className={inputCls} />
            <input placeholder="Region" value={sourceForm.region} onChange={(e) => setSourceForm((p) => ({ ...p, region: e.target.value }))} className={inputCls} />
            <input placeholder="Category" value={sourceForm.category} onChange={(e) => setSourceForm((p) => ({ ...p, category: e.target.value }))} className={inputCls} />
            <button type="submit" className="justify-self-start inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#143628] text-white dark:bg-[#2E7D4F] cursor-pointer">
              <Plus className="w-4 h-4" /> Add Source
            </button>
          </form>
          <SimpleTable
            rows={sources.map((s) => ({
              id: s.id,
              primary: s.name,
              meta: s.url,
              onDelete: () => removeDoc('sources', s.id),
            }))}
          />
        </div>
      )}

      {tab === 'translations' && (
        <div className="space-y-6">
          <form onSubmit={addTranslation} className="p-6 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input required placeholder="Key (e.g., heroPrimaryCta)" value={trForm.key} onChange={(e) => setTrForm((p) => ({ ...p, key: e.target.value }))} className={inputCls} />
            <input placeholder="English" value={trForm.en} onChange={(e) => setTrForm((p) => ({ ...p, en: e.target.value }))} className={inputCls} />
            <input placeholder="Amharic (አማርኛ)" value={trForm.am} onChange={(e) => setTrForm((p) => ({ ...p, am: e.target.value }))} className={inputCls} />
            <input placeholder="Afaan Oromoo" value={trForm.om} onChange={(e) => setTrForm((p) => ({ ...p, om: e.target.value }))} className={inputCls} />
            <input placeholder="Afar (Qafar)" value={trForm.aa} onChange={(e) => setTrForm((p) => ({ ...p, aa: e.target.value }))} className={inputCls} />
            <button type="submit" className="justify-self-start inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#143628] text-white dark:bg-[#2E7D4F] cursor-pointer">
              <Plus className="w-4 h-4" /> Save Override
            </button>
          </form>
          <SimpleTable
            rows={translations.map((tr) => ({
              id: tr.id,
              primary: tr.key,
              meta: tr.en || tr.am || tr.om || tr.aa || '',
              onDelete: () => removeDoc('translations', tr.id),
            }))}
          />
        </div>
      )}

      {tab === 'messages' && (
        <div className="space-y-3">
          {messages.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#54675D] rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16]">
              No contact inquiries received yet.
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="p-5 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-[#143628] dark:text-[#ECF2EE]">
                    {m.name} · <span className="font-normal text-[#54675D]">{m.email}</span>
                  </div>
                  <div className="text-xs text-[#5B6F64]">{m.region || 'No region'} · {m.language.toUpperCase()}</div>
                  <p className="text-sm text-[#35483E] dark:text-[#C4D1C9]">{m.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => removeDoc('contactMessages', m.id)}
                  className="text-[#8F2D22] cursor-pointer"
                  aria-label="Delete message"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function SimpleTable({
  rows,
}: {
  rows: Array<{ id: string; primary: string; meta: string; onDelete?: () => void }>;
}) {
  return (
    <div className="divide-y divide-[#DCE3DD] dark:divide-[#1E2E26] rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] max-h-96 overflow-y-auto">
      {rows.map((r) => (
        <div key={r.id} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
          <div className="min-w-0">
            <div className="font-medium text-[#143628] dark:text-[#ECF2EE] truncate">{r.primary}</div>
            <div className="text-xs text-[#5B6F64] dark:text-[#96ABA0] truncate">{r.meta}</div>
          </div>
          {r.onDelete && (
            <button
              type="button"
              onClick={r.onDelete}
              className="text-[#8F2D22] dark:text-[#F09A90] p-1.5 cursor-pointer"
              aria-label={`Delete ${r.primary}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
