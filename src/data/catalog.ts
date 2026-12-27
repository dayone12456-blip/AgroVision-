import type {
  CropCategory,
  CropRecord,
  DiseaseCatalogRecord,
  KnowledgeArticle,
  TrustedSource,
  WeedCatalogRecord,
} from '../types';

export const IMAGES = {
  heroFarmer: '/src/assets/images/hero_farmer_smartphone_1798361939807.jpg',
  maizeWheat: '/src/assets/images/crop_maize_wheat_1798361940831.jpg',
  wheatBarleyTeff: '/src/assets/images/crop_wheat_barley_teff_1798364875288.jpg',
  legumesBeans: '/src/assets/images/crop_legumes_beans_1798364874871.jpg',
  fruitsTropical: '/src/assets/images/crop_fruits_tropical_1798364875212.jpg',
  fruitsHarvest: '/src/assets/images/crop_banana_mango_harvest_1798364876452.jpg',
  potatoOnionGarlic: '/src/assets/images/crop_potato_onion_garlic_1798364874904.jpg',
  pepperChiliCabbage: '/src/assets/images/crop_pepper_chili_cabbage_1798364875180.jpg',
  coffeeEnset: '/src/assets/images/crop_coffee_enset_1798361940810.jpg',
  leafBlight: '/src/assets/images/disease_leaf_blight_1798361941424.jpg',
  weedStriga: '/src/assets/images/weed_field_striga_1798361941619.jpg',
  vegetablesHarvest: '/src/assets/images/crop_vegetables_harvest_1798361942426.jpg',
};

const cropImg = (cat: CropCategory): string => {
  if (cat === 'cereal') return IMAGES.wheatBarleyTeff;
  if (cat === 'legume') return IMAGES.legumesBeans;
  if (cat === 'fruit') return IMAGES.fruitsTropical;
  if (cat === 'vegetable') return IMAGES.vegetablesHarvest;
  if (cat === 'cash' || cat === 'other') return IMAGES.coffeeEnset;
  return IMAGES.vegetablesHarvest;
};

const makeCrop = (
  id: string,
  name: string,
  scientificName: string,
  category: CropCategory,
  description: string,
  am?: string,
  om?: string,
  aa?: string,
  imageUrl?: string
): CropRecord => ({
  id,
  name,
  scientificName,
  category,
  description,
  localizedNames: { en: name, am, om, aa },
  imageUrl: imageUrl || cropImg(category),
});

