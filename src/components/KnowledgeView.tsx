import { useMemo, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import type { KnowledgeArticle, TrustedSource } from '../types';
import type { TranslationKey } from '../data/translations';
import { SmartImage } from './SmartImage';

interface KnowledgeViewProps {
  articles: KnowledgeArticle[];
  sources: TrustedSource[];
  t: (key: TranslationKey) => string;
}

const GUIDE_CATEGORIES = [
  'All',
  'Crop diseases',
  'Plant pests',
  'Weed identification',
  'Soil health',
  'Fertilizer management',
  'Irrigation',
  'Crop rotation',
  'Sustainable agriculture',
  'Organic farming',
  'Climate-smart agriculture',
];

export function KnowledgeView({ articles, sources, t }: KnowledgeViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [activeArticle, setActiveArticle] = useState<KnowledgeArticle | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      if (category !== 'All' && a.category.toLowerCase() !== category.toLowerCase()) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.explanation.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [articles, query, category]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
            {t('knowledgeTitle')}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#4F6258] dark:text-[#A3B4AA]">
            {t('knowledgeSubtitle')}
          </p>
        </div>
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64786D]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchArticles')}
            className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-white dark:bg-[#111B16] text-[#14201A] dark:text-[#ECF2EE]"
          />
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {GUIDE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              category === cat
                ? 'bg-[#143628] text-white dark:bg-[#2E7D4F]'
                : 'bg-[#E9EFEA] dark:bg-[#15221B] text-[#35483E] dark:text-[#B4C4BA] hover:bg-[#DCE6DE] dark:hover:bg-[#1D2E25]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-10 text-center text-sm text-[#54675D] dark:text-[#9EB0A6]">
          No articles found for this filter. Try clearing the search bar or choosing “All”.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => setActiveArticle(art)}
              className="text-left rounded-xl overflow-hidden border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] hover:border-[#2E7D4F] transition-colors flex flex-col cursor-pointer"
            >
              <SmartImage
                src={art.imageUrl}
                alt={art.title}
                fallbackLabel={art.category}
                className="h-44 w-full object-cover"
              />
              <div className="p-5 space-y-2 flex-1 flex flex-col">
                <span className="text-xs text-[#2E7D4F] dark:text-[#7CD09E] font-medium">
                  {art.category}
                </span>
                <h2 className="text-lg font-semibold text-[#143628] dark:text-[#ECF2EE]">
                  {art.title}
                </h2>
                <p className="text-sm text-[#4F6258] dark:text-[#A3B4AA] line-clamp-3 flex-1">
                  {art.summary}
                </p>
                <span className="text-xs font-semibold text-[#143628] dark:text-[#9FD3B2] pt-2">
                  Read guide →
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Trusted Agricultural Institutions */}
      <section className="pt-6 border-t border-[#DCE3DD] dark:border-[#1E2E26] space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
          Trusted Agricultural Institutions &amp; Research Authorities
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sources.map((src) => (
            <a
              key={src.id}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] hover:border-[#2E7D4F] flex items-center justify-between gap-3 transition-colors"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#143628] dark:text-[#ECF2EE] truncate">
                  {src.name}
                </div>
                <div className="text-xs text-[#5B6F64] dark:text-[#96ABA0]">
                  {src.region || 'Global'} · {src.category || 'Research'}
                </div>
              </div>
              <ExternalLink className="w-4 h-4 shrink-0 text-[#5B6F64]" />
            </a>
          ))}
        </div>
      </section>

      {/* Article Reader Modal */}
      {activeArticle && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111B16] border border-[#DCE3DD] dark:border-[#24372D] rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-[#2E7D4F] dark:text-[#7CD09E]">
                  {activeArticle.category}
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE] mt-1">
                  {activeArticle.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                aria-label="Close article"
                className="w-9 h-9 rounded-lg border border-[#CFD8D1] dark:border-[#2A3F34] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeArticle.imageUrl && (
              <SmartImage
                src={activeArticle.imageUrl}
                alt={activeArticle.title}
                className="w-full h-56 object-cover rounded-xl"
              />
            )}

            <p className="text-sm text-[#31443A] dark:text-[#C5D4CB] leading-relaxed">
              {activeArticle.explanation}
            </p>

            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              {[
                { label: 'Causes', text: activeArticle.causes },
                { label: 'Symptoms', text: activeArticle.symptoms },
                { label: 'Prevention', text: activeArticle.prevention },
                { label: 'Recommended Practices', text: activeArticle.practices },
              ].map((block) =>
                block.text ? (
                  <div key={block.label} className="p-4 rounded-xl bg-[#F4F8F4] dark:bg-[#15221B] space-y-1">
                    <h3 className="font-semibold text-[#143628] dark:text-[#ECF2EE]">{block.label}</h3>
                    <p className="text-[#3E5248] dark:text-[#B4C4BA] leading-relaxed">{block.text}</p>
                  </div>
                ) : null
              )}
            </div>

            {activeArticle.referenceUrl && (
              <a
                href={activeArticle.referenceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2E7D4F] dark:text-[#7CD09E] hover:underline"
              >
                View external institutional reference
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
