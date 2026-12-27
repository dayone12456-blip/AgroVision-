import { useState, type FormEvent } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Globe,
  Leaf,
  MessageSquare,
  Microscope,
  Moon,
  ShieldCheck,
  Sprout,
  Sun,
  Wheat,
} from 'lucide-react';
import type {
  AppView,
  CropRecord,
  DiseaseCatalogRecord,
  KnowledgeArticle,
  Language,
  WeedCatalogRecord,
} from '../types';
import { LANGUAGE_OPTIONS, type TranslationKey } from '../data/translations';
import {
  AGRICULTURAL_TIPS,
  IMAGES,
  SAMPLE_FAQS,
  SAMPLE_TESTIMONIALS,
} from '../data/catalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { SmartImage } from './SmartImage';

interface HomeViewProps {
  crops: CropRecord[];
  diseases: DiseaseCatalogRecord[];
  weeds: WeedCatalogRecord[];
  articles: KnowledgeArticle[];
  language: Language;
  onLanguageChange: (lang: Language) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  onNavigate: (view: AppView) => void;
  onSelectCropAndDetect: (crop: CropRecord) => void;
  onOpenAgroBot: () => void;
  t: (key: TranslationKey) => string;
}

export function HomeView({
  crops,
  diseases,
  weeds,
  articles,
  language,
  onLanguageChange,
  darkMode,
  onToggleDark,
  onNavigate,
  onSelectCropAndDetect,
  onOpenAgroBot,
  t,
}: HomeViewProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [contactForm, setContactForm] = useState({ name: '', email: '', region: '', message: '' });
  const [contactSending, setContactSending] = useState(false);
  const [contactStatus, setContactStatus] = useState<'idle' | 'sent' | 'error'>('idle');
  const [contactError, setContactError] = useState('');

  const submitContact = async (e: FormEvent) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.email.trim() || contactForm.message.trim().length < 5) {
      setContactStatus('error');
      setContactError('Please enter your name, a valid email, and a short message.');
      return;
    }
    setContactSending(true);
    setContactStatus('idle');
    setContactError('');
    try {
      await addDoc(collection(db, 'contactMessages'), {
        name: contactForm.name.trim().slice(0, 120),
        email: contactForm.email.trim().slice(0, 200),
        region: contactForm.region.trim().slice(0, 120),
        message: contactForm.message.trim().slice(0, 2000),
        language,
        createdAt: serverTimestamp(),
      });
      setContactForm({ name: '', email: '', region: '', message: '' });
      setContactStatus('sent');
    } catch (err) {
      setContactStatus('error');
      setContactError('Could not submit your message right now. Please try again.');
      handleFirestoreError(err, OperationType.CREATE, 'contactMessages');
    } finally {
      setContactSending(false);
    }
  };

  const cropShowcase = [
    {
      title: 'Maize & Sorghum',
      subtitle: 'Zea mays · Sorghum bicolor',
      image: IMAGES.maizeWheat,
      count: `${crops.filter((c) => ['maize', 'sorghum'].includes(c.id)).length || 2} staples`,
      cropId: 'maize',
    },
    {
      title: 'Teff, Wheat & Barley',
      subtitle: 'Highland Ethiopian cereals',
      image: IMAGES.wheatBarleyTeff,
      count: `${crops.filter((c) => c.category === 'cereal').length} cereals`,
      cropId: 'teff',
    },
    {
      title: 'Legumes & Pulses',
      subtitle: 'Beans, chickpeas, lentils & peas',
      image: IMAGES.legumesBeans,
      count: `${crops.filter((c) => c.category === 'legume').length} legumes`,
      cropId: 'common-beans',
    },
    {
      title: 'Tropical Fruits',
      subtitle: 'Mango, banana, avocado & citrus',
      image: IMAGES.fruitsHarvest,
      count: `${crops.filter((c) => c.category === 'fruit').length} fruits`,
      cropId: 'mango',
    },
    {
      title: 'Vegetables, Roots & Peppers',
      subtitle: 'Tomato, potato, onion, chili & kale',
      image: IMAGES.pepperChiliCabbage,
      count: `${crops.filter((c) => c.category === 'vegetable').length} vegetables`,
      cropId: 'pepper',
    },
    {
      title: 'Coffee, Enset & Cash Crops',
      subtitle: 'Arabica coffee, tea, sesame & spices',
      image: IMAGES.coffeeEnset,
      count: `${crops.filter((c) => c.category === 'cash' || c.category === 'other').length} crops`,
      cropId: 'coffee',
    },
  ];

  const openCategoryCrop = (cropId: string) => {
    const match = crops.find((c) => c.id === cropId);
    if (match) {
      onSelectCropAndDetect(match);
    } else {
      onNavigate('detect');
    }
  };

  return (
    <div className="space-y-20 pb-20">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-[#DCE3DD] dark:border-[#1B2A22]">
        {/* Atmospheric natural glow for depth in dark and light mode */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -left-24 h-[420px] w-[420px] rounded-full bg-[#2E7D4F]/15 dark:bg-[#2E7D4F]/22 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-16 right-0 h-[360px] w-[360px] rounded-full bg-[#D4A017]/10 dark:bg-[#D4A017]/12 blur-3xl"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-12 lg:pt-8 lg:pb-14">
          {/* Home Quick Control Bar: Language Options right next to Light / Night Mode */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE3DD] dark:border-[#22352B] bg-white/85 dark:bg-[#101A15]/90 backdrop-blur-md px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4F6258] dark:text-[#9CB0A4] pr-1 whitespace-nowrap">
                <Globe className="w-3.5 h-3.5 text-[#2E7D4F] dark:text-[#7CD09E]" />
                <span>Language</span>
              </span>
              <div
                role="group"
                aria-label="Choose display language"
                className="flex flex-wrap items-center gap-1.5"
              >
                {LANGUAGE_OPTIONS.map((opt) => {
                  const selected = language === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => onLanguageChange(opt.code)}
                      aria-pressed={selected}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                        selected
                          ? 'bg-[#143628] text-white border-[#143628] dark:bg-[#2E7D4F] dark:border-[#3A9660]'
                          : 'bg-[#F4F7F4] dark:bg-[#15231C] text-[#283B31] dark:text-[#C9D6CE] border-[#D7E0D9] dark:border-[#24382D] hover:border-[#2E7D4F]'
                      }`}
                    >
                      {opt.native}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-[#CFD8D1] dark:border-[#284034] bg-[#F4F7F4] dark:bg-[#15231C] text-xs font-semibold text-[#143628] dark:text-[#ECF2EE] hover:border-[#2E7D4F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {darkMode ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#E5B942]" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#143628]" />
                  <span>Night Mode</span>
                </>
              )}
            </button>
          </div>

          {/* Quick Section Buttons directly below language options */}
          <nav
            aria-label="Primary agricultural tools"
            className="mb-8 flex flex-wrap items-center gap-2.5"
          >
            <button
              type="button"
              onClick={() => onNavigate('detect')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#143628] text-white hover:bg-[#1B4A36] dark:bg-[#22C57B] dark:text-[#052315] dark:hover:bg-[#34D88D] text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Microscope className="w-4 h-4 shrink-0" />
              <span>{t('navDetect')}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            {[
              { view: 'weeds' as AppView, label: t('navWeeds'), icon: Leaf },
              { view: 'doctor' as AppView, label: t('navDoctor'), icon: Sprout },
              { view: 'guide' as AppView, label: t('navGuide'), icon: BookOpen },
              { view: 'weather' as AppView, label: t('navWeather'), icon: CloudSun },
            ].map((item) => (
              <button
                key={item.view}
                type="button"
                onClick={() => onNavigate(item.view)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#CFD8D1] dark:border-[#24382D] bg-white/90 dark:bg-[#111C16] text-[#143628] dark:text-[#E5EEE8] hover:border-[#2E7D4F] dark:hover:border-[#34D88D]/70 hover:bg-[#EFF4F0] dark:hover:bg-[#17261E] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <item.icon className="w-4 h-4 text-[#2E7D4F] dark:text-[#7CD09E] shrink-0" />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-sm font-semibold tracking-wide text-[#2E7D4F] dark:text-[#7CD09E]">
                {t('heroKicker')}
              </p>
              <h1
                className="font-display font-semibold tracking-tight text-[#143628] dark:text-[#F0F6F2] leading-[1.06]"
                style={{ fontSize: 'clamp(2.35rem, 4.4vw, 3.85rem)' }}
              >
                {t('heroHeadline')}
              </h1>
              <p className="text-base sm:text-lg text-[#43564C] dark:text-[#B2C2B8] max-w-xl leading-relaxed">
                {t('heroSubtitle')}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('detect')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#143628] text-white font-semibold text-sm hover:bg-[#1B4A36] dark:bg-[#2E7D4F] dark:hover:bg-[#3A9660] shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('heroPrimaryCta')}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('guide')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg border border-[#C5D1C8] dark:border-[#2B4336] bg-white/70 dark:bg-[#111C16] text-[#143628] dark:text-[#ECF2EE] font-semibold text-sm hover:bg-[#EBF1EC] dark:hover:bg-[#182820] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('heroSecondaryCta')}
                </button>
              </div>
              <p className="pt-1 text-xs text-[#54675D] dark:text-[#98ABA0]">
                {t('lowBandwidthHint')} · Instant Google reference links for plant diseases &amp; weeds
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[320px] lg:min-h-[450px] rounded-2xl overflow-hidden border border-[#D4DDD6] dark:border-[#253A2F] shadow-xl shadow-black/10 dark:shadow-black/40">
                <SmartImage
                  src={IMAGES.heroFarmer}
                  alt="Ethiopian farmer inspecting a green maize leaf using a smartphone in sunlit terraced highlands"
                  fallbackLabel="AgroVision AI Field Inspection"
                  className="w-full h-full object-cover object-center"
                />
                <div className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex items-end p-6">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#E5B942]">
                      Highland &amp; Lowland Ready
                    </p>
                    <p className="text-sm sm:text-base text-white font-medium max-w-md leading-snug">
                      Photograph any leaf, fruit, stem, or weed for rapid AI diagnosis and Google reference photos.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width quick service strip below hero */}
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 border border-[#DCE3DD] dark:border-[#22352B] rounded-xl bg-white/95 dark:bg-[#111B16]/95 divide-y md:divide-y-0 md:divide-x divide-[#DCE3DD] dark:divide-[#22352B] overflow-hidden">
            {[
              {
                icon: Microscope,
                title: t('serviceDisease'),
                desc: 'Select a crop, upload a leaf photo, and investigate causes with Google reference photos.',
                view: 'detect' as AppView,
              },
              {
                icon: Leaf,
                title: t('serviceWeed'),
                desc: 'Identify grasses, broadleaf, sedges, parasitic, and invasive weeds across field plots.',
                view: 'weeds' as AppView,
              },
              {
                icon: Sprout,
                title: t('serviceHealth'),
                desc: 'Investigate nutrient deficiencies, water stress, soil issues, and insect pests.',
                view: 'doctor' as AppView,
              },
            ].map((svc) => (
              <button
                key={svc.view}
                type="button"
                onClick={() => onNavigate(svc.view)}
                className="group p-6 text-left hover:bg-[#F3F7F4] dark:hover:bg-[#16251D] transition-colors flex flex-col gap-2 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <svc.icon className="w-5 h-5 text-[#2E7D4F] dark:text-[#7CD09E]" strokeWidth={1.8} />
                  <ArrowRight className="w-4 h-4 text-[#8DA095] group-hover:text-[#2E7D4F] dark:group-hover:text-[#7CD09E] group-hover:translate-x-0.5 transition-all" />
                </div>
                <div className="text-base font-semibold text-[#143628] dark:text-[#ECF2EE]">
                  {svc.title}
                </div>
                <p className="text-sm text-[#4F6258] dark:text-[#A3B4AA] leading-relaxed">{svc.desc}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* HOW AGROVISION AI WORKS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
            {t('howItWorksTitle')}
          </h2>
          <p className="mt-2 text-base text-[#4D6056] dark:text-[#A5B6AC]">{t('howItWorksSub')}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { title: t('step1Title'), desc: t('step1Desc') },
            { title: t('step2Title'), desc: t('step2Desc') },
            { title: t('step3Title'), desc: t('step3Desc') },
            { title: t('step4Title'), desc: t('step4Desc') },
          ].map((step) => (
            <div
              key={step.title}
              className="p-6 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] space-y-2"
            >
              <h3 className="text-base font-semibold font-sans text-[#143628] dark:text-[#ECF2EE]">
                {step.title}
              </h3>
              <p className="text-sm text-[#4F6258] dark:text-[#A3B4AA] leading-relaxed">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* POPULAR CROP DISEASES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
              {t('popularDiseasesTitle')}
            </h2>
            <p className="mt-1 text-sm text-[#54675D] dark:text-[#9EB0A6]">
              Common regional crop diseases · {t('sampleLabel')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('detect')}
            className="text-sm font-semibold text-[#2E7D4F] dark:text-[#7CD09E] hover:underline cursor-pointer"
          >
            {t('heroPrimaryCta')} →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {diseases.slice(0, 6).map((disease) => (
            <article
              key={disease.id}
              className="group rounded-xl overflow-hidden border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] hover:border-[#2E7D4F] dark:hover:border-[#499C6B] transition-colors flex flex-col"
            >
              <div className="overflow-hidden">
                <SmartImage
                  src={disease.imageUrl || IMAGES.leafBlight}
                  alt={disease.name}
                  fallbackLabel={disease.name}
                  className="h-44 w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="p-5 space-y-2 flex-1 flex flex-col">
                <div className="text-xs text-[#5B6F64] dark:text-[#96ABA0]">
                  <span>{disease.cropCategory}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className="capitalize">{disease.category}</span>
                </div>
                <h3 className="text-lg font-semibold text-[#143628] dark:text-[#ECF2EE]">
                  {disease.name}
                </h3>
                <p className="text-xs font-mono italic text-[#63786C] dark:text-[#93A89C]">
                  {disease.scientificName}
                </p>
                <p className="text-sm text-[#4A5D52] dark:text-[#A9B8AF] leading-relaxed flex-1">
                  {disease.symptoms}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* COMMON AGRICULTURAL WEEDS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
              {t('commonWeedsTitle')}
            </h2>
            <p className="mt-1 text-sm text-[#54675D] dark:text-[#9EB0A6]">
              Grasses, broadleaf, sedges, parasitic, and invasive species · {t('sampleLabel')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('weeds')}
            className="text-sm font-semibold text-[#2E7D4F] dark:text-[#7CD09E] hover:underline cursor-pointer"
          >
            {t('serviceWeed')} →
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 rounded-xl overflow-hidden border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] flex flex-col">
            <SmartImage
              src={IMAGES.weedStriga}
              alt="Striga witchweed and agricultural grass weeds growing between young cereal shoots"
              fallbackLabel="Striga Witchweed"
              className="h-60 w-full object-cover"
            />
            <div className="p-6 space-y-2 flex-1">
              <div className="text-xs text-[#7A5C3E] dark:text-[#DFB67E]">
                Parasitic weed · Invasive risk
              </div>
              <h3 className="text-xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
                {weeds[0]?.commonName || 'Striga (Purple Witchweed)'}
              </h3>
              <p className="text-xs font-mono italic text-[#5B6F64] dark:text-[#96ABA0]">
                {weeds[0]?.scientificName || 'Striga hermonthica'}
              </p>
              <p className="text-sm text-[#4A5D52] dark:text-[#A9B8AF] leading-relaxed">
                {weeds[0]?.description}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 divide-y divide-[#DCE3DD] dark:divide-[#213229] border border-[#DCE3DD] dark:border-[#213229] rounded-xl bg-white dark:bg-[#111B16]">
            {weeds.slice(1, 5).map((weed) => (
              <div key={weed.id} className="p-5 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-base font-semibold text-[#143628] dark:text-[#ECF2EE]">
                    {weed.commonName}
                  </h3>
                  <span className="text-xs text-[#5B6F64] dark:text-[#96ABA0] capitalize">
                    {weed.category} · {weed.invasive ? 'Potentially invasive' : weed.family}
                  </span>
                </div>
                <p className="text-xs font-mono italic text-[#63786C] dark:text-[#93A89C]">
                  {weed.scientificName}
                </p>
                <p className="text-sm text-[#4A5D52] dark:text-[#A9B8AF]">{weed.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CROP CATEGORY PHOTO SHOWCASE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
              Explore Crops by Category
            </h2>
            <p className="mt-1 text-sm text-[#4F6258] dark:text-[#9EB0A6]">
              Authentic field photography for cereals, legumes, tropical fruits, roots, vegetables, and cash crops.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('detect')}
            className="text-sm font-semibold text-[#2E7D4F] dark:text-[#7CD09E] hover:underline cursor-pointer"
          >
            Open crop selector →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {cropShowcase.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => openCategoryCrop(item.cropId)}
              className="group relative h-56 rounded-2xl overflow-hidden border border-[#DCE3DD] dark:border-[#23372C] text-left cursor-pointer"
            >
              <SmartImage
                src={item.image}
                alt={`${item.title} - ${item.subtitle}`}
                fallbackLabel={item.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent flex flex-col justify-end p-5">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#E5B942]">
                  {item.count}
                </span>
                <span className="text-xl font-display font-semibold text-white mt-0.5">
                  {item.title}
                </span>
                <span className="text-xs text-white/80 mt-0.5">{item.subtitle}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* SUPPORTED CROPS PREVIEW */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
              {t('supportedCropsTitle')}
            </h2>
            <p className="mt-1 text-sm text-[#4F6258] dark:text-[#9EB0A6]">
              {t('supportedCropsSub')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('detect')}
            className="text-sm font-semibold text-[#2E7D4F] dark:text-[#7CD09E] hover:underline cursor-pointer"
          >
            Browse all {crops.length} crops →
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
          {[
            'maize',
            'teff',
            'wheat',
            'common-beans',
            'chickpeas',
            'mango',
            'banana',
            'avocado',
            'tomato',
            'potato',
            'pepper',
            'coffee',
          ]
            .map((id) => crops.find((c) => c.id === id))
            .filter((c): c is CropRecord => Boolean(c))
            .map((crop) => (
              <button
                key={crop.id}
                type="button"
                onClick={() => onSelectCropAndDetect(crop)}
                className="group rounded-xl overflow-hidden border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] hover:border-[#2E7D4F] dark:hover:border-[#499C6B] text-left transition-colors cursor-pointer"
              >
                <div className="h-24 w-full overflow-hidden bg-[#15221B]">
                  <SmartImage
                    src={crop.imageUrl || IMAGES.vegetablesHarvest}
                    alt={crop.name}
                    fallbackLabel={crop.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-3">
                  <div className="text-sm font-semibold text-[#143628] dark:text-[#ECF2EE] truncate">
                    {crop.localizedNames?.[language] && language !== 'en'
                      ? crop.localizedNames[language]
                      : crop.name}
                  </div>
                  <div className="text-[11px] font-mono italic text-[#63786C] dark:text-[#93A89C] truncate mt-0.5">
                    {crop.scientificName}
                  </div>
                </div>
              </button>
            ))}
        </div>
      </section>

      {/* TIPS & LATEST AGRICULTURAL INFORMATION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-5">
          <h2 className="font-display text-2xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
            {t('tipsTitle')}
          </h2>
          <ul className="divide-y divide-[#DCE3DD] dark:divide-[#213229] border border-[#DCE3DD] dark:border-[#213229] rounded-xl bg-white dark:bg-[#111B16]">
            {AGRICULTURAL_TIPS.map((tip, idx) => (
              <li key={idx} className="p-4 flex gap-3 text-sm text-[#35483E] dark:text-[#C0CFC6]">
                <span className="font-mono text-xs text-[#2E7D4F] dark:text-[#7CD09E] tabular-nums pt-0.5">
                  0{idx + 1}
                </span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7 space-y-5">
          <div className="flex items-end justify-between gap-4">
            <h2 className="font-display text-2xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
              {t('latestInfoTitle')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('guide')}
              className="text-sm font-semibold text-[#2E7D4F] dark:text-[#7CD09E] hover:underline cursor-pointer"
            >
              Open Guide →
            </button>
          </div>
          <div className="grid sm:grid-cols-2 gap-5">
            {articles.slice(0, 4).map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => onNavigate('guide')}
                className="text-left p-5 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] hover:border-[#2E7D4F] transition-colors space-y-2 cursor-pointer"
              >
                <div className="text-xs text-[#5B6F64] dark:text-[#96ABA0]">{art.category}</div>
                <h3 className="text-base font-semibold text-[#143628] dark:text-[#ECF2EE]">
                  {art.title}
                </h3>
                <p className="text-sm text-[#4D6056] dark:text-[#A5B6AC] line-clamp-2">
                  {art.summary}
                </p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* WHY CHOOSE + STATS */}
      <section className="bg-[#143628] text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="grid lg:grid-cols-2 gap-8 items-end">
            <div className="space-y-3">
              <h2 className="font-display text-3xl font-semibold">{t('whyChooseTitle')}</h2>
              <p className="text-sm sm:text-base text-[#C7D9CE] max-w-xl leading-relaxed">
                Designed specifically for smallholder realities: honest uncertainty reporting,
                root-cause follow-up questioning, multilingual access, and safe extension guidance.
              </p>
            </div>
            <div className="text-left lg:text-right">
              <button
                type="button"
                onClick={onOpenAgroBot}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#D4A017] text-[#14201A] font-semibold text-sm hover:bg-[#E5B942] transition-colors cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                {t('askAgroBot')}
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-6 border-t border-white/15 pt-10">
            {[
              {
                icon: ShieldCheck,
                title: 'Honest Diagnostic Discipline',
                desc: 'Distinguishes likely, possible, and uncertain readings rather than guessing confirmed disease.',
              },
              {
                icon: Wheat,
                title: 'Built for Regional Crops',
                desc: 'Includes teff, enset, coffee, sorghum, faba beans, finger millet, and 50+ everyday crops.',
              },
              {
                icon: Sprout,
                title: 'Safe, Local-First Guidance',
                desc: 'Prioritizes sanitation, rotation, and IPM, directing chemical decisions to local DAs and labels.',
              },
            ].map((item) => (
              <div key={item.title} className="space-y-2">
                <item.icon className="w-5 h-5 text-[#E5B942]" strokeWidth={1.7} />
                <h3 className="text-base font-semibold font-sans">{item.title}</h3>
                <p className="text-sm text-[#C7D9CE] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="border-t border-white/15 pt-8">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                { value: `${crops.length}+`, label: 'Crop Profiles' },
                { value: '4', label: 'Regional Languages' },
                { value: `${diseases.length}`, label: 'Reference Disease Guides' },
                { value: `${weeds.length}`, label: 'Reference Weed Profiles' },
              ].map((stat) => (
                <div key={stat.label}>
                  <div className="font-display text-3xl font-semibold tabular-nums text-[#E5B942]">
                    {stat.value}
                  </div>
                  <div className="text-xs text-[#C7D9CE] mt-1">{stat.label}</div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-[#A7C0B1]">{t('statsNote')}</p>
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div>
          <h2 className="font-display text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
            {t('testimonialsTitle')}
          </h2>
          <p className="mt-1 text-xs text-[#5B6F64] dark:text-[#96ABA0]">{t('testimonialsNote')}</p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {SAMPLE_TESTIMONIALS.map((item) => (
            <blockquote
              key={item.name}
              className="p-6 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] flex flex-col justify-between gap-5"
            >
              <p className="text-sm text-[#35483E] dark:text-[#C4D1C9] leading-relaxed">
                “{item.quote}”
              </p>
              <footer className="text-xs text-[#5B6F64] dark:text-[#96ABA0]">
                <div className="font-semibold text-[#143628] dark:text-[#ECF2EE]">{item.name}</div>
                <div>
                  {item.role} · {item.location}
                </div>
              </footer>
            </blockquote>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
        <h2 className="font-display text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE] text-center">
          {t('faqTitle')}
        </h2>
        <div className="divide-y divide-[#DCE3DD] dark:divide-[#213229] border border-[#DCE3DD] dark:border-[#213229] rounded-xl bg-white dark:bg-[#111B16]">
          {SAMPLE_FAQS.map((faq, idx) => {
            const open = openFaq === idx;
            return (
              <div key={faq.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? null : idx)}
                  className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <span className="text-sm sm:text-base font-semibold text-[#143628] dark:text-[#ECF2EE]">
                    {faq.q}
                  </span>
                  {open ? (
                    <ChevronUp className="w-4 h-4 shrink-0 text-[#2E7D4F]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0 text-[#64786D]" />
                  )}
                </button>
                {open && (
                  <p className="px-6 pb-5 text-sm text-[#4F6258] dark:text-[#A8B8AE] leading-relaxed">
                    {faq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* CONTACT */}
      <section id="contact" className="max-w-4xl mx-auto px-4 sm:px-6">
        <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-6 sm:p-10 space-y-6">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
              {t('contactTitle')}
            </h2>
            <p className="mt-1 text-sm text-[#4F6258] dark:text-[#A3B4AA]">{t('contactSubtitle')}</p>
          </div>

          <form onSubmit={submitContact} className="grid sm:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={contactForm.name}
              onChange={(e) => setContactForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Full name"
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-[#F8FAF8] dark:bg-[#0D1611] text-[#14201A] dark:text-[#ECF2EE]"
            />
            <input
              type="email"
              required
              value={contactForm.email}
              onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="Email address"
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-[#F8FAF8] dark:bg-[#0D1611] text-[#14201A] dark:text-[#ECF2EE]"
            />
            <input
              type="text"
              value={contactForm.region}
              onChange={(e) => setContactForm((p) => ({ ...p, region: e.target.value }))}
              placeholder="Region / Woreda (optional)"
              className="sm:col-span-2 px-3.5 py-2.5 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-[#F8FAF8] dark:bg-[#0D1611] text-[#14201A] dark:text-[#ECF2EE]"
            />
            <textarea
              required
              rows={4}
              value={contactForm.message}
              onChange={(e) => setContactForm((p) => ({ ...p, message: e.target.value }))}
              placeholder="How can our agricultural team help?"
              className="sm:col-span-2 px-3.5 py-2.5 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-[#F8FAF8] dark:bg-[#0D1611] text-[#14201A] dark:text-[#ECF2EE]"
            />
            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={contactSending}
                className="px-6 py-2.5 rounded-lg bg-[#143628] text-white text-sm font-semibold hover:bg-[#1B4A36] dark:bg-[#2E7D4F] dark:hover:bg-[#3A9660] transition-colors cursor-pointer disabled:opacity-60"
              >
                {contactSending ? 'Sending...' : t('sendMessage')}
              </button>
              {contactStatus === 'sent' && (
                <span className="text-sm font-medium text-[#2E7D4F] dark:text-[#7CD09E]">
                  {t('messageSent')}
                </span>
              )}
              {contactStatus === 'error' && (
                <span className="text-sm font-medium text-[#8F2D22] dark:text-[#F09A90]">
                  {contactError}
                </span>
              )}
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