export const DEFAULT_CROPS: CropRecord[] = [
  // Cereals
  makeCrop('maize', 'Maize', 'Zea mays', 'cereal', 'Major staple grain across highland and lowland farms.', 'በቆሎ', 'Boqqolloo', 'Bokol', IMAGES.maizeWheat),
  makeCrop('wheat', 'Wheat', 'Triticum aestivum', 'cereal', 'Highland cereal vulnerable to rust diseases during humid seasons.', 'ስንዴ', 'Qamadii', 'Qamadi', IMAGES.wheatBarleyTeff),
  makeCrop('teff', 'Teff', 'Eragrostis tef', 'cereal', 'Indigenous Ethiopian grain valued for resilience and nutrition.', 'ጤፍ', 'Xaafii', 'Teff', IMAGES.wheatBarleyTeff),
  makeCrop('barley', 'Barley', 'Hordeum vulgare', 'cereal', 'Hardy cool-season highland cereal for food and malt.', 'ገብስ', 'Garbuu', 'Garbu', IMAGES.wheatBarleyTeff),
  makeCrop('sorghum', 'Sorghum', 'Sorghum bicolor', 'cereal', 'Drought-tolerant cereal often affected by Striga witchweed.', 'ማሽላ', 'Mishingaa', 'Mishinga', IMAGES.maizeWheat),
  makeCrop('rice', 'Rice', 'Oryza sativa', 'cereal', 'Irrigated and rainfed lowland grain crop.', 'ሩዝ', 'Ruuzii', 'Ruuz', IMAGES.wheatBarleyTeff),
  makeCrop('oats', 'Oats', 'Avena sativa', 'cereal', 'Cool highland cereal and fodder crop.', 'አጃ', 'Ajaa', 'Aja', IMAGES.wheatBarleyTeff),
  makeCrop('millet', 'Millet', 'Pennisetum glaucum', 'cereal', 'Warm-climate cereal suited to dry soils.', 'ዳጉሳ / ማሽላ', 'Bisingaa', 'Millet', IMAGES.wheatBarleyTeff),
  makeCrop('finger-millet', 'Finger Millet', 'Eleusine coracana', 'cereal', 'Nutritious drought-resilient small-seeded cereal.', 'ዳጉሳ', 'Daagussaa', 'Dagusa', IMAGES.wheatBarleyTeff),

  // Legumes
  makeCrop('common-beans', 'Common Beans', 'Phaseolus vulgaris', 'legume', 'Fast-maturing protein legume for intercropping with maize.', 'ቦሎቄ', 'Boloqqee', 'Boloqe', IMAGES.legumesBeans),
  makeCrop('soybeans', 'Soybeans', 'Glycine max', 'legume', 'Nitrogen-fixing oilseed and high-protein legume.', 'አኩሪ አተር', 'Atara Sooyaa', 'Soybean', IMAGES.legumesBeans),
  makeCrop('chickpeas', 'Chickpeas', 'Cicer arietinum', 'legume', 'Residual-moisture highland legume.', 'ሽምብራ', 'Shumburaa', 'Shumbura', IMAGES.legumesBeans),
  makeCrop('lentils', 'Lentils', 'Lens culinaris', 'legume', 'Cool-season pulse prized for soil rotation.', 'ምስር', 'Misira', 'Misir', IMAGES.legumesBeans),
  makeCrop('field-peas', 'Field Peas', 'Pisum sativum', 'legume', 'Highland pulse prone to powdery mildew in cool wet weather.', 'አተር', 'Atara', 'Atara', IMAGES.legumesBeans),
  makeCrop('faba-beans', 'Faba Beans', 'Vicia faba', 'legume', 'Staple highland legume sensitive to chocolate spot.', 'ባቄላ', 'Baaqelaa', 'Baqela', IMAGES.legumesBeans),
  makeCrop('groundnuts', 'Groundnuts', 'Arachis hypogaea', 'legume', 'Warm lowland oilseed legume.', 'ለውዝ', 'Ocholoonii', 'Ocholoni', IMAGES.legumesBeans),
  makeCrop('cowpeas', 'Cowpeas', 'Vigna unguiculata', 'legume', 'Heat- and drought-tolerant dual-purpose legume.', 'አደንጓሬ', 'Adingoorree', 'Cowpea', IMAGES.legumesBeans),

  // Vegetables
  makeCrop('tomato', 'Tomato', 'Solanum lycopersicum', 'vegetable', 'High-value vegetable sensitive to late blight and wilts.', 'ቲማቲም', 'Timaatima', 'Timatim', IMAGES.vegetablesHarvest),
  makeCrop('potato', 'Potato', 'Solanum tuberosum', 'vegetable', 'Major highland tuber threatened by late blight and bacterial wilt.', 'ድንች', 'Dinnicha', 'Dinnich', IMAGES.potatoOnionGarlic),
  makeCrop('onion', 'Onion', 'Allium cepa', 'vegetable', 'Bulb vegetable susceptible to purple blotch and downy mildew.', 'ቀይ ሽንኩርት', 'Qullubbii Diimaa', 'Basaal', IMAGES.potatoOnionGarlic),
  makeCrop('garlic', 'Garlic', 'Allium sativum', 'vegetable', 'Aromatic bulb crop sensitive to rust and white rot.', 'ነጭ ሽንኩርት', 'Qullubbii Adii', 'Tuma', IMAGES.potatoOnionGarlic),
  makeCrop('cabbage', 'Cabbage', 'Brassica oleracea', 'vegetable', 'Cool-season leafy brassica.', 'ጥቅል ጎመን', 'Raafuu Maraa', 'Kabbage', IMAGES.pepperChiliCabbage),
  makeCrop('kale', 'Kale', 'Brassica carinata', 'vegetable', 'Everyday leafy green rich in vitamins.', 'ሀበሻ ጎመን', 'Raafuu Habashaa', 'Kale', IMAGES.vegetablesHarvest),
  makeCrop('lettuce', 'Lettuce', 'Lactuca sativa', 'vegetable', 'Fresh salad green sensitive to tip burn and heat.', 'ሰላጣ', 'Salaaxaa', 'Salata', IMAGES.pepperChiliCabbage),
  makeCrop('carrot', 'Carrot', 'Daucus carota', 'vegetable', 'Root vegetable needing loose, well-drained soil.', 'ካሮት', 'Kaaroottii', 'Karot', IMAGES.potatoOnionGarlic),
  makeCrop('pepper', 'Pepper', 'Capsicum annuum', 'vegetable', 'Sweet or hot pepper grown widely for fresh markets.', 'ቃሪያ', 'Qaaraa', 'Basbar', IMAGES.pepperChiliCabbage),
  makeCrop('chili', 'Chili', 'Capsicum frutescens', 'vegetable', 'Pungent spice crop sensitive to viral leaf curl.', 'በርበሬ', 'Barbaree', 'Berbere', IMAGES.pepperChiliCabbage),
  makeCrop('eggplant', 'Eggplant', 'Solanum melongena', 'vegetable', 'Warm-season fruiting vegetable.', 'ደበርጃን', 'Dabarjaanii', 'Eggplant', IMAGES.vegetablesHarvest),
  makeCrop('cucumber', 'Cucumber', 'Cucumis sativus', 'vegetable', 'Vine crop susceptible to downy and powdery mildew.', 'ኪያር', 'Kiyaarii', 'Kiyar', IMAGES.vegetablesHarvest),
  makeCrop('pumpkin', 'Pumpkin', 'Cucurbita moschata', 'vegetable', 'Sprawling squash valued for fruit and leaves.', 'ዱባ', 'Dubbaa', 'Duba', IMAGES.vegetablesHarvest),
  makeCrop('spinach', 'Spinach', 'Spinacia oleracea', 'vegetable', 'Fast-growing iron-rich leafy green.', 'ቆስጣ', 'Qosxaa', 'Spinach', IMAGES.pepperChiliCabbage),
  makeCrop('beetroot', 'Beetroot', 'Beta vulgaris', 'vegetable', 'Hardy root crop for cool to mild highlands.', 'ቀይ ስር', 'Hundee Diimaa', 'Beetroot', IMAGES.potatoOnionGarlic),
  makeCrop('broccoli', 'Broccoli', 'Brassica oleracea var. italica', 'vegetable', 'Cool-climate brassica needing steady nitrogen.', 'ብሮኮሊ', 'Birookolii', 'Broccoli', IMAGES.pepperChiliCabbage),
  makeCrop('cauliflower', 'Cauliflower', 'Brassica oleracea var. botrytis', 'vegetable', 'Cool-season flowering brassica.', 'አበባ ጎመን', 'Raafuu Daraaraa', 'Cauliflower', IMAGES.pepperChiliCabbage),

  // Fruits
  makeCrop('banana', 'Banana', 'Musa acuminata', 'fruit', 'Perennial tropical fruit vulnerable to bacterial wilt.', 'ሙዝ', 'Muuzii', 'Muuz', IMAGES.fruitsHarvest),
  makeCrop('mango', 'Mango', 'Mangifera indica', 'fruit', 'Lowland orchard fruit prone to anthracnose.', 'ማንጎ', 'Maangoo', 'Mango', IMAGES.fruitsTropical),
  makeCrop('avocado', 'Avocado', 'Persea americana', 'fruit', 'High-demand fruit tree sensitive to root rot.', 'አቮካዶ', 'Avokaadoo', 'Avocado', IMAGES.fruitsTropical),
  makeCrop('papaya', 'Papaya', 'Carica papaya', 'fruit', 'Fast-fruiting lowland tree.', 'ፓፓያ', 'Paappaayaa', 'Papaya', IMAGES.fruitsTropical),
  makeCrop('orange', 'Orange', 'Citrus sinensis', 'fruit', 'Citrus fruit affected by greening and leaf miners.', 'ብርቱካን', 'Burtukaana', 'Burtukan', IMAGES.fruitsTropical),
  makeCrop('lemon', 'Lemon', 'Citrus limon', 'fruit', 'Acid citrus grown across mid-altitude zones.', 'ሎሚ', 'Loomii', 'Loomi', IMAGES.fruitsHarvest),
  makeCrop('apple', 'Apple', 'Malus domestica', 'fruit', 'Cool highland orchard tree.', 'አፕል', 'Appilii', 'Apple', IMAGES.fruitsTropical),
  makeCrop('grapes', 'Grapes', 'Vitis vinifera', 'fruit', 'Climbing vine sensitive to downy mildew.', 'ወይን', 'Wayinii', 'Wayin', IMAGES.fruitsTropical),
  makeCrop('watermelon', 'Watermelon', 'Citrullus lanatus', 'fruit', 'Warm-climate vine fruit.', 'ሀብሀብ', 'Habhabii', 'Habhab', IMAGES.fruitsHarvest),
  makeCrop('pineapple', 'Pineapple', 'Ananas comosus', 'fruit', 'Tropical fruit suited to acidic well-drained soils.', 'አናናስ', 'Anaanaasii', 'Ananas', IMAGES.fruitsTropical),
  makeCrop('strawberry', 'Strawberry', 'Fragaria × ananassa', 'fruit', 'High-value berry crop prone to gray mold.', 'እንጆሪ', 'Injorrii', 'Strawberry', IMAGES.fruitsHarvest),
  makeCrop('guava', 'Guava', 'Psidium guajava', 'fruit', 'Hardy multipurpose fruit tree.', 'ዘይቱና', 'Zaytuunaa', 'Zaytuna', IMAGES.fruitsHarvest),

  // Cash & Industrial
  makeCrop('coffee', 'Coffee', 'Coffea arabica', 'cash', 'Signature highland export crop sensitive to CBD and leaf rust.', 'ቡና', 'Buna', 'Buna', IMAGES.coffeeEnset),
  makeCrop('tea', 'Tea', 'Camellia sinensis', 'cash', 'Acid-soil perennial beverage crop.', 'ሻይ', 'Shaayee', 'Shay', IMAGES.coffeeEnset),
  makeCrop('cotton', 'Cotton', 'Gossypium hirsutum', 'cash', 'Lowland fiber crop affected by bollworms.', 'ጥጥ', 'Jirbii', 'Jirbi', IMAGES.coffeeEnset),
  makeCrop('sugarcane', 'Sugarcane', 'Saccharum officinarum', 'cash', 'Irrigated lowland industrial grass crop.', 'ሸንኮራ አገዳ', 'Shankoora', 'Shankora', IMAGES.coffeeEnset),
  makeCrop('tobacco', 'Tobacco', 'Nicotiana tabacum', 'cash', 'Industrial leaf crop requiring strict disease rotation.', 'ትምባሆ', 'Tamboo', 'Tambo', IMAGES.coffeeEnset),
  makeCrop('sesame', 'Sesame', 'Sesamum indicum', 'cash', 'Drought-tolerant lowland export oilseed.', 'ሰሊጥ', 'Saliixa', 'Salit', IMAGES.wheatBarleyTeff),
  makeCrop('sunflower', 'Sunflower', 'Helianthus annuus', 'cash', 'Oilseed crop tolerant to mild drought.', 'ሱፍ', 'Suufii', 'Suuf', IMAGES.coffeeEnset),
  makeCrop('castor', 'Castor', 'Ricinus communis', 'cash', 'Hardy industrial oilseed shrub.', 'ጉሎ', 'Qobboo', 'Castor', IMAGES.coffeeEnset),
  makeCrop('moringa', 'Moringa', 'Moringa stenopetala', 'cash', 'Nutrient-dense tree widely grown in southern drylands.', 'ሽፈራው', 'Shiferraa', 'Moringa', IMAGES.coffeeEnset),

  // Other Crops
  makeCrop('enset', 'Enset', 'Ensete ventricosum', 'other', 'Vital Ethiopian food security crop threatened by bacterial wilt.', 'እንሰት', 'Warqee', 'Enset', IMAGES.fruitsTropical),
  makeCrop('taro', 'Taro', 'Colocasia esculenta', 'other', 'Shade-tolerant humid-zone root staple.', 'ጎደሬ', 'Goodarree', 'Taro', IMAGES.potatoOnionGarlic),
  makeCrop('sweet-potato', 'Sweet Potato', 'Ipomoea batatas', 'other', 'Drought-resilient nutritious root crop.', 'ስኳር ድንች', 'Mixaaxisha', 'Sweet Potato', IMAGES.potatoOnionGarlic),
  makeCrop('cassava', 'Cassava', 'Manihot esculenta', 'other', 'Hardy tropical root crop sensitive to mosaic virus.', 'ካሳቫ', 'Kasaavaa', 'Cassava', IMAGES.potatoOnionGarlic),
  makeCrop('ginger', 'Ginger', 'Zingiber officinale', 'other', 'Spice rhizome vulnerable to bacterial wilt.', 'ዝንጅብል', 'Jinjibila', 'Jinjibil', IMAGES.potatoOnionGarlic),
  makeCrop('turmeric', 'Turmeric', 'Curcuma longa', 'other', 'Golden rhizome spice for warm humid zones.', 'እርድ', 'Irdii', 'Ird', IMAGES.potatoOnionGarlic),
];

