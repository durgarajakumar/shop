export interface ProductImagePreset {
  key: string;
  label: string;
  categoryTag: string;
  keywords: string[];
  svg: string;
}

function makeFrame(bgTop: string, bgBottom: string, accent: string, artwork: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bgTop}"/>
      <stop offset="100%" stop-color="${bgBottom}"/>
    </linearGradient>
    <filter id="shadow" x="-15%" y="-15%" width="130%" height="130%">
      <feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#0F172A" flood-opacity="0.22"/>
    </filter>
  </defs>
  <rect width="800" height="800" fill="url(#bg)"/>
  <circle cx="680" cy="130" r="140" fill="${accent}" opacity="0.08"/>
  <circle cx="110" cy="690" r="160" fill="${accent}" opacity="0.07"/>
  ${artwork}
</svg>`;
}

export const PRODUCT_IMAGE_PRESETS: ProductImagePreset[] = [
  {
    key: 'leather-holy-bible',
    label: 'Leather Holy Bible',
    categoryTag: 'Bibles & Study Editions',
    keywords: ['holy bible', 'leather', 'tamil holy bible', 'large print', 'bible'],
    svg: makeFrame(
      '#F8FAFC',
      '#E2E8F0',
      '#0F172A',
      `<g filter="url(#shadow)">
        <rect x="215" y="135" width="370" height="530" rx="22" fill="#3B1D1A"/>
        <rect x="215" y="135" width="44" height="530" rx="10" fill="#26110F"/>
        <rect x="275" y="160" width="285" height="480" rx="12" fill="none" stroke="#D4AF37" stroke-width="3" opacity="0.8"/>
        <rect x="565" y="155" width="16" height="490" rx="4" fill="#FEF3C7"/>
        <path d="M405 245 v145 M355 295 h100" stroke="#D4AF37" stroke-width="18" stroke-linecap="round"/>
        <rect x="330" y="455" width="150" height="10" rx="5" fill="#D4AF37" opacity="0.9"/>
        <rect x="355" y="480" width="100" height="6" rx="3" fill="#D4AF37" opacity="0.65"/>
        <path d="M360 665 L350 725 L370 710 L390 725 L385 665 Z" fill="#B91C1C"/>
      </g>`,
    ),
  },
  {
    key: 'study-bible-hardcover',
    label: 'Study Bible Hardcover',
    categoryTag: 'Bibles & Study Editions',
    keywords: ['study bible', 'niv', 'esv', 'kjv', 'commentary', 'hardcover', 'reference'],
    svg: makeFrame(
      '#F0FDFA',
      '#CCFBF1',
      '#0D9488',
      `<g filter="url(#shadow)">
        <rect x="195" y="145" width="400" height="510" rx="16" fill="#0F172A"/>
        <rect x="195" y="145" width="48" height="510" rx="8" fill="#020617"/>
        <rect x="243" y="145" width="14" height="510" fill="#0D9488"/>
        <rect x="282" y="175" width="282" height="450" rx="8" fill="none" stroke="#14B8A6" stroke-width="3"/>
        <rect x="325" y="245" width="196" height="90" rx="10" fill="#1E293B" stroke="#D4AF37" stroke-width="2"/>
        <path d="M423 266 v48 M404 286 h38" stroke="#D4AF37" stroke-width="9" stroke-linecap="round"/>
        <rect x="335" y="385" width="176" height="12" rx="6" fill="#F8FAFC"/>
        <rect x="360" y="414" width="126" height="8" rx="4" fill="#94A3B8"/>
        <rect x="572" y="210" width="34" height="50" rx="6" fill="#F59E0B"/>
        <rect x="572" y="275" width="34" height="50" rx="6" fill="#0D9488"/>
        <rect x="572" y="340" width="34" height="50" rx="6" fill="#3B82F6"/>
        <path d="M410 655 L398 720 L420 704 L442 720 L434 655 Z" fill="#0D9488"/>
      </g>`,
    ),
  },
  {
    key: 'childrens-bible',
    label: "Children's Illustrated Bible",
    categoryTag: 'Bibles & Study Editions',
    keywords: ['children', 'kids', 'story bible', 'youth', 'junior', 'illustrated'],
    svg: makeFrame(
      '#FEFCE8',
      '#E0F2FE',
      '#0284C7',
      `<g filter="url(#shadow)">
        <rect x="205" y="145" width="390" height="510" rx="26" fill="#0284C7"/>
        <rect x="205" y="145" width="44" height="510" rx="12" fill="#0369A1"/>
        <rect x="270" y="175" width="295" height="450" rx="18" fill="#38BDF8" opacity="0.28"/>
        <path d="M295 360 A125 125 0 0 1 545 360" fill="none" stroke="#EF4444" stroke-width="18" stroke-linecap="round"/>
        <path d="M315 360 A105 105 0 0 1 525 360" fill="none" stroke="#F59E0B" stroke-width="18" stroke-linecap="round"/>
        <path d="M335 360 A85 85 0 0 1 505 360" fill="none" stroke="#10B981" stroke-width="18" stroke-linecap="round"/>
        <circle cx="330" cy="375" r="34" fill="#FFFFFF"/>
        <circle cx="365" cy="370" r="40" fill="#FFFFFF"/>
        <circle cx="490" cy="375" r="34" fill="#FFFFFF"/>
        <circle cx="455" cy="370" r="40" fill="#FFFFFF"/>
        <path d="M420 425 v95 M385 462 h70" stroke="#FEF08A" stroke-width="16" stroke-linecap="round"/>
        <rect x="330" y="555" width="180" height="12" rx="6" fill="#FFFFFF"/>
      </g>`,
    ),
  },
  {
    key: 'bilingual-pocket-bible',
    label: 'Bilingual Pocket Bible',
    categoryTag: 'Bibles & Study Editions',
    keywords: ['pocket', 'bilingual', 'tamil-english', 'compact', 'mini bible'],
    svg: makeFrame(
      '#F8FAFC',
      '#EDE9FE',
      '#4F46E5',
      `<g filter="url(#shadow)">
        <rect x="245" y="175" width="310" height="450" rx="20" fill="#1E3A8A"/>
        <rect x="245" y="175" width="38" height="450" rx="10" fill="#172554"/>
        <rect x="305" y="205" width="222" height="390" rx="12" fill="none" stroke="#93C5FD" stroke-width="2.5"/>
        <path d="M416 270 v115 M376 312 h80" stroke="#FDE68A" stroke-width="14" stroke-linecap="round"/>
        <rect x="342" y="435" width="148" height="10" rx="5" fill="#FFFFFF" opacity="0.9"/>
        <rect x="362" y="460" width="108" height="8" rx="4" fill="#93C5FD" opacity="0.8"/>
      </g>`,
    ),
  },
  {
    key: 'prayer-journal-notebook',
    label: 'Prayer Journal & Notebook',
    categoryTag: 'Stationery & Books',
    keywords: ['journal', 'notebook', 'diary', 'devotional', 'book', 'planner', 'stationery'],
    svg: makeFrame(
      '#FDF8F6',
      '#F5E6D3',
      '#92400E',
      `<g filter="url(#shadow)">
        <rect x="225" y="140" width="350" height="520" rx="18" fill="#0D9488"/>
        <rect x="255" y="140" width="18" height="520" fill="#0F766E"/>
        <rect x="520" y="140" width="16" height="520" fill="#0F172A" opacity="0.75"/>
        <rect x="315" y="245" width="200" height="110" rx="12" fill="#FFFFFF" opacity="0.95"/>
        <rect x="340" y="275" width="150" height="10" rx="5" fill="#0F172A"/>
        <rect x="355" y="302" width="120" height="8" rx="4" fill="#0D9488"/>
        <rect x="370" y="325" width="90" height="6" rx="3" fill="#94A3B8"/>
        <rect x="595" y="200" width="24" height="390" rx="12" fill="#D4AF37"/>
        <polygon points="595,590 619,590 607,635" fill="#0F172A"/>
      </g>`,
    ),
  },
  {
    key: 'gold-bookmark-set',
    label: 'Scripture Gold Bookmark Set',
    categoryTag: 'Stationery & Books',
    keywords: ['bookmark', 'pen', 'stationery', 'markers', 'card'],
    svg: makeFrame(
      '#FFFBEB',
      '#FEF3C7',
      '#B45309',
      `<g filter="url(#shadow)">
        <path d="M210 150 h135 v470 l-67.5 -55 l-67.5 55 z" fill="#0F172A"/>
        <path d="M230 175 h95 v395 l-47.5 -38 l-47.5 38 z" fill="none" stroke="#F59E0B" stroke-width="4"/>
        <path d="M277.5 245 v90 M247.5 280 h60" stroke="#F59E0B" stroke-width="11" stroke-linecap="round"/>

        <path d="M385 180 h135 v470 l-67.5 -55 l-67.5 55 z" fill="#0D9488"/>
        <path d="M405 205 h95 v395 l-47.5 -38 l-47.5 38 z" fill="none" stroke="#FEF3C7" stroke-width="4"/>
        <circle cx="452.5" cy="300" r="34" fill="none" stroke="#FEF3C7" stroke-width="5"/>
        <path d="M452.5 276 v48 M434.5 296 h36" stroke="#FEF3C7" stroke-width="8" stroke-linecap="round"/>
      </g>`,
    ),
  },
  {
    key: 'wooden-cross-plaque',
    label: 'Olive Wood Cross Wall Plaque',
    categoryTag: 'Gifts & Novelties',
    keywords: ['cross', 'plaque', 'wood', 'olive wood', 'wall decor', 'gift'],
    svg: makeFrame(
      '#F8FAFC',
      '#F1F5F9',
      '#78350F',
      `<g filter="url(#shadow)">
        <rect x="345" y="120" width="110" height="560" rx="18" fill="#78350F"/>
        <rect x="210" y="255" width="380" height="110" rx="18" fill="#92400E"/>
        <rect x="360" y="138" width="80" height="524" rx="12" fill="#B45309" opacity="0.45"/>
        <circle cx="400" cy="310" r="46" fill="#D4AF37" opacity="0.9"/>
        <circle cx="400" cy="310" r="24" fill="#78350F"/>
      </g>`,
    ),
  },
  {
    key: 'scripture-framed-art',
    label: 'Scripture Framed Canvas Art',
    categoryTag: 'Gifts & Novelties',
    keywords: ['frame', 'canvas', 'art', 'psalm', 'poster', 'wall art', 'novelties'],
    svg: makeFrame(
      '#F8FAFC',
      '#E2E8F0',
      '#0D9488',
      `<g filter="url(#shadow)">
        <rect x="175" y="145" width="450" height="510" rx="12" fill="#334155"/>
        <rect x="205" y="175" width="390" height="450" rx="4" fill="#FFFFFF"/>
        <rect x="235" y="205" width="330" height="390" fill="#F0FDFA" stroke="#0D9488" stroke-width="3"/>
        <path d="M400 265 v85 M368 300 h64" stroke="#0D9488" stroke-width="12" stroke-linecap="round"/>
        <rect x="295" y="390" width="210" height="14" rx="7" fill="#0F172A"/>
        <rect x="315" y="422" width="170" height="10" rx="5" fill="#475569"/>
        <rect x="335" y="450" width="130" height="10" rx="5" fill="#94A3B8"/>
        <rect x="350" y="505" width="100" height="10" rx="5" fill="#0D9488"/>
      </g>`,
    ),
  },
  {
    key: 'christian-tshirt',
    label: 'Christian Apparel Cotton Tee',
    categoryTag: 'Apparel & Accessories',
    keywords: ['tee', 't-shirt', 'shirt', 'cotton', 'apparel', 'hoodie', 'clothing'],
    svg: makeFrame(
      '#F1F5F9',
      '#E2E8F0',
      '#0F172A',
      `<g filter="url(#shadow)">
        <path d="M275 180 L345 155 Q400 190 455 155 L525 180 L625 275 L560 355 L515 315 L515 625 L285 625 L285 315 L240 355 L175 275 Z" fill="#0F172A"/>
        <path d="M350 157 Q400 205 450 157" fill="none" stroke="#334155" stroke-width="10"/>
        <path d="M400 275 v110 M360 318 h80" stroke="#0D9488" stroke-width="18" stroke-linecap="round"/>
        <rect x="335" y="420" width="130" height="12" rx="6" fill="#FFFFFF"/>
        <rect x="355" y="446" width="90" height="8" rx="4" fill="#94A3B8"/>
      </g>`,
    ),
  },
  {
    key: 'canvas-tote-bag',
    label: 'Canvas Tote Bag',
    categoryTag: 'Apparel & Accessories',
    keywords: ['tote', 'bag', 'canvas', 'pouch', 'accessories', 'carry'],
    svg: makeFrame(
      '#F8FAFC',
      '#F0FDFA',
      '#0D9488',
      `<g filter="url(#shadow)">
        <path d="M310 265 C310 150 490 150 490 265" fill="none" stroke="#0D9488" stroke-width="24" stroke-linecap="round"/>
        <path d="M225 260 H575 L545 635 H255 Z" rx="18" fill="#FEF3C7" stroke="#D97706" stroke-width="4"/>
        <rect x="225" y="260" width="350" height="36" fill="#FDE68A"/>
        <path d="M400 365 v120 M355 410 h90" stroke="#0D9488" stroke-width="16" stroke-linecap="round"/>
        <rect x="325" y="520" width="150" height="10" rx="5" fill="#0F172A"/>
      </g>`,
    ),
  },
  {
    key: 'communion-wafer-box',
    label: 'Communion & Packaged Supplies',
    categoryTag: 'Packaged Products',
    keywords: ['communion', 'wafer', 'oil', 'anointing', 'packaged', 'box', 'bread', 'chalice'],
    svg: makeFrame(
      '#F8FAFC',
      '#EFF6FF',
      '#1D4ED8',
      `<g filter="url(#shadow)">
        <rect x="200" y="245" width="400" height="385" rx="22" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
        <rect x="185" y="210" width="430" height="72" rx="14" fill="#0F172A"/>
        <rect x="200" y="282" width="400" height="16" fill="#0D9488"/>
        <circle cx="400" cy="435" r="76" fill="#FEF3C7" stroke="#D4AF37" stroke-width="6"/>
        <path d="M400 388 v94 M368 424 h64" stroke="#B45309" stroke-width="12" stroke-linecap="round"/>
        <rect x="310" y="545" width="180" height="12" rx="6" fill="#0F172A"/>
      </g>`,
    ),
  },
  {
    key: 'christian-gift-hamper',
    label: 'Christian Gift Box & Set',
    categoryTag: 'Gifts & Novelties',
    keywords: ['gift set', 'hamper', 'candle', 'mug', 'trophy', 'keychain', 'gifts'],
    svg: makeFrame(
      '#FFF1F2',
      '#FFE4E6',
      '#E11D48',
      `<g filter="url(#shadow)">
        <rect x="200" y="305" width="400" height="330" rx="18" fill="#FFFFFF" stroke="#FDA4AF" stroke-width="4"/>
        <rect x="180" y="245" width="440" height="80" rx="14" fill="#0D9488"/>
        <rect x="372" y="245" width="56" height="390" fill="#F59E0B"/>
        <rect x="200" y="420" width="400" height="44" fill="#F59E0B" opacity="0.85"/>
        <path d="M400 245 C330 165 250 220 330 245 Z" fill="#F59E0B"/>
        <path d="M400 245 C470 165 550 220 470 245 Z" fill="#FBBF24"/>
      </g>`,
    ),
  },
];

export function matchProductImagePresets(
  name: string,
  categoryName = '',
  description = '',
): ProductImagePreset[] {
  const haystack = `${name} ${categoryName} ${description}`.toLowerCase();

  const scored = PRODUCT_IMAGE_PRESETS.map((preset) => {
    let score = 0;
    for (const kw of preset.keywords) {
      if (haystack.includes(kw)) {
        score += kw.includes(' ') ? 25 : 12;
      }
    }
    if (categoryName && preset.categoryTag.toLowerCase() === categoryName.toLowerCase()) {
      score += 10;
    }
    // High-priority specificity boosts
    if (haystack.includes('children') || haystack.includes('kids')) {
      if (preset.key === 'childrens-bible') score += 40;
    }
    if (haystack.includes('study') || haystack.includes('niv') || haystack.includes('esv')) {
      if (preset.key === 'study-bible-hardcover') score += 35;
    }
    if (haystack.includes('pocket') || haystack.includes('bilingual')) {
      if (preset.key === 'bilingual-pocket-bible') score += 35;
    }
    if (haystack.includes('bookmark')) {
      if (preset.key === 'gold-bookmark-set') score += 35;
    }
    if (haystack.includes('journal') || haystack.includes('notebook') || haystack.includes('diary')) {
      if (preset.key === 'prayer-journal-notebook') score += 35;
    }
    if (haystack.includes('cross') || haystack.includes('plaque')) {
      if (preset.key === 'wooden-cross-plaque') score += 35;
    }
    if (haystack.includes('frame') || haystack.includes('canvas') || haystack.includes('psalm')) {
      if (preset.key === 'scripture-framed-art') score += 35;
    }
    if (haystack.includes('tee') || haystack.includes('shirt') || haystack.includes('apparel')) {
      if (preset.key === 'christian-tshirt') score += 35;
    }
    if (haystack.includes('tote') || haystack.includes('bag')) {
      if (preset.key === 'canvas-tote-bag') score += 35;
    }
    if (haystack.includes('communion') || haystack.includes('wafer') || haystack.includes('oil')) {
      if (preset.key === 'communion-wafer-box') score += 35;
    }

    return { preset, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.preset);
}
