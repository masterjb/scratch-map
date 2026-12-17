import { validTypes } from './database.js';

export function mapLabel(name) {
  return String(name || '')
    .split('-')
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
}

export function resolveMapType(value) {
  if (value == null || value === '' || value === 'world') return { ok: true, map: 'world' };
  if (typeof value !== 'string' || !validTypes.includes(value)) {
    return { ok: false, message: 'Invalid map' };
  }
  return { ok: true, map: value };
}