export const DEFAULT_DISEASES: DiseaseCatalogRecord[] = [
  {
    id: 'northern-corn-leaf-blight',
    name: 'Northern Corn Leaf Blight',
    scientificName: 'Exserohilum turcicum',
    cropCategory: 'Maize',
    category: 'fungal',
    symptoms: 'Long, cigar-shaped gray-green to tan lesions running parallel to leaf veins, turning dry and papery.',
    management: 'Use resistant hybrids, rotate out of maize, clear infected crop residue, and monitor lower canopy during humid weather.',
    imageUrl: IMAGES.leafBlight,
  },
  {
    id: 'potato-late-blight',
    name: 'Late Blight',
    scientificName: 'Phytophthora infestans',
    cropCategory: 'Potato & Tomato',
    category: 'fungal',
    symptoms: 'Water-soaked dark green spots with pale yellow margins and white fungal growth underneath leaves in cool wet weather.',
    management: 'Ensure good spacing, remove infected tubers and foliage promptly, and consult local extension services on registered protectants.',
    imageUrl: IMAGES.vegetablesHarvest,
  },
  {
    id: 'coffee-berry-disease',
    name: 'Coffee Berry Disease (CBD)',
    scientificName: 'Colletotrichum kahawae',
    cropCategory: 'Coffee',
    category: 'fungal',
    symptoms: 'Dark sunken lesions on green expanding coffee berries leading to mummification and early berry drop.',
    management: 'Prune for airflow, harvest and destroy mummified berries, and prioritize CBD-tolerant highland selections.',
    imageUrl: IMAGES.coffeeEnset,
  },
  {
    id: 'wheat-stem-rust',
    name: 'Wheat Stem & Yellow Rust',
    scientificName: 'Puccinia graminis / striiformis',
    cropCategory: 'Wheat',
    category: 'fungal',
    symptoms: 'Powdery reddish-brown pustules on stems or yellow-orange stripe pustules along leaf blades.',
    management: 'Plant certified rust-resistant varieties, remove volunteer wheat plants, and report rapid outbreaks to local Development Agents.',
    imageUrl: IMAGES.maizeWheat,
  },
  {
    id: 'enset-bacterial-wilt',
    name: 'Enset Bacterial Wilt',
    scientificName: 'Xanthomonas campestris pv. musacearum',
    cropCategory: 'Enset & Banana',
    category: 'bacterial',
    symptoms: 'Yellowing and drooping of central heart leaves accompanied by creamy yellow bacterial ooze when stems are cut.',
    management: 'Strictly disinfect cutting tools with fire or bleach, avoid transferring infected suckers, and bury or burn diseased plants safely.',
    imageUrl: IMAGES.coffeeEnset,
  },
  {
    id: 'fall-armyworm',
    name: 'Fall Armyworm Damage',
    scientificName: 'Spodoptera frugiperda',
    cropCategory: 'Maize & Sorghum',
    category: 'pest',
    symptoms: 'Ragged windowpane holes in young whorl leaves, sawdust-like frass inside leaf funnels, and clipped seedlings.',
    management: 'Scout twice weekly, practice push-pull intercropping, hand-crush egg masses, and coordinate biological or approved IPM control.',
    imageUrl: IMAGES.maizeWheat,
  },
];

