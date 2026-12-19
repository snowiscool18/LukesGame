import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SoundEngine } from './audio';
import { createClawPrizeMesh } from './clawMachine';

export type ItemCategory = 'drink' | 'food' | 'book' | 'vinyl' | 'prize' | 'accessory';

export type ItemIconKey =
  | 'coffee'
  | 'espresso'
  | 'cocktail'
  | 'slushie'
  | 'tea'
  | 'croissant'
  | 'macarons'
  | 'popcorn'
  | 'ramen'
  | 'apple'
  | 'book'
  | 'vinyl'
  | 'sunglasses'
  | 'perfume'
  | 'shiba'
  | 'teddy'
  | 'cyber-cat'
  | 'alien-octo'
  | 'dino'
  | 'console'
  | 'trophy'
  | 'crown';

export interface ItemDefinition {
  id: string;
  name: string;
  shortName: string;
  category: ItemCategory;
  icon: ItemIconKey;
  accent: string;
  consumable: boolean;
  useVerb: string;
  boostSeconds?: number;
  healAmount?: number;
  description: string;
  excerpts?: string[];
  coverHex?: string;
  prizeId?: string;
}

export interface HotbarSlot {
  item: ItemDefinition;
  count: number;
}

export interface InventoryCallbacks {
  onShowToast: (speaker: string, text: string) => void;
  onSpeedBoost: (seconds: number) => void;
  onHeal?: (amount: number) => number;
  onChanged: () => void;
}

export type UseAnimKind = 'sip' | 'read' | 'play' | 'admire';

