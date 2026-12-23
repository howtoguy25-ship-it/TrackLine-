// Real photographs of real places, used until the owner adds their own (assets/real/CREDITS.md).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../assets/places');
export const PLACES = { cafe: 'Café', restaurant: 'Restaurant', gym: 'Gym', studio: 'Photo studio', reading: 'Reading room', garden: 'Garden', glasshouse: 'Glass house', kitchen: 'Bright kitchen', bathroom: 'Bathroom', lounge: 'Living room', den: 'Wooden lounge', workshop: 'Workshop', art: 'Art studio', pool: 'Pool', hotel: 'Hotel room', park: 'Skate park', hall: 'Concert hall', room: 'Bedroom' };
const FOR = { watches: 'hotel', fragrance: 'room', skincare: 'bathroom', candles: 'kitchen', drinks: 'restaurant', coffee: 'cafe', jewellery: 'hotel', audio: 'hall', tech: 'den', lighting: 'lounge', furniture: 'lounge', sneakers: 'park', bags: 'hotel', fashion: 'park', food: 'restaurant', plants: 'garden', fitness: 'gym', realestate: 'glasshouse', photography: 'studio', books: 'reading', salon: '', service: 'workshop', studio: 'art' };
export const placeFor = (category) => (FOR[category] ? `/places/${FOR[category]}.jpg` : '');
export const isPhoto = (p) => typeof p === 'string' && (/^\/uploads\/[a-z0-9-]+\.(png|jpg|webp)$/.test(p) || (p.startsWith('/places/') && p.slice(8, -4) in PLACES && p.endsWith('.jpg')));
const cache = new Map();
export const photoBytes = (p, uploads) => { if (!p?.startsWith('/places/')) return uploads?.(p) || null; if (!cache.has(p)) cache.set(p, fs.readFileSync(path.join(DIR, path.basename(p)))); return cache.get(p); };