export const DEFAULT_WEEDS: WeedCatalogRecord[] = [
  {
    id: 'striga-hermonthica',
    commonName: 'Striga (Purple Witchweed)',
    scientificName: 'Striga hermonthica',
    family: 'Orobanchaceae',
    category: 'parasitic',
    invasive: true,
    description: 'Parasitic weed attaching to cereal roots (sorghum, maize, millet), draining water and nutrients before emerging with purple-pink flowers.',
    controlSummary: 'Rotate with trap crops like desmodium or soybeans, hand-pull BEFORE flowering to stop seed spread, and maintain soil fertility.',
    imageUrl: IMAGES.weedStriga,
  },
  {
    id: 'parthenium-hysterophorus',
    commonName: 'Parthenium Weed (Congress Weed)',
    scientificName: 'Parthenium hysterophorus',
    family: 'Asteraceae',
    category: 'invasive',
    invasive: true,
    description: 'Aggressive invasive broadleaf weed with deeply lobed leaves and small creamy-white star flowers that suppress crop germination.',
    controlSummary: 'Wear gloves when hand-uprooting before seed set; avoid moving soil from infested fields and use dense cover crops.',
    imageUrl: IMAGES.weedStriga,
  },
  {
    id: 'cyperus-rotundus',
    commonName: 'Purple Nutsedge',
    scientificName: 'Cyperus rotundus',
    family: 'Cyperaceae',
    category: 'sedges',
    invasive: true,
    description: 'Persistent perennial sedge with triangular stems and underground tubers that quickly re-sprout after shallow hoeing.',
    controlSummary: 'Deep dry-season tillage to expose tubers to sun, heavy organic mulching, and competitive crop canopy shading.',
    imageUrl: IMAGES.weedStriga,
  },
  {
    id: 'cynodon-dactylon',
    commonName: 'Bermuda Grass (Couch Grass)',
    scientificName: 'Cynodon dactylon',
    family: 'Poaceae',
    category: 'grasses',
    invasive: false,
    description: 'Creeping perennial grass spreading by both stolons and deep rhizomes, competing heavily for nitrogen and water.',
    controlSummary: 'Remove rhizome mats during dry plowing, avoid chopping rhizomes into smaller pieces, and maintain clean field borders.',
    imageUrl: IMAGES.weedStriga,
  },
  {
    id: 'amaranthus-retroflexus',
    commonName: 'Pigweed (Amaranth)',
    scientificName: 'Amaranthus retroflexus',
    family: 'Amaranthaceae',
    category: 'broadleaf',
    invasive: false,
    description: 'Fast-growing broadleaf weed producing tens of thousands of tiny seeds per plant that compete with vegetables and maize.',
    controlSummary: 'Early shallow cultivation, timely mulching between crop rows, and cutting seed heads before maturity.',
    imageUrl: IMAGES.weedStriga,
  },
];