export const ITEMS: Record<string, ItemDefinition> = {
  // === DRINKS (Consumable) ===
  'meridian-espresso': {
    id: 'meridian-espresso',
    name: 'Meridian Double Espresso',
    shortName: 'Espresso',
    category: 'drink',
    icon: 'espresso',
    accent: '#c9884f',
    consumable: true,
    useVerb: 'Drink',
    boostSeconds: 25,
    healAmount: 15,
    description: 'Rich lobby espresso shot brewed at The Grand Meridian.',
  },
  'luna-latte': {
    id: 'luna-latte',
    name: 'Luna Oat Latte',
    shortName: 'Oat Latte',
    category: 'drink',
    icon: 'coffee',
    accent: '#e6b883',
    consumable: true,
    useVerb: 'Drink',
    boostSeconds: 30,
    healAmount: 18,
    description: 'Velvety double-shot oat latte with cinnamon art from Luna Coffee.',
  },
  'sunset-spritz': {
    id: 'sunset-spritz',
    name: 'Sunset Tropical Spritz',
    shortName: 'Spritz',
    category: 'drink',
    icon: 'cocktail',
    accent: '#ff7a59',
    consumable: true,
    useVerb: 'Drink',
    boostSeconds: 22,
    healAmount: 18,
    description: 'Chilled mango-citrus mocktail served at the Rooftop Sky Bar.',
  },
  'neon-slushie': {
    id: 'neon-slushie',
    name: 'Neon Slushie',
    shortName: 'Slushie',
    category: 'drink',
    icon: 'slushie',
    accent: '#3de3f2',
    consumable: true,
    useVerb: 'Drink',
    boostSeconds: 18,
    healAmount: 15,
    description: 'Ice-cold electric berry slushie poured fresh at Aurelia Mart.',
  },
  'roasted-tea': {
    id: 'roasted-tea',
    name: 'Roasted Hojicha Tea',
    shortName: 'Green Tea',
    category: 'drink',
    icon: 'tea',
    accent: '#82d173',
    consumable: true,
    useVerb: 'Drink',
    boostSeconds: 20,
    healAmount: 18,
    description: 'Toasty stoneware-poured green tea from Midnight Ramen.',
  },

  // === FOOD (Consumable) ===
  'almond-croissant': {
    id: 'almond-croissant',
    name: 'Warm Almond Croissant',
    shortName: 'Croissant',
    category: 'food',
    icon: 'croissant',
    accent: '#e3a857',
    consumable: true,
    useVerb: 'Eat',
    boostSeconds: 22,
    healAmount: 28,
    description: 'Flaky laminated pastry with toasted almond cream from Aurelia Bakery.',
  },
  'macaron-box': {
    id: 'macaron-box',
    name: 'Parisian Macaron Box',
    shortName: 'Macarons',
    category: 'food',
    icon: 'macarons',
    accent: '#ff96c5',
    consumable: true,
    useVerb: 'Eat',
    boostSeconds: 20,
    healAmount: 25,
    description: 'Ribboned gift box filled with rose, pistachio & lemon macarons.',
  },
  'honeycrisp-apple': {
    id: 'honeycrisp-apple',
    name: 'Fresh Honeycrisp Apple',
    shortName: 'Apple',
    category: 'food',
    icon: 'apple',
    accent: '#ff5252',
    consumable: true,
    useVerb: 'Eat',
    boostSeconds: 15,
    healAmount: 20,
    description: 'Crisp orchard-fresh apple delivered straight to Aurelia Mart.',
  },
  'cinema-popcorn': {
    id: 'cinema-popcorn',
    name: 'Buttered Cinema Popcorn',
    shortName: 'Popcorn',
    category: 'food',
    icon: 'popcorn',
    accent: '#ffd452',
    consumable: true,
    useVerb: 'Eat',
    boostSeconds: 18,
    healAmount: 22,
    description: 'Warm golden popcorn bucket from Starlight Cinema.',
  },
  'tonkotsu-ramen': {
    id: 'tonkotsu-ramen',
    name: 'Tonkotsu Ramen Bowl',
    shortName: 'Ramen',
    category: 'food',
    icon: 'ramen',
    accent: '#ffaa5c',
    consumable: true,
    useVerb: 'Eat',
    boostSeconds: 30,
    healAmount: 45,
    description: '18-hour silky broth with soft egg, nori & handmade noodles.',
  },
  'spicy-miso': {
    id: 'spicy-miso',
    name: 'Spicy Miso & Gyoza',
    shortName: 'Spicy Miso',
    category: 'food',
    icon: 'ramen',
    accent: '#ff5e4d',
    consumable: true,
    useVerb: 'Eat',
    boostSeconds: 25,
    healAmount: 40,
    description: 'Fiery chili-sesame miso paired with crisp seared gyoza.',
  },

  // === BOOKS (Non-consumable with rotating lore excerpts) ===
  'book-architecture': {
    id: 'book-architecture',
    name: 'Architecture of Aurelia Bay',
    shortName: 'Bay Arch',
    category: 'book',
    icon: 'book',
    accent: '#e06c75',
    consumable: false,
    useVerb: 'Read',
    coverHex: '#8f2d38',
    description: 'Illustrated photo history of The Grand Meridian & skyline.',
    excerpts: [
      'Ch. 1: "The Grand Meridian opened in 1928 with hand-carved brass elevator gates and limestone piers overlooking Central Park."',
      'Ch. 4: "Engineers crowned the rooftop with an open-air sky deck and travertine pool angled straight toward the harbor sunset."',
      'Ch. 7: "Meridian Avenue was aligned north-south so the ocean breeze carries down every storefront colonnade in summer."',
    ],
  },
  'book-noir': {
    id: 'book-noir',
    name: 'Harbor Noir (1954)',
    shortName: 'Harbor Noir',
    category: 'book',
    icon: 'book',
    accent: '#6ca6f0',
    consumable: false,
    useVerb: 'Read',
    coverHex: '#2a4d72',
    description: 'Classic midnight detective mystery set on Aurelia Harbor Pier.',
    excerpts: [
      'p. 12: "Fog rolled past the yellow cabs outside The Grand Meridian while the Starlight marquee hummed red."',
      'p. 88: "Down at Midnight Ramen, steam hid the brass key taped beneath the third cedar stool."',
      'p. 214: "A lone saxophone drifted out of Metro Books as the last harbor boat vanished beyond the lighthouse."',
    ],
  },
  'book-meridian': {
    id: 'book-meridian',
    name: 'Midnight on Meridian Ave',
    shortName: 'Meridian Ave',
    category: 'book',
    icon: 'book',
    accent: '#f0c26b',
    consumable: false,
    useVerb: 'Read',
    coverHex: '#b88332',
    description: 'A golden-age jazz chronicle of downtown Aurelia nightlife.',
    excerpts: [
      'Notes: "Every Friday at 10 PM, horn players gathered beneath the awnings of the Arts & Cafe Quarter."',
      'Notes: "The 1964 acetate pressing still spins at the listening station behind Metro Books’ staff table."',
      'Notes: "Golden sunset lights the avenue windows just long enough to turn asphalt into liquid amber."',
    ],
  },
  'book-coffee': {
    id: 'book-coffee',
    name: 'The Coastal Coffee Atlas',
    shortName: 'Coffee Atlas',
    category: 'book',
    icon: 'book',
    accent: '#5ce09e',
    consumable: false,
    useVerb: 'Read',
    coverHex: '#286146',
    description: 'Small-batch roasting guide signed by Maya at Luna Coffee.',
    excerpts: [
      'p. 34: "Roasting Ethiopian Guji beans to 392°F unlocks jasmine aromatics and smooth honey sweetness."',
      'p. 79: "Double espresso pulled over velvety oat milk holds cinnamon latte art right through the final sip."',
      'p. 142: "Best enjoyed seated by a sunlit window watching yellow cabs cruise Meridian Avenue."',
    ],
  },

  // === VINYL & ACCESSORIES (Non-consumable) ===
  'jazz-vinyl': {
    id: 'jazz-vinyl',
    name: 'Vintage Jazz Vinyl LP',
    shortName: 'Jazz Vinyl',
    category: 'vinyl',
    icon: 'vinyl',
    accent: '#f0c26b',
    consumable: false,
    useVerb: 'Spin',
    coverHex: '#1b355c',
    description: 'Rare 1964 pressing picked up at Metro Books & Vinyl.',
    excerpts: [
      'Track A1: "Midnight on Meridian Ave" — warm tenor sax & brushed cymbals shimmer softly.',
      'Track B2: "Velvet Harbor Trio" — laid-back upright bass echoing across rainy cobblestones.',
      'Track B4: "Sunset Brass Quintet" — golden horn harmonies made for the Rooftop Sky Lounge.',
    ],
  },
  'gold-aviators': {
    id: 'gold-aviators',
    name: 'Aurelia Gold Aviators',
    shortName: 'Aviators',
    category: 'accessory',
    icon: 'sunglasses',
    accent: '#ffd452',
    consumable: false,
    useVerb: 'Admire',
    description: 'Polished gold-rimmed sunglasses from Galleria Boutique.',
    excerpts: [
      'Crystal polarized lenses gleaming — ideal for sunset drives down Meridian Avenue!',
      'Brushed 18k-tone frames crafted exclusively for Aurelia resort guests.',
    ],
  },
  'midnight-perfume': {
    id: 'midnight-perfume',
    name: 'Midnight Harbor Perfume',
    shortName: 'Perfume',
    category: 'accessory',
    icon: 'perfume',
    accent: '#f5a962',
    consumable: false,
    useVerb: 'Spritz',
    description: 'Signature cedarwood, sea salt & golden amber eau de parfum.',
    excerpts: [
      '*Pssht!* Warm cedarwood, bergamot & ocean breeze linger cleanly in the air.',
      '*Pssht!* A hint of golden amber — ready for the Rooftop Sky Lounge.',
    ],
  },

  // === 8 APEX ARCADE CLAW MACHINE PRIZES (Non-consumable, sculpted 3D meshes!) ===
  'prize-shiba': {
    id: 'prize-shiba',
    name: 'Pixel Shiba Plushie',
    shortName: 'Shiba Plush',
    category: 'prize',
    icon: 'shiba',
    accent: '#ff9f43',
    consumable: false,
    useVerb: 'Squeeze',
    prizeId: 'shiba',
    description: 'Won from the Apex Arcade Claw Machine!',
    excerpts: ['*Squeak!* The Pixel Shiba wags its curled tail happily.', 'Soft orange plush with a cozy red scarf — arcade legend!'],
  },
  'prize-teddy': {
    id: 'prize-teddy',
    name: 'Honey Teddy Bear',
    shortName: 'Teddy Bear',
    category: 'prize',
    icon: 'teddy',
    accent: '#d99a5b',
    consumable: false,
    useVerb: 'Squeeze',
    prizeId: 'teddy',
    description: 'Classic bow-tie teddy won from the Claw Master crane.',
    excerpts: ['*Squeak!* Soft honey fur and a crisp navy bow tie.', 'A Grand Meridian souvenir from Apex Arcade!'],
  },
  'prize-cyber-cat': {
    id: 'prize-cyber-cat',
    name: 'Neon Cyber Cat',
    shortName: 'Cyber Cat',
    category: 'prize',
    icon: 'cyber-cat',
    accent: '#a27bff',
    consumable: false,
    useVerb: 'Squeeze',
    prizeId: 'cyber-cat',
    description: 'Glowing-visor kitty plush from Apex Arcade.',
    excerpts: ['*Bleep-purr!* The neon cyan visor flickers gently.', 'Futuristic arcade drip straight from Neon Midtown.'],
  },
  'prize-alien-octo': {
    id: 'prize-alien-octo',
    name: 'Starry Alien Octopus',
    shortName: 'Alien Octo',
    category: 'prize',
    icon: 'alien-octo',
    accent: '#ff5eb8',
    consumable: false,
    useVerb: 'Squeeze',
    prizeId: 'alien-octo',
    description: 'Cosmic magenta octopus plush with star-tipped antennae.',
    excerpts: ['*Boing-squeak!* All six curled tentacles bounce playfully.', 'Its golden star antennae glow softly in the dark.'],
  },
  'prize-dino': {
    id: 'prize-dino',
    name: 'Emerald Dino Plush',
    shortName: 'Dino Plush',
    category: 'prize',
    icon: 'dino',
    accent: '#42e695',
    consumable: false,
    useVerb: 'Squeeze',
    prizeId: 'dino',
    description: 'Chunky green baby dino plush with lime crest spikes.',
    excerpts: ['*Rawr-squeak!* Fiercely adorable emerald companion.', 'Soft lime dorsal spikes — fresh out of the prize bin!'],
  },
  'prize-console': {
    id: 'prize-console',
    name: 'Retro Pocket Console',
    shortName: 'Retro Game',
    category: 'prize',
    icon: 'console',
    accent: '#5ef2ff',
    consumable: false,
    useVerb: 'Play',
    prizeId: 'console',
    description: 'Rare handheld console won from the Apex Arcade crane.',
    excerpts: ['*Bleep-bloop!* High score: 42,800 on Pocket Star Blaster!', 'Crisp backlit pixel screen right in the palm of your hand.'],
  },
  'prize-trophy': {
    id: 'prize-trophy',
    name: 'Golden Arcade Trophy',
    shortName: 'Gold Trophy',
    category: 'prize',
    icon: 'trophy',
    accent: '#ffd84d',
    consumable: false,
    useVerb: 'Admire',
    prizeId: 'trophy',
    description: 'Rare gleaming golden chalice from Claw Master.',
    excerpts: ['*Ding!* Certified Aurelia Claw Master Champion.', 'Heavy marble base and gleaming golden handles!'],
  },
  'prize-crown': {
    id: 'prize-crown',
    name: 'Royal Crown Cushion',
    shortName: 'Royal Crown',
    category: 'prize',
    icon: 'crown',
    accent: '#ff5c7c',
    consumable: false,
    useVerb: 'Admire',
    prizeId: 'crown',
    description: 'Ultra-rare velvet cushion topped with a jeweled gold crown.',
    excerpts: ['*Sparkle!* Cyan & emerald gems catch the light brilliantly.', 'The rarest prize inside Apex Arcade!'],
  },
};

