import { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import type { CropCategory, CropRecord, Language } from '../types';
import type { TranslationKey } from '../data/translations';
import { SmartImage } from './SmartImage';

interface CropSelectorProps {
  crops: CropRecord[];
  selectedCrop: CropRecord | null;
  onSelect: (crop: CropRecord) => void;
  language: Language;
  t: (key: TranslationKey) => string;
}

export function CropSelector({ crops, selectedCrop, onSelect, language, t }: CropSelectorProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | CropCategory>('all');

  const categories: Array<{ id: 'all' | CropCategory; label: string }> = [
    { id: 'all', label: t('allCategories') },
    { id: 'cereal', label: t('catCereal') },
    { id: 'legume', label: t('catLegume') },
    { id: 'vegetable', label: t('catVegetable') },
    { id: 'fruit', label: t('catFruit') },
    { id: 'cash', label: t('catCash') },
    { id: 'other', label: t('catOther') },
  ];

  const getCropDisplayName = (crop: CropRecord): string => {
    const local = crop.localizedNames?.[language];
    if (local && language !== 'en') return `${local} (${crop.name})`;
    return crop.name;
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return crops.filter((c) => {
      if (category !== 'all' && c.category !== category) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.scientificName.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.localizedNames?.am || '').toLowerCase().includes(q) ||
        (c.localizedNames?.om || '').toLowerCase().includes(q) ||
        (c.localizedNames?.aa || '').toLowerCase().includes(q)
      );
    });
  }, [crops, query, category]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-[#143628] dark:text-[#ECF2EE]">
            {t('selectCropFirst')}
          </h3>
          <p className="text-sm text-[#4F6258] dark:text-[#9EB0A6]">
            {t('selectCropRequired')}
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64786D]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchCropsPlaceholder')}
            className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-white dark:bg-[#111B16] text-[#14201A] dark:text-[#ECF2EE] focus:border-[#2E7D4F] focus:outline-none"
          />
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              category === cat.id
                ? 'bg-[#143628] text-white dark:bg-[#2E7D4F]'
                : 'bg-[#E9EFEA] dark:bg-[#15221B] text-[#33483D] dark:text-[#B4C4BA] hover:bg-[#DCE6DE] dark:hover:bg-[#1C2D24]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Crop Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#DCE3DD] dark:border-[#24372D] bg-white dark:bg-[#111B16] p-8 text-center text-sm text-[#54675D] dark:text-[#9EB0A6]">
          No crops match “{query}”. Try another keyword or select “{t('allCategories')}”.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 max-h-[460px] overflow-y-auto pr-1">
          {filtered.map((crop) => {
            const isSelected = selectedCrop?.id === crop.id;
            return (
              <button
                key={crop.id}
                type="button"
                onClick={() => onSelect(crop)}
                className={`group text-left rounded-xl overflow-hidden border transition-all cursor-pointer flex flex-col ${
                  isSelected
                    ? 'border-[#2E7D4F] bg-[#EDF5EF] dark:bg-[#16291F] ring-1 ring-[#2E7D4F]'
                    : 'border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] hover:border-[#2E7D4F]/70'
                }`}
              >
                <div className="relative h-28 w-full overflow-hidden">
                  <SmartImage
                    src={crop.imageUrl}
                    alt={crop.name}
                    fallbackLabel={crop.name}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  />
                  {isSelected && (
                    <div className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[#143628] text-white flex items-center justify-center shadow">
                      <Check className="w-4 h-4" />
                    </div>
                  )}
                </div>
                <div className="p-3.5 flex-1 flex flex-col gap-1">
                  <div className="text-sm font-semibold text-[#143628] dark:text-[#ECF2EE]">
                    {getCropDisplayName(crop)}
                  </div>
                  <div className="text-xs font-mono italic text-[#5B6F64] dark:text-[#96ABA0]">
                    {crop.scientificName}
                  </div>
                  <p className="text-xs text-[#4C5F55] dark:text-[#A9B8AF] line-clamp-2 mt-0.5 leading-relaxed">
                    {crop.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