export const DEFAULT_ARTICLES: KnowledgeArticle[] = [
  {
    id: 'guide-maize-blight-ipm',
    title: 'Managing Foliar Blights in Highland Maize',
    category: 'Crop diseases',
    summary: 'How to recognize elongated blight lesions early and reduce humidity-driven yield losses through rotation and sanitation.',
    explanation:
      'Fungal blights thrive when leaves stay wet for long stretches during mild highland mornings. Early identification on lower leaves gives farmers time to slow upward spread before grain filling.',
    causes: 'Persistent rain, morning fog, dense planting without airflow, and leftover infected maize stalks from previous seasons.',
    symptoms: 'Elongated tan or gray-green lesions parallel to veins, premature drying of lower leaves, and reduced cob weight.',
    prevention: 'Choose tolerant maize varieties, maintain recommended row spacing, and rotate with legumes such as beans or soybeans.',
    practices: 'Bury or compost severely infected stalks away from the field, scout every 7 days after heavy rains, and keep weeds down to speed leaf drying.',
    referenceUrl: 'https://www.cimmyt.org/',
    imageUrl: IMAGES.leafBlight,
  },
  {
    id: 'guide-striga-control',
    title: 'Stopping Striga Witchweed Before It Seeds',
    category: 'Weed identification',
    summary: 'Practical trap-crop and push-pull techniques for protecting sorghum and maize farms from parasitic Striga.',
    explanation:
      'Striga causes damage underground long before its purple flowers appear. Because one plant produces thousands of seeds that stay viable in soil for years, preventing flowering is the single highest-impact action.',
    causes: 'Continuous cereal monocropping, low soil organic matter and nitrogen, and spreading seeds on tools or livestock.',
    symptoms: 'Stunted, wilting maize or sorghum plants showing drought-like stress even when soil feels moist, followed by pink-purple flowering shoots.',
    prevention: 'Intercrop with desmodium or rotate with trap crops (cowpea, soybean, groundnut) that trigger suicidal germination.',
    practices: 'Uproot every Striga shoot by hand before petals open, apply well-decomposed manure or compost to strengthen crop roots, and clean shoes and plows between fields.',
    referenceUrl: 'https://www.fao.org/',
    imageUrl: IMAGES.weedStriga,
  },
  {
    id: 'guide-soil-fertility',
    title: 'Building Resilient Soil Health for Smallholder Farms',
    category: 'Soil health',
    summary: 'Why yellowing leaves are not always disease, and how organic matter, pH balance, and legume rotations restore fertility.',
    explanation:
      'Healthy soil holds water during dry spells and feeds crops steadily. Visual leaf yellowing often stems from nitrogen deficiency, poor drainage, or acidic soil rather than infection — soil testing confirms exact needs.',
    causes: 'Removing all crop residue after harvest, continuous cultivation without legumes, soil erosion on slopes, and unbalanced fertilizer use.',
    symptoms: 'Pale yellow older leaves (nitrogen), purple leaf margins (phosphorus), scorched leaf edges (potassium), or weak stunted roots.',
    prevention: 'Build stone bunds or grass strips on slopes, keep soil covered with mulch, and integrate nitrogen-fixing beans or peas.',
    practices: 'Collect soil samples from several spots in a zigzag pattern before applying lime or heavy fertilizer, and apply compost evenly before planting.',
    referenceUrl: 'https://www.eiar.gov.et/',
    imageUrl: IMAGES.maizeWheat,
  },
  {
    id: 'guide-drip-irrigation',
    title: 'Smart Irrigation to Reduce Vegetable Diseases',
    category: 'Irrigation',
    summary: 'Watering roots instead of leaves lowers fungal blight pressure on tomatoes, potatoes, onions, and leafy greens.',
    explanation:
      'Overhead watering in the evening leaves droplets sitting on foliage all night, creating ideal conditions for fungal spores. Targeted root-zone watering saves water and protects plant health.',
    causes: 'Evening sprinkler watering, blocked drainage furrows, and irregular soak-then-drought cycles.',
    symptoms: 'Damping-off in seedlings, dark fungal leaf spots, cracked tomato fruits, and soggy yellowed lower foliage.',
    prevention: 'Use drip lines or gently water the soil base early in the morning so any splashed leaves dry quickly.',
    practices: 'Mulch vegetable beds with dry straw, check soil moisture 5 cm deep before watering, and keep raised beds well drained.',
    referenceUrl: 'https://www.fao.org/',
    imageUrl: IMAGES.vegetablesHarvest,
  },
  {
    id: 'guide-climate-smart-coffee',
    title: 'Climate-Smart Shade & Sanitation for Coffee Gardens',
    category: 'Climate-smart agriculture',
    summary: 'Balancing shade trees, pruning, and berry hygiene to guard Arabica coffee against shifting rainfall patterns.',
    explanation:
      'Rising temperatures and erratic rain intensify both coffee leaf rust and coffee berry disease. Managed shade moderates microclimate stress and improves long-term bean quality.',
    causes: 'Overcrowded unpruned canopies, uncollected fallen berries, and intense heat exposure on south-facing slopes.',
    symptoms: 'Orange-yellow powdery spots under leaves (rust) or sunken black spots on green cherries (CBD).',
    prevention: 'Maintain indigenous shade trees, prune suckers regularly, and mulch around tree bases without piling mulch against the trunk.',
    practices: 'Remove and destroy mummified berries after harvest, conserve rainwater in micro-basins, and consult local coffee research stations for resistant varieties.',
    referenceUrl: 'https://www.eiar.gov.et/',
    imageUrl: IMAGES.coffeeEnset,
  },
];