export function getItemSvgIcon(icon: ItemIconKey, accent: string): string {
  switch (icon) {
    case 'coffee':
    case 'espresso':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M9 11h14l-1.5 15a2 2 0 0 1-2 1.8h-7a2 2 0 0 1-2-1.8L9 11Z" fill="#f5ede3" stroke="${accent}" stroke-width="1.6"/><path d="M9.6 16.5h12.8l-.6 6H10.2l-.6-6Z" fill="${accent}"/><rect x="7.5" y="7.5" width="17" height="3.5" rx="1.6" fill="#2d2622" stroke="${accent}" stroke-width="1.2"/><path d="M13 5c0-1.5 1-1.5 1-3M18 5c0-1.5 1-1.5 1-3" stroke="#fff3d6" stroke-width="1.5" stroke-linecap="round" opacity=".8"/></svg>`;
    case 'cocktail':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M10 9h12l-1.6 17a2 2 0 0 1-2 1.8h-4.8a2 2 0 0 1-2-1.8L10 9Z" fill="${accent}" fill-opacity=".85" stroke="#fff" stroke-width="1.4"/><path d="M18 4l-3 14" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="22" cy="9" r="3.4" fill="#ffd84d" stroke="#ff7a59" stroke-width="1.2"/></svg>`;
    case 'slushie':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M9.5 13h13l-1.5 13.5a2 2 0 0 1-2 1.7h-6a2 2 0 0 1-2-1.7L9.5 13Z" fill="#ff5eb8" fill-opacity=".75" stroke="#d8f6ff" stroke-width="1.4"/><path d="M9.5 13a6.5 6 0 0 1 13 0H9.5Z" fill="${accent}" stroke="#fff" stroke-width="1.2"/><path d="M18 4l-2 10" stroke="#ffd84d" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'tea':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M8 14h16v6a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7v-6Z" fill="#3a332f" stroke="${accent}" stroke-width="1.6"/><ellipse cx="16" cy="14" rx="8" ry="2.6" fill="${accent}"/><path d="M13 10c0-1.6 1.2-1.8 1.2-3.4M18 10c0-1.6 1.2-1.8 1.2-3.4" stroke="#e4ffdc" stroke-width="1.4" stroke-linecap="round"/></svg>`;
    case 'croissant':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M5 20c1.5-8 8.5-11 11-11s9.5 3 11 11c-2.8 1.8-5.5 2-7-.5-1.2 1.6-6.8 1.6-8 0-1.5 2.5-4.2 2.3-7 .5Z" fill="${accent}" stroke="#8c5420" stroke-width="1.4"/><path d="M12 10.5c-.4 3.5-.2 6.5.5 9M20 10.5c.4 3.5.2 6.5-.5 9" stroke="#ffdfb0" stroke-width="1.3"/></svg>`;
    case 'macarons':
      return `<svg viewBox="0 0 32 32" fill="none"><rect x="6" y="13" width="20" height="13" rx="2.5" fill="#fff0f5" stroke="${accent}" stroke-width="1.5"/><circle cx="11.5" cy="12" r="3.2" fill="#86efac"/><circle cx="16" cy="10.5" r="3.2" fill="#fde047"/><circle cx="20.5" cy="12" r="3.2" fill="${accent}"/><rect x="6" y="17.5" width="20" height="3" fill="${accent}"/></svg>`;
    case 'popcorn':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M8.5 13h15l-2 14.5H10.5L8.5 13Z" fill="#e63946" stroke="#fff" stroke-width="1.2"/><path d="M12.5 13l.5 14.5M19.5 13l-.5 14.5" stroke="#fff" stroke-width="2.2"/><circle cx="11" cy="11" r="3" fill="#ffe58c"/><circle cx="16" cy="9.2" r="3.4" fill="#fff3c4"/><circle cx="21" cy="11" r="3" fill="#ffd452"/></svg>`;
    case 'ramen':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M5 15h22c0 7-4 12-11 12S5 22 5 15Z" fill="#2b211e" stroke="${accent}" stroke-width="1.5"/><ellipse cx="16" cy="15" rx="11" ry="3" fill="${accent}"/><circle cx="19" cy="14.5" r="2.1" fill="#fff"/><path d="M8 8l13 5M11 6l12 6" stroke="#e5c597" stroke-width="1.7" stroke-linecap="round"/></svg>`;
    case 'apple':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M16 9c-3-2.5-8.5-.5-8.5 7 0 6.5 3.8 11.5 7 11.5 1 0 1.2-.6 1.5-.6s.5.6 1.5.6c3.2 0 7-5 7-11.5 0-7.5-5.5-9.5-8.5-7Z" fill="${accent}" stroke="#9b1c1c" stroke-width="1.2"/><path d="M16 9V5" stroke="#6b4423" stroke-width="2" stroke-linecap="round"/><path d="M16.5 7c2.8-2.5 5.5-1.5 5.5-1.5s-.8 3-3.5 3.2c-1 0-1.6-.6-2-1.7Z" fill="#42b860"/></svg>`;
    case 'book':
      return `<svg viewBox="0 0 32 32" fill="none"><rect x="7" y="5" width="18" height="22" rx="2.5" fill="${accent}" stroke="#fff" stroke-width="1.2"/><rect x="7" y="5" width="4.5" height="22" rx="1.5" fill="rgba(0,0,0,.28)"/><rect x="13.5" y="10" width="9" height="2.4" rx="1" fill="#fff3d6"/><rect x="13.5" y="14.5" width="6.5" height="1.8" rx=".9" fill="rgba(255,255,255,.7)"/><path d="M10.5 23h13" stroke="#fff3d6" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'vinyl':
      return `<svg viewBox="0 0 32 32" fill="none"><rect x="4" y="6" width="16" height="20" rx="1.5" fill="#1b355c" stroke="${accent}" stroke-width="1.3"/><circle cx="20" cy="16" r="8.5" fill="#111318" stroke="#475569" stroke-width="1.2"/><circle cx="20" cy="16" r="3.2" fill="${accent}"/><circle cx="20" cy="16" r="1" fill="#111"/></svg>`;
    case 'sunglasses':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M4 13h24" stroke="${accent}" stroke-width="2" stroke-linecap="round"/><path d="M5 13c0 5.5 2 8 5.2 8 3 0 4.8-2.6 4.8-8H5Z" fill="#1e293b" stroke="${accent}" stroke-width="1.6"/><path d="M17 13c0 5.5 1.8 8 4.8 8 3.2 0 5.2-2.5 5.2-8H17Z" fill="#1e293b" stroke="${accent}" stroke-width="1.6"/></svg>`;
    case 'perfume':
      return `<svg viewBox="0 0 32 32" fill="none"><rect x="9" y="12" width="14" height="15" rx="4" fill="${accent}" fill-opacity=".85" stroke="#fff" stroke-width="1.3"/><rect x="13" y="6" width="6" height="6" rx="1.2" fill="#f0c26b"/><rect x="11" y="17" width="10" height="5" rx="1" fill="#1e1b18"/></svg>`;
    case 'shiba':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M8 14L9 6l5 5M24 14l-1-8-5 5" fill="#f3983e" stroke="#b35f14" stroke-width="1.2"/><circle cx="16" cy="18" r="9" fill="#f3983e"/><ellipse cx="16" cy="21" rx="6.5" ry="4.5" fill="#fff3de"/><circle cx="12.5" cy="17" r="1.4" fill="#111"/><circle cx="19.5" cy="17" r="1.4" fill="#111"/><circle cx="16" cy="19.5" r="1.3" fill="#111"/><path d="M10 25h12" stroke="#e63956" stroke-width="3" stroke-linecap="round"/></svg>`;
    case 'teddy':
      return `<svg viewBox="0 0 32 32" fill="none"><circle cx="9.5" cy="10.5" r="3.8" fill="#c4834b"/><circle cx="22.5" cy="10.5" r="3.8" fill="#c4834b"/><circle cx="16" cy="17.5" r="8.5" fill="#c4834b"/><ellipse cx="16" cy="20.2" rx="4" ry="3" fill="#f5dfc2"/><circle cx="12.8" cy="16" r="1.3" fill="#111"/><circle cx="19.2" cy="16" r="1.3" fill="#111"/><path d="M12 25.5l4-2 4 2v-4l-4 2-4-2v4Z" fill="#2b4fa8"/></svg>`;
    case 'cyber-cat':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M8 13l1.5-7 5 4.5M24 13l-1.5-7-5 4.5" fill="#6b48c9"/><circle cx="16" cy="18" r="8.5" fill="#6b48c9"/><rect x="9.5" y="15.5" width="13" height="4.8" rx="2.2" fill="#5ef2ff"/></svg>`;
    case 'alien-octo':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M12 9l-2-4M20 9l2-4" stroke="#ffd84d" stroke-width="1.8"/><circle cx="16" cy="16" r="8.5" fill="${accent}"/><path d="M7 22c0 3 3 4 4.5 1.5M12 23c1 3.5 3 3.5 4 1M16 24c1 2.5 3 2.5 4-1M20.5 23.5c1.5 2.5 4.5 1.5 4.5-1.5" stroke="#ff9ad6" stroke-width="2.4" stroke-linecap="round"/><circle cx="12.8" cy="15.5" r="1.8" fill="#111"/><circle cx="19.2" cy="15.5" r="1.8" fill="#111"/></svg>`;
    case 'dino':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M9 12l2-4 3 2 2-3 2 3 3-2 2 4" fill="#d7ff5b"/><rect x="8" y="11" width="16" height="15" rx="7" fill="${accent}"/><ellipse cx="16" cy="21" rx="5.5" ry="4" fill="#e6ffe8"/><circle cx="12.8" cy="15.5" r="1.3" fill="#111"/><circle cx="19.2" cy="15.5" r="1.3" fill="#111"/></svg>`;
    case 'console':
      return `<svg viewBox="0 0 32 32" fill="none"><rect x="8" y="4" width="16" height="24" rx="3" fill="#e6ebf5" stroke="${accent}" stroke-width="1.4"/><rect x="10.5" y="7" width="11" height="8" rx="1" fill="#0c2336"/><rect x="12" y="10" width="3" height="3" fill="#ff5eb8"/><rect x="17" y="9" width="2.5" height="2.5" fill="#ffd84d"/><path d="M12.5 19v5M10 21.5h5" stroke="#262b38" stroke-width="2" stroke-linecap="round"/><circle cx="19.2" cy="22.5" r="1.4" fill="#ff4298"/><circle cx="21.5" cy="20" r="1.4" fill="#ff4298"/></svg>`;
    case 'trophy':
      return `<svg viewBox="0 0 32 32" fill="none"><path d="M10 7h12v6a6 6 0 0 1-12 0V7Z" fill="${accent}" stroke="#a16207" stroke-width="1.3"/><path d="M10 9H6.5a2.5 2.5 0 0 0 2.5 4M22 9h3.5a2.5 2.5 0 0 1-2.5 4" stroke="${accent}" stroke-width="1.8"/><path d="M16 19v4M11 26h10v-3H11v3Z" fill="#ffd447" stroke="#a16207" stroke-width="1.1"/></svg>`;
    case 'crown':
      return `<svg viewBox="0 0 32 32" fill="none"><rect x="5" y="19" width="22" height="8" rx="3.5" fill="#b51e42" stroke="#ffd447" stroke-width="1.2"/><path d="M7 19l2-9 4.5 4.5L16 8l2.5 6.5L23 10l2 9H7Z" fill="#ffd447" stroke="#a16207" stroke-width="1.2"/><circle cx="16" cy="15.5" r="1.5" fill="#4ef5ff"/></svg>`;
  }
}

