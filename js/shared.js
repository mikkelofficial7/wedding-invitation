'use strict';

const TZ = 'Asia/Jakarta';

/*
 * Helpers shared between the main invitation (main.js) and the standalone
 * "Ucapan & Doa" detail page (wishes-detail.js). Keep these functions pure
 * (no dependency on page-specific `state`) so both pages behave identically.
 */

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isPlaceholder(value) {
  if (value == null) return true;
  const text = String(value).trim();
  return text === '' || text.startsWith('<') || text.includes('<');
}

function validText(value, fallback) {
  return isPlaceholder(value) ? fallback : String(value).trim();
}

function personName(person, fallback) {
  if (!person) return fallback;
  return validText(person.nickname, '') || validText(person.fullNameWithTitle, '') || fallback;
}

async function loadJson(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Gagal memuat ${url} (${response.status})`);
  return response.json();
}

function hexToRgb(hex) {
  let value = hex.replace('#', '');
  if (value.length === 3) {
    value = value.split('').map((char) => char + char).join('');
  }
  const num = parseInt(value.slice(0, 6), 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function rgbToHex({ r, g, b }) {
  const toHex = (channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mixColors(hexA, hexB, weight) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * weight,
    g: a.g + (b.g - a.g) * weight,
    b: a.b + (b.b - a.b) * weight
  });
}

function relativeLightness(hex) {
  const { r, g, b } = hexToRgb(hex);
  return (r * 299 + g * 587 + b * 114) / 1000;
}

function applyDressCodeTheme(palette) {
  const root = document.documentElement;
  if (!Array.isArray(palette) || palette.length < 4) {
    return;
  }

  const sorted = [...palette].sort((a, b) => relativeLightness(a) - relativeLightness(b));
  const [dark, midLow, midHigh, light] = sorted;

  const ink = dark;
  const inkSoft = mixColors(dark, midLow, 0.5);
  const sageDeep = mixColors(midLow, '#000000', 0.15);
  const sage = midLow;
  const sand = midHigh;
  const creamThree = mixColors(light, '#ffffff', 0.3);
  const creamTwo = mixColors(light, '#ffffff', 0.6);
  const cream = mixColors(light, '#ffffff', 0.8);
  const white = mixColors(light, '#ffffff', 0.95);
  const inkRgb = hexToRgb(ink);
  const sageRgb = hexToRgb(sage);
  const sandRgb = hexToRgb(sand);

  const coverDark1 = mixColors(ink, '#000000', 0.35);
  const coverDark2 = mixColors(sand, '#000000', 0.55);
  const coverDark3 = mixColors(ink, '#000000', 0.55);

  root.style.setProperty('--cream', cream);
  root.style.setProperty('--cream-2', creamTwo);
  root.style.setProperty('--cream-3', creamThree);
  root.style.setProperty('--white', white);
  root.style.setProperty('--ink', ink);
  root.style.setProperty('--ink-soft', inkSoft);
  root.style.setProperty('--sage', sage);
  root.style.setProperty('--sage-deep', sageDeep);
  root.style.setProperty('--sand', sand);
  root.style.setProperty('--line', `rgba(${inkRgb.r}, ${inkRgb.g}, ${inkRgb.b}, 0.14)`);
  root.style.setProperty('--cover-glow-1', `rgba(${sageRgb.r}, ${sageRgb.g}, ${sageRgb.b}, 0.5)`);
  root.style.setProperty('--cover-glow-2', `rgba(${sandRgb.r}, ${sandRgb.g}, ${sandRgb.b}, 0.38)`);
  root.style.setProperty('--footer-glow-1', `rgba(${sageRgb.r}, ${sageRgb.g}, ${sageRgb.b}, 0.35)`);
  root.style.setProperty('--footer-glow-2', `rgba(${sandRgb.r}, ${sandRgb.g}, ${sandRgb.b}, 0.25)`);
  root.style.setProperty('--cover-dark-1', coverDark1);
  root.style.setProperty('--cover-dark-2', coverDark2);
  root.style.setProperty('--cover-dark-3', coverDark3);
}

function resolveThemePalette(both, theme) {
  const dressCodeId = Number(both?.themeCodeId) || 2;
  const dressCodeList = Array.isArray(theme?.themeCode) ? theme.themeCode : [];
  const dressCode = dressCodeList.find((item) => Number(item?.id) === dressCodeId) || {};
  return (Array.isArray(dressCode.colorPalette) ? dressCode.colorPalette : [])
    .map((color) => String(color).trim())
    .filter((color) => /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color));
}

function normalizeWish(item) {
  if (!item || typeof item !== 'object') return null;
  const id = Number(item.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  const name = validText(item.guestName, '');
  const message = validText(item.message, '');
  if (!name || !message) return null;
  return {
    id,
    name,
    attendance: validText(item.attendance, 'Hadir'),
    guests: Math.max(1, Number(item.numberOfAttendance) || 1),
    message,
    createdAt: validText(item.createdAt, '')
  };
}

function parseWishes(payload) {
  const list = payload?.guestWishes?.initialWishes;
  if (!Array.isArray(list)) return [];
  return list
    .map(normalizeWish)
    .filter(Boolean)
    .sort((a, b) => b.id - a.id);
}

function attendanceClass(value) {
  const text = String(value).toLowerCase();
  if (text.includes('tidak')) return 'is-declined';
  if (text.includes('ragu')) return 'is-maybe';
  return 'is-attend';
}

function wishInitials(name) {
  const words = String(name).split(/\s+/).filter((word) => /[a-z0-9]/i.test(word));
  return (words.slice(0, 2).map((word) => word[0]).join('') || 'T').toUpperCase();
}

function parseWishDate(value) {
  if (!value) return null;
  const text = String(value).trim();
  const match = text.match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (match) {
    const [, day, month, year, hour, minute, second = '00'] = match;
    const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}+07:00`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatWishDate(value) {
  const date = parseWishDate(value);
  if (!date) return '';
  const datePart = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: TZ
  }).formatToParts(date);
  const lookup = (type) => parts.find((part) => part.type === type)?.value ?? '00';
  const timePart = `${lookup('hour')}:${lookup('minute')}:${lookup('second')}`;
  return `${datePart}, ${timePart}`;
}

function wishCardMarkup(wish) {
  return `
    <article class="wish">
      <span class="wish__avatar" aria-hidden="true">${esc(wishInitials(wish.name))}</span>
      <div class="wish__body">
        <div class="wish__top">
          <span class="wish__name">${esc(wish.name)}</span>
          <span class="wish__badge ${attendanceClass(wish.attendance)}">${esc(wish.attendance)}${Number(wish.guests) > 1 ? ` &middot; ${Number(wish.guests)} orang` : ''}</span>
        </div>
        <p class="wish__message">${esc(wish.message)}</p>
        <p class="wish__date">${esc(formatWishDate(wish.createdAt))}</p>
      </div>
    </article>`;
}