export const DEFAULT_SOURCES: TrustedSource[] = [
  { id: 'eiar', name: 'Ethiopian Institute of Agricultural Research (EIAR)', url: 'https://www.eiar.gov.et/', region: 'Ethiopia', category: 'National Research' },
  { id: 'fao', name: 'Food and Agriculture Organization (FAO)', url: 'https://www.fao.org/', region: 'Global / Africa', category: 'UN Agency' },
  { id: 'cimmyt', name: 'CIMMYT — Maize & Wheat Improvement Center', url: 'https://www.cimmyt.org/', region: 'East Africa', category: 'CGIAR Research' },
  { id: 'plantwise', name: 'CABI PlantwisePlus Knowledge Bank', url: 'https://plantwiseplusknowledgebank.org/', region: 'Global', category: 'Plant Health' },
  { id: 'ilri', name: 'International Livestock Research Institute (ILRI)', url: 'https://www.ilri.org/', region: 'Addis Ababa', category: 'CGIAR Research' },
];

export const ETHIOPIA_REGIONS = [
  { id: 'addis', name: 'Addis Ababa (Highlands)', lat: 9.03, lon: 38.74 },
  { id: 'bahir-dar', name: 'Bahir Dar (Amhara)', lat: 11.59, lon: 37.39 },
  { id: 'hawassa', name: 'Hawassa (Sidama)', lat: 7.05, lon: 38.48 },
  { id: 'jimma', name: 'Jimma (Oromia Coffee Zone)', lat: 7.67, lon: 36.83 },
  { id: 'adama', name: 'Adama (Rift Valley)', lat: 8.54, lon: 39.27 },
  { id: 'mekelle', name: 'Mekelle (Tigray)', lat: 13.5, lon: 39.47 },
  { id: 'semera', name: 'Semera (Afar)', lat: 11.79, lon: 41.01 },
  { id: 'dire-dawa', name: 'Dire Dawa', lat: 9.6, lon: 41.86 },
  { id: 'nairobi', name: 'Nairobi (Kenya)', lat: -1.29, lon: 36.82 },
  { id: 'kampala', name: 'Kampala (Uganda)', lat: 0.35, lon: 32.58 },
];