export function createHeldItemMesh(item: ItemDefinition): THREE.Group {
  const g = new THREE.Group();

  // Reuse exact sculpted 3D claw machine prize meshes!
  if (item.prizeId) {
    const prize = createClawPrizeMesh(item.prizeId);
    prize.scale.setScalar(0.66);
    prize.position.set(0, -0.07, 0);
    prize.rotation.y = -0.35;
    g.add(prize);
    return g;
  }

  switch (item.icon) {
    case 'coffee':
    case 'espresso': {
      const isEsp = item.icon === 'espresso';
      const s = isEsp ? 0.8 : 1.0;
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044 * s, 0.032 * s, 0.135 * s, 18),
        new THREE.MeshStandardMaterial({ color: '#f5efe6', roughness: 0.35 })
      );
      g.add(cup);
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.041 * s, 0.036 * s, 0.056 * s, 18),
        new THREE.MeshStandardMaterial({ color: isEsp ? '#2b1f1a' : '#b88454', roughness: 0.85 })
      );
      sleeve.position.y = -0.005 * s;
      g.add(sleeve);
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048 * s, 0.046 * s, 0.022 * s, 18),
        new THREE.MeshStandardMaterial({ color: '#241e1b', roughness: 0.42 })
      );
      lid.position.y = 0.072 * s;
      g.add(lid);
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036 * s, 0.042 * s, 0.015 * s, 18),
        new THREE.MeshStandardMaterial({ color: '#1b1614', roughness: 0.4 })
      );
      rim.position.y = 0.088 * s;
      g.add(rim);
      break;
    }
    case 'cocktail': {
      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.03, 0.155, 18),
        new THREE.MeshPhysicalMaterial({ color: '#e6f9ff', transparent: true, opacity: 0.35, roughness: 0.06 })
      );
      g.add(glass);
      const drink = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038, 0.028, 0.118, 16),
        new THREE.MeshPhysicalMaterial({ color: '#ff7a59', roughness: 0.12, transparent: true, opacity: 0.9 })
      );
      drink.position.y = -0.01;
      g.add(drink);
      const lime = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.026, 0.008, 12),
        new THREE.MeshStandardMaterial({ color: '#ffd84d', roughness: 0.5 })
      );
      lime.position.set(0.034, 0.074, 0);
      lime.rotation.z = 0.7;
      g.add(lime);
      const straw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0045, 0.0045, 0.18, 6),
        new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.3 })
      );
      straw.position.set(-0.014, 0.055, 0);
      straw.rotation.z = 0.22;
      g.add(straw);
      break;
    }
    case 'slushie': {
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044, 0.031, 0.13, 18),
        new THREE.MeshStandardMaterial({ color: '#ff5eb8', roughness: 0.3 })
      );
      g.add(cup);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.044, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshPhysicalMaterial({ color: '#3de3f2', roughness: 0.14, transparent: true, opacity: 0.88 })
      );
      dome.position.y = 0.064;
      g.add(dome);
      const straw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0055, 0.0055, 0.14, 8),
        new THREE.MeshStandardMaterial({ color: '#ffd84d', roughness: 0.35 })
      );
      straw.position.set(0.012, 0.095, 0);
      straw.rotation.z = -0.18;
      g.add(straw);
      break;
    }
    case 'tea': {
      const mug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044, 0.036, 0.095, 18),
        new THREE.MeshStandardMaterial({ color: '#3a322e', roughness: 0.62 })
      );
      g.add(mug);
      const tea = new THREE.Mesh(
        new THREE.CylinderGeometry(0.039, 0.039, 0.006, 16),
        new THREE.MeshStandardMaterial({ color: '#82d173', roughness: 0.18 })
      );
      tea.position.y = 0.042;
      g.add(tea);
      break;
    }
    case 'croissant': {
      const body = new THREE.Mesh(
        new THREE.TorusGeometry(0.055, 0.025, 10, 18, Math.PI * 1.15),
        new THREE.MeshStandardMaterial({ color: '#d99341', roughness: 0.68 })
      );
      body.rotation.x = Math.PI / 2 - 0.3;
      body.rotation.z = -0.6;
      g.add(body);
      break;
    }
    case 'macarons': {
      const box = new THREE.Mesh(
        new RoundedBoxGeometry(0.14, 0.048, 0.1, 2, 0.006),
        new THREE.MeshStandardMaterial({ color: '#fff0f5', roughness: 0.45 })
      );
      g.add(box);
      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(0.144, 0.018, 0.104),
        new THREE.MeshStandardMaterial({ color: '#ff96c5', roughness: 0.35 })
      );
      g.add(ribbon);
      ['#86efac', '#fde047', '#f9a8d4'].forEach((c, i) => {
        const m = new THREE.Mesh(
          new THREE.CylinderGeometry(0.018, 0.018, 0.016, 12),
          new THREE.MeshStandardMaterial({ color: c, roughness: 0.42 })
        );
        m.position.set(-0.04 + i * 0.04, 0.03, 0);
        g.add(m);
      });
      break;
    }
    case 'popcorn': {
      const bucket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.062, 0.044, 0.145, 16),
        new THREE.MeshStandardMaterial({ color: '#e63946', roughness: 0.55 })
      );
      g.add(bucket);
      for (let i = 0; i < 9; i++) {
        const k = new THREE.Mesh(
          new THREE.SphereGeometry(0.02 + (i % 2) * 0.005, 8, 8),
          new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#ffe58c' : '#ffd452', roughness: 0.85 })
        );
        const a = (i / 9) * Math.PI * 2;
        k.position.set(Math.cos(a) * 0.032, 0.075 + (i % 3) * 0.012, Math.sin(a) * 0.032);
        g.add(k);
      }
      break;
    }
    case 'ramen': {
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.052, 0.082, 20),
        new THREE.MeshStandardMaterial({ color: '#2b221e', roughness: 0.42 })
      );
      g.add(bowl);
      const broth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.008, 18),
        new THREE.MeshStandardMaterial({ color: item.accent, roughness: 0.16 })
      );
      broth.position.y = 0.036;
      g.add(broth);
      const egg = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#fff8eb', roughness: 0.4 })
      );
      egg.scale.set(1, 0.5, 1.25);
      egg.position.set(0.026, 0.042, 0.01);
      g.add(egg);
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.003, 0.004, 0.19, 6),
        new THREE.MeshStandardMaterial({ color: '#e0bf90', roughness: 0.6 })
      );
      stick.rotation.z = Math.PI / 2 - 0.12;
      stick.position.set(0.015, 0.056, -0.02);
      g.add(stick);
      break;
    }
    case 'apple': {
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 16, 12),
        new THREE.MeshStandardMaterial({ color: '#e63946', roughness: 0.25 })
      );
      body.scale.set(1.04, 0.96, 1.04);
      g.add(body);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0035, 0.004, 0.028, 6),
        new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.85 })
      );
      stem.position.y = 0.052;
      g.add(stem);
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 8, 6),
        new THREE.MeshStandardMaterial({ color: '#42b860', roughness: 0.55 })
      );
      leaf.scale.set(1.3, 0.25, 0.7);
      leaf.position.set(0.02, 0.056, 0);
      leaf.rotation.z = 0.45;
      g.add(leaf);
      break;
    }
    case 'book': {
      const coverMat = new THREE.MeshStandardMaterial({ color: item.coverHex ?? '#8f2d38', roughness: 0.55 });
      const pagesMat = new THREE.MeshStandardMaterial({ color: '#f7eedc', roughness: 0.88 });
      const goldMat = new THREE.MeshStandardMaterial({ color: '#f0c26b', metalness: 0.75, roughness: 0.25 });
      const book = new THREE.Mesh(new RoundedBoxGeometry(0.145, 0.195, 0.036, 2, 0.004), coverMat);
      g.add(book);
      const pages = new THREE.Mesh(new THREE.BoxGeometry(0.136, 0.184, 0.026), pagesMat);
      pages.position.set(0.007, 0, 0);
      g.add(pages);
      const stripe1 = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.024, 0.039), goldMat);
      stripe1.position.set(0, 0.042, 0);
      g.add(stripe1);
      const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.012, 0.039), goldMat);
      stripe2.position.set(0, 0.012, 0);
      g.add(stripe2);
      g.rotation.set(-0.22, -0.35, 0.08);
      break;
    }
    case 'vinyl': {
      const sleeve = new THREE.Mesh(
        new THREE.BoxGeometry(0.17, 0.17, 0.01),
        new THREE.MeshStandardMaterial({ color: item.coverHex ?? '#1b355c', roughness: 0.6 })
      );
      sleeve.position.x = -0.025;
      g.add(sleeve);
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.006, 24),
        new THREE.MeshStandardMaterial({ color: '#111318', roughness: 0.18, metalness: 0.7 })
      );
      disc.rotation.x = Math.PI / 2;
      disc.position.set(0.04, 0, -0.004);
      g.add(disc);
      const label = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.008, 16),
        new THREE.MeshBasicMaterial({ color: '#f0c26b' })
      );
      label.rotation.x = Math.PI / 2;
      label.position.set(0.04, 0, -0.004);
      g.add(label);
      g.rotation.set(-0.1, -0.3, 0.08);
      break;
    }
    case 'sunglasses': {
      const gold = new THREE.MeshStandardMaterial({ color: '#ffd452', metalness: 0.9, roughness: 0.2 });
      const lens = new THREE.MeshPhysicalMaterial({ color: '#141b26', roughness: 0.08, metalness: 0.5 });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.006, 0.006), gold);
      bar.position.y = 0.022;
      g.add(bar);
      for (const s of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.0038, 8, 18), gold);
        rim.position.set(s * 0.04, 0, 0);
        g.add(rim);
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.027, 16), lens);
        l.position.set(s * 0.04, 0, 0.001);
        g.add(l);
      }
      g.rotation.y = -0.25;
      break;
    }
    case 'perfume': {
      const bottle = new THREE.Mesh(
        new RoundedBoxGeometry(0.088, 0.115, 0.056, 3, 0.012),
        new THREE.MeshPhysicalMaterial({ color: '#f5a962', transparent: true, opacity: 0.85, roughness: 0.12 })
      );
      g.add(bottle);
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, 0.036, 16),
        new THREE.MeshStandardMaterial({ color: '#ffd452', metalness: 0.9, roughness: 0.18 })
      );
      cap.position.y = 0.072;
      g.add(cap);
      const label = new THREE.Mesh(
        new THREE.BoxGeometry(0.056, 0.036, 0.06),
        new THREE.MeshStandardMaterial({ color: '#181412', roughness: 0.5 })
      );
      label.position.y = -0.008;
      g.add(label);
      break;
    }
  }
  return g;
}