export const SAMPLE_FAQS = [
  {
    q: 'Can AgroVision AI confirm a plant disease from a photo alone?',
    a: 'No. Photos help identify likely or possible conditions, but many leaf symptoms share similar causes (fungal, bacterial, nutrient, or water stress). Always review the interactive field questionnaire and consult local Development Agents (DAs) or soil labs for serious outbreaks.',
  },
  {
    q: 'Which languages are supported?',
    a: 'AgroVision AI supports English, Amharic (አማርኛ), Afaan Oromoo, and Afar (Qafar af) across navigation, buttons, crop search, AI explanations, questionnaires, and AgroBot.',
  },
  {
    q: 'Does it work on low-bandwidth Android smartphones?',
    a: 'Yes. Photos are automatically compressed on your phone before upload to save mobile data and speed up analysis on rural connections.',
  },
  {
    q: 'Are chemical dosages provided automatically?',
    a: 'No. For safety and regulatory accuracy, AgroVision AI never invents product approvals or mixing rates. It emphasizes cultural, mechanical, and biological control first, and directs you to locally registered products and official labels.',
  },
  {
    q: 'How do I save and download my analysis reports?',
    a: 'Sign in with Google to save reports directly to your private My Farm history, and use the Download PDF Report button on any analysis at any time.',
  },
];