export class InventoryManager {
  public readonly maxSlots = 9;
  private readonly slots: Array<HotbarSlot | null> = Array(9).fill(null);
  private selectedIndex = 0;
  private readonly excerptCounters = new Map<string, number>();

  private readonly sound: SoundEngine;
  private readonly callbacks: InventoryCallbacks;

  constructor(sound: SoundEngine, callbacks: InventoryCallbacks) {
    this.sound = sound;
    this.callbacks = callbacks;
  }

  public addItem(
    itemId: string,
    silent = false
  ): { ok: boolean; slotIndex: number; item?: ItemDefinition; reason?: 'unknown' | 'full' } {
    const item = ITEMS[itemId];
    if (!item) {
      return { ok: false, slotIndex: -1, reason: 'unknown' };
    }

    // Stack onto an existing slot of the same item if count < 9
    for (let i = 0; i < this.maxSlots; i++) {
      const s = this.slots[i];
      if (s && s.item.id === itemId && s.count < 9) {
        s.count++;
        this.selectedIndex = i;
        if (!silent) this.sound.playItemPickup();
        this.callbacks.onChanged();
        return { ok: true, slotIndex: i, item };
      }
    }

    // Otherwise place into first empty slot
    for (let i = 0; i < this.maxSlots; i++) {
      if (this.slots[i] === null) {
        this.slots[i] = { item, count: 1 };
        this.selectedIndex = i;
        if (!silent) this.sound.playItemPickup();
        this.callbacks.onChanged();
        return { ok: true, slotIndex: i, item };
      }
    }

    this.callbacks.onShowToast(
      'Hotbar Full (9/9)',
      'Press F to enjoy a snack/drink or press G to drop an item and make room.'
    );
    return { ok: false, slotIndex: -1, reason: 'full' };
  }

  public selectSlot(index: number): void {
    const clamped = Math.max(0, Math.min(this.maxSlots - 1, index));
    if (clamped === this.selectedIndex) return;
    this.selectedIndex = clamped;
    this.sound.playSwitch();
    this.callbacks.onChanged();
  }

  public cycleSlot(delta: number): void {
    const next = (this.selectedIndex + delta + this.maxSlots) % this.maxSlots;
    this.selectedIndex = next;
    this.sound.playSwitch();
    this.callbacks.onChanged();
  }

  public getSelectedIndex(): number {
    return this.selectedIndex;
  }

  public getSlots(): ReadonlyArray<HotbarSlot | null> {
    return this.slots;
  }

  public getSelectedSlot(): HotbarSlot | null {
    return this.slots[this.selectedIndex];
  }

  public getTotalItemCount(): number {
    let total = 0;
    for (const s of this.slots) {
      if (s) total += s.count;
    }
    return total;
  }

  public useSelected(): { used: boolean; animKind: UseAnimKind | null } {
    const slot = this.slots[this.selectedIndex];
    if (!slot) {
      return { used: false, animKind: null };
    }
    const { item } = slot;

    if (item.consumable) {
      this.sound.playItemSip();
      if (item.boostSeconds) {
        this.callbacks.onSpeedBoost(item.boostSeconds);
      }
      const healed =
        item.healAmount && this.callbacks.onHeal
          ? this.callbacks.onHeal(item.healAmount)
          : 0;
      slot.count--;
      if (slot.count <= 0) {
        this.slots[this.selectedIndex] = null;
      }
      const perks: string[] = [];
      if (healed > 0) perks.push(`+${healed} HP`);
      if (item.boostSeconds) perks.push(`+28% movement speed for ${item.boostSeconds}s`);
      this.callbacks.onShowToast(
        item.name,
        perks.length > 0 ? `Enjoyed ${item.name}! (${perks.join(' • ')})` : `Enjoyed ${item.name}!`
      );
      this.callbacks.onChanged();
      return { used: true, animKind: 'sip' };
    }

    const idx = this.excerptCounters.get(item.id) ?? 0;
    const excerpt =
      item.excerpts && item.excerpts.length > 0
        ? item.excerpts[idx % item.excerpts.length]
        : item.description;
    this.excerptCounters.set(item.id, idx + 1);

    if (item.category === 'book') {
      this.sound.playPageFlip();
      this.callbacks.onShowToast(`Reading: ${item.name}`, excerpt);
      return { used: true, animKind: 'read' };
    }
    if (item.category === 'vinyl') {
      this.sound.playArcadeBleep(true);
      this.callbacks.onShowToast(item.name, excerpt);
      return { used: true, animKind: 'admire' };
    }
    if (item.category === 'prize') {
      if (item.id === 'prize-console') this.sound.playArcadeBleep(false);
      else if (item.id === 'prize-trophy' || item.id === 'prize-crown') this.sound.playShopBell();
      else this.sound.playPlushSqueak();
      this.callbacks.onShowToast(item.name, excerpt);
      return { used: true, animKind: 'play' };
    }

    this.sound.playShopBell();
    this.callbacks.onShowToast(item.name, excerpt);
    return { used: true, animKind: 'admire' };
  }