export const SAMPLE_TESTIMONIALS = [
  {
    name: 'Alemu Bekele',
    role: 'Maize & Teff Farmer',
    location: 'East Gojjam, Amhara',
    quote:
      'Taking a quick photo after morning rain and answering the rainfall questions helped me separate nitrogen yellowing from early leaf blight before spraying anything unnecessary.',
  },
  {
    name: 'Chaltu Gemechu',
    role: 'Coffee & Vegetable Grower',
    location: 'Jimma Zone, Oromia',
    quote:
      'Reading explanations in Afaan Oromoo makes it much easier for our entire family and cooperative members to recognize weeds like Striga before they flower.',
  },
  {
    name: 'Ahmed Ibrahim',
    role: 'Irrigated Crop Farmer',
    location: 'Awash Basin, Afar',
    quote:
      'Checking the weather risk advisory alongside the soil health check reminds us when heat stress and low humidity — not disease — are causing leaves to curl.',
  },
];

export const AGRICULTURAL_TIPS = [
  'Photograph leaves in soft natural daylight — avoid harsh shadows or backlit glare.',
  'Always inspect both the upper and lower sides of affected leaves for rust pustules or tiny insects.',
  'Pull invasive weeds like Striga and Parthenium before they produce flowers and seeds.',
  'Rotate cereals (maize, wheat, teff) with legumes (beans, chickpeas, lentils) to naturally replenish soil nitrogen.',
  'Disinfect pruning and harvesting blades with fire or diluted bleach between enset and banana plants.',
  'Water the soil around roots early in the morning rather than splashing leaves late in the afternoon.',
];