  public dropSelected(): boolean {
    const slot = this.slots[this.selectedIndex];
    if (!slot) return false;
    const name = slot.item.name;
    slot.count--;
    if (slot.count <= 0) {
      this.slots[this.selectedIndex] = null;
    }
    this.sound.playSwitch();
    this.callbacks.onShowToast('Hotbar', `Put away ${name}.`);
    this.callbacks.onChanged();
    return true;
  }
}

export class HeldItemRenderer {
  public readonly root = new THREE.Group();
  private readonly cache = new Map<string, THREE.Group>();
  private currentItemId: string | null = null;
  private equipT = 1;
  private useT = 1;
  private useKind: UseAnimKind = 'admire';

  constructor() {
    this.root.position.set(0.36, -0.19, -0.48);
    this.root.visible = false;
  }

  public setItem(item: ItemDefinition | null): void {
    const nextId = item ? item.id : null;
    if (nextId === this.currentItemId) return;

    this.currentItemId = nextId;
    this.equipT = 0;
    this.useT = 1;

    for (const child of this.cache.values()) {
      child.visible = false;
    }
    if (!item) {
      this.root.visible = false;
      return;
    }

    let mesh = this.cache.get(item.id);
    if (!mesh) {
      mesh = createHeldItemMesh(item);
      this.cache.set(item.id, mesh);
      this.root.add(mesh);
    }
    mesh.visible = true;
  }

  public triggerUseAnimation(kind: UseAnimKind): void {
    this.useKind = kind;
    this.useT = 0;
  }

  public update(dt: number, elapsed: number, moveSpeed: number, visible: boolean): void {
    const shouldShow = visible && this.currentItemId !== null;
    this.root.visible = shouldShow;
    if (!shouldShow) return;

    const safeDt = Math.max(0, Math.min(dt, 0.05));
    this.equipT = Math.min(1, this.equipT + safeDt * 4.5);
    this.useT = Math.min(1, this.useT + safeDt * 2.1);

    const equipEase = 1 - Math.pow(1 - this.equipT, 3);
    const equipDrop = (1 - equipEase) * -0.16;

    // Gentle idle breathing + figure-8 walking bob
    const walkWeight = Math.min(1, moveSpeed / 4.5);
    const bobX = Math.cos(elapsed * 5.2) * 0.009 * walkWeight;
    const bobY = Math.abs(Math.sin(elapsed * 5.2)) * 0.011 * walkWeight + Math.sin(elapsed * 1.9) * 0.004;

    // Active use animation curve
    let useX = 0;
    let useY = 0;
    let useZ = 0;
    let useRx = 0;
    let useRy = 0;
    let useRz = 0;
    if (this.useT < 1) {
      const w = Math.sin(this.useT * Math.PI);
      if (this.useKind === 'sip') {
        useX = -0.1 * w;
        useY = 0.09 * w;
        useZ = 0.08 * w;
        useRx = 0.58 * w;
      } else if (this.useKind === 'read') {
        useX = -0.12 * w;
        useY = 0.08 * w;
        useZ = 0.06 * w;
        useRy = 0.25 * w;
      } else if (this.useKind === 'play') {
        useY = Math.abs(Math.sin(this.useT * Math.PI * 2)) * 0.055;
        useRz = Math.sin(this.useT * Math.PI * 4) * 0.16 * w;
      } else {
        useY = 0.05 * w;
        useRy = -0.35 * w;
        useRz = 0.1 * w;
      }
    }

    this.root.position.set(0.36 + bobX + useX, -0.19 + bobY + equipDrop + useY, -0.48 + useZ);
    this.root.rotation.set(useRx, useRy, useRz);
  }
}
