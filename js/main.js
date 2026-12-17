'use strict';

const DATA_URLS = {
  both: 'data/both.json',
  bride: 'data/bride.json',
  groom: 'data/grooms.json',
  wish: '/api/wishes',
  theme: 'data/theme.json',
  music: 'data/music.json'
};

const TZ = 'Asia/Jakarta';

const state = {
  data: null,
  bride: null,
  groom: null,
  theme: null,
  musicLibrary: null,
  guest: 'Tamu Undangan',
  groomName: '',
  brideName: '',
  coupleLabel: '',
  gallery: [],
  wishes: [],
  wishesEnabled: true,
  attendanceOptions: [],
  music: null,
  rendered: false,
  countdownTimer: null,
  lightboxIndex: 0,
  lastFocus: null
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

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

function roleLabelForPerson(person, fallback) {
  const role = String(person?.role || '').toLowerCase();
  if (role === 'groom' || role === 'pria' || role === 'male') return 'Mempelai Pria';
  if (role === 'bride' || role === 'wanita' || role === 'female') return 'Mempelai Wanita';
  return fallback;
}

function eventDateLabel(session) {
  const day = validText(session?.day, '');
  const date = formatDate(session?.date);
  if (day && date) return `${day}, ${date}`;
  return formatLongDate(session?.date);
}

function parentName(parent) {
  if (!parent) return '';
  const name = validText(parent.fullNameWithTitle, '');
  if (!name) return '';
  if (parent.isDeceased) {
    const prefix = validText(parent.deceasedPrefix, 'Alm.');
    return `${prefix} ${name}`;
  }
  return name;
}

function parseDate(dateStr, time = '00:00') {
  if (!dateStr) return new Date(NaN);
  const match = String(dateStr).trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  const isoDate = match ? `${match[3]}-${match[2]}-${match[1]}` : dateStr;
  return new Date(`${isoDate}T${time}:00+07:00`);
}

function formatDate(dateStr, withWeekday = false) {
  const date = parseDate(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr || '';
  return new Intl.DateTimeFormat('id-ID', {
    weekday: withWeekday ? 'long' : undefined,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: TZ
  }).format(date);
}

function formatLongDate(dateStr) {
  return formatDate(dateStr, true);
}

function placeholderImage(label, width = 800, height = 1000) {
  const words = String(label || 'Wedding').split(/\s+/).filter((word) => /[a-z0-9]/i.test(word));
  const initials = words.slice(0, 2).map((word) => word[0]).join('').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'W';
  const size = Math.min(width, height);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9dfce"/><stop offset="0.55" stop-color="#d8c3a5"/><stop offset="1" stop-color="#a3b18a"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${width / 2}" cy="${height / 2}" r="${size * 0.21}" fill="rgba(255,253,249,0.26)" stroke="rgba(255,253,249,0.65)" stroke-width="2"/><text x="50%" y="50%" dy="0.35em" text-anchor="middle" font-family="Georgia, serif" font-size="${size * 0.15}" fill="#fbf8f1" opacity="0.92">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function bindImageFallbacks(root = document) {
  $$('img[data-placeholder]', root).forEach((img) => {
    img.addEventListener('error', () => {
      if (img.src !== img.dataset.placeholder) {
        img.src = img.dataset.placeholder;
      }
    });
  });
}

function getHashtag() {
  const raw = validText(state.data?.couple?.hashtag, '');
  if (!raw) return '';
  return raw.startsWith('#') ? raw : `#${raw.replace(/\s+/g, '')}`;
}

function getCoupleLabel() {
  return `${state.groomName} & ${state.brideName}`;
}

function calendarUrl(session) {
  const start = parseDate(session.date, session.startTime);
  const end = parseDate(session.date, session.endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  if (end <= start) end.setDate(end.getDate() + 1);
  const utc = (date) => `${date.toISOString().replace(/[-:]/g, '').split('.')[0]}Z`;
  const venue = session.venue || {};
  const location = [validText(venue.name, ''), validText(venue.fullAddress, '')].filter(Boolean).join(', ');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${validText(session.name, 'Acara')} - ${state.coupleLabel}`,
    dates: `${utc(start)}/${utc(end)}`,
    details: `Undangan pernikahan ${state.coupleLabel}. ${validText(session.name, 'Acara')}.`,
    location
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function mapsUrl(session) {
  const venue = session.venue || {};
  const direct = validText(venue.googleMapsUrl, '');
  if (direct) return direct;
  const coordinates = venue.coordinates || {};
  const latitude = Number(coordinates.latitude);
  const longitude = Number(coordinates.longitude);
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
  }
  const name = validText(venue.name, '');
  const address = validText(venue.fullAddress, '');
  const query = [name, address].filter(Boolean).join(', ');
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : '';
}

function resolveGuestName() {
  const key = validText(state.data?.guestParameter?.queryParamKey, 'to');
  const fallback = validText(state.data?.guestParameter?.defaultGuestName, 'Tamu Undangan');
  try {
    const raw = new URLSearchParams(window.location.search).get(key);
    return raw && raw.trim() ? raw.trim().slice(0, 80) : fallback;
  } catch (error) {
    return fallback;
  }
}

async function loadJson(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Gagal memuat ${url} (${response.status})`);
  return response.json();
}

function renderAll() {
  const data = state.data;
  state.groomName = personName(state.groom, 'Mempelai Pria');
  state.brideName = personName(state.bride, 'Mempelai Wanita');
  state.coupleLabel = getCoupleLabel();

  const sessions = Array.isArray(data.events?.sessions) ? data.events.sessions : [];
  const dateLabel = sessions[0] ? eventDateLabel(sessions[0]) : 'The Wedding Celebration';

  document.title = `${state.coupleLabel} | Wedding Invitation`;

  renderCover(dateLabel);
  renderHero(dateLabel);
  renderQuote();
  renderCouple();
  renderEvents(sessions);
  renderStory();
  renderGallery();
  renderDressCode();
  renderGift();
  renderRsvp();
  renderFooter();
  syncDockLinks();
  state.music = setupMusic(resolveActiveMusic());
}

function resolveActiveMusic() {
  const musicId = Number(state.data.musicBackgroundId) || 1;
  const musicList = Array.isArray(state.musicLibrary?.backgroundMusic) ? state.musicLibrary.backgroundMusic : [];
  return musicList.find((item) => Number(item?.id) === musicId) || null;
}

function syncDockLinks() {
  $$('.dock__link').forEach((link) => {
    const target = $(link.getAttribute('href'));
    if (target && target.hidden) link.hidden = true;
  });
}

function renderCover(dateLabel) {
  $('#coverNames').innerHTML = `${esc(state.groomName)}<span class="amp">&amp;</span>${esc(state.brideName)}`;
  $('#coverDate').textContent = dateLabel;
  $('#guestName').textContent = state.guest;
}

function renderHero(dateLabel) {
  $('#heroNames').innerHTML = `<span>${esc(state.groomName)}</span><span class="amp">&amp;</span><span>${esc(state.brideName)}</span>`;
  $('#heroDate').textContent = dateLabel;

  const hashtag = getHashtag();
  const heroHashtag = $('#heroHashtag');
  if (hashtag) {
    heroHashtag.textContent = hashtag;
    heroHashtag.hidden = false;
  }
}

function renderQuote() {
  const section = $('#quote');
  const quote = state.data.openingQuote || {};
  const text = validText(quote.text, '');
  const source = validText(quote.source, '');

  if (!text) {
    section.hidden = true;
    return;
  }

  $('#quoteContent').innerHTML = `
    <figure class="quote__card reveal">
      <span class="quote__mark" aria-hidden="true">&ldquo;</span>
      <blockquote class="quote__text">${esc(text)}</blockquote>
      ${source ? `<figcaption class="quote__source">${esc(source)}</figcaption>` : ''}
    </figure>`;
}

function renderCouple() {
  const grid = $('#coupleGrid');
  const groomCard = renderPerson(state.groom, roleLabelForPerson(state.groom, 'Mempelai Pria'));
  const brideCard = renderPerson(state.bride, roleLabelForPerson(state.bride, 'Mempelai Wanita'));
  grid.innerHTML = `${groomCard}<div class="couple__amp reveal" aria-hidden="true">&amp;</div>${brideCard}`;
  bindImageFallbacks(grid);

  const hashtag = getHashtag();
  const hashtagEl = $('#coupleHashtag');
  if (hashtag) {
    hashtagEl.textContent = hashtag;
    hashtagEl.hidden = false;
  }
}

function renderPerson(person, roleLabel) {
  if (!person) return '';
  const name = personName(person, roleLabel);
  const full = validText(person.fullNameWithTitle, '');
  const showFull = full && full !== name;
  const birthOrder = person.birthOrder || {};
  const orderNumber = Number(birthOrder.orderNumber);
  const orderFallback = Number.isFinite(orderNumber) && orderNumber > 0
    ? `${String(person.role).toLowerCase() === 'bride' ? 'Putri' : 'Putra'} ke-${orderNumber}`
    : '';
  const order = validText(birthOrder.label, '') || orderFallback;
  const photo = person.profilePhoto || {};
  const photoSrc = validText(photo.url, '');
  const alt = validText(photo.alt, `Foto ${name}`);
  const fallback = placeholderImage(name);
  const parents = person.parents || {};
  const intro = validText(parents.introPhrase, '');
  const pair = [parentName(parents.father), parentName(parents.mother)].filter(Boolean).join(' & ');
  const family = (Array.isArray(person.familyOthers) ? person.familyOthers : [])
    .map((member) => {
      const memberName = validText(member?.familyName, '');
      const category = validText(member?.familyCategory, '');
      return memberName ? `<p class="person__family">${category ? `${esc(category)}: ` : ''}${esc(memberName)}</p>` : '';
    })
    .join('');

  return `
    <article class="person reveal">
      <div class="person__photo">
        <img src="${esc(photoSrc || fallback)}" data-placeholder="${esc(fallback)}" alt="${esc(alt)}" loading="lazy">
      </div>
      <p class="person__role">${esc(roleLabel)}</p>
      <h3 class="person__name">${esc(name)}</h3>
      ${showFull ? `<p class="person__full">${esc(full)}</p>` : ''}
      ${order ? `<p class="person__order">${esc(order)}</p>` : ''}
      ${pair ? `<p class="person__parents">${intro ? `${esc(intro)}<br>` : ''}${esc(pair)}</p>` : ''}
      ${family}
    </article>`;
}

function renderEvents(sessions) {
  const section = $('#events');
  if (!sessions.length) {
    section.hidden = true;
    $('#countdown').hidden = true;
    return;
  }

  const timezone = validText(state.data.events?.timezone, '');
  $('#eventsTimezone').textContent = timezone ? `Waktu ${timezone}` : '';

  const grid = $('#eventsGrid');
  grid.innerHTML = sessions.map((session) => {
    const venue = session.venue || {};
    const venueName = validText(venue.name, '');
    const address = validText(venue.fullAddress, '');
    const maps = mapsUrl(session);
    const calendar = calendarUrl(session);
    const name = validText(session.name, 'Acara');
    const time = [validText(session.startTime, ''), validText(session.endTime, '')].filter(Boolean).join(' - ');
    const timeLabel = time ? `${time}${timezone ? ` ${timezone}` : ''}` : '';

    return `
      <article class="event-card reveal">
        <p class="event-card__date">${esc(eventDateLabel(session))}</p>
        <h3>${esc(name)}</h3>
        ${timeLabel ? `<p class="event-card__time">${esc(timeLabel)}</p>` : ''}
        <div class="event-card__venue">
          ${venueName ? `<p class="event-card__venue-name">${esc(venueName)}</p>` : ''}
          ${address ? `<p class="event-card__venue-address">${esc(address)}</p>` : ''}
        </div>
        <div class="event-card__actions">
          ${maps ? `<a class="btn btn--small btn--solid" href="${esc(maps)}" target="_blank" rel="noopener">Lihat Lokasi</a>` : ''}
          ${calendar ? `<a class="btn btn--small btn--ghost" href="${esc(calendar)}" target="_blank" rel="noopener">Simpan Tanggal</a>` : ''}
        </div>
      </article>`;
  }).join('');

  startCountdown(sessions);
}

function startCountdown(sessions) {
  const el = $('#countdown');
  if (!el) return;
  if (state.countdownTimer) {
    clearInterval(state.countdownTimer);
    state.countdownTimer = null;
  }

  const session = sessions[0];
  if (!session) {
    el.hidden = true;
    return;
  }

  const target = parseDate(session.date, session.startTime);
  if (Number.isNaN(target.getTime())) {
    el.hidden = true;
    return;
  }

  el.hidden = false;
  el.innerHTML = `
    <div class="countdown__item"><div class="countdown__num" id="cdDays">00</div><div class="countdown__label">Hari</div></div>
    <div class="countdown__item"><div class="countdown__num" id="cdHours">00</div><div class="countdown__label">Jam</div></div>
    <div class="countdown__item"><div class="countdown__num" id="cdMinutes">00</div><div class="countdown__label">Menit</div></div>
    <div class="countdown__item"><div class="countdown__num" id="cdSeconds">00</div><div class="countdown__label">Detik</div></div>`;

  const tick = () => {
    const diff = target.getTime() - Date.now();
    if (diff <= 0) {
      clearInterval(state.countdownTimer);
      state.countdownTimer = null;
      el.innerHTML = '<p class="countdown__done">Acara telah berlangsung. Terima kasih atas doa dan restu Anda.</p>';
      return;
    }
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor(diff / 3600000) % 24;
    const minutes = Math.floor(diff / 60000) % 60;
    const seconds = Math.floor(diff / 1000) % 60;
    $('#cdDays').textContent = String(days).padStart(2, '0');
    $('#cdHours').textContent = String(hours).padStart(2, '0');
    $('#cdMinutes').textContent = String(minutes).padStart(2, '0');
    $('#cdSeconds').textContent = String(seconds).padStart(2, '0');
  };

  tick();
  state.countdownTimer = setInterval(tick, 1000);
}

function renderStory() {
  const section = $('#story');
  const items = (Array.isArray(state.data.loveStory) ? state.data.loveStory : []).filter((item) => {
    return validText(item?.title, '') || validText(item?.story, '');
  });

  if (!items.length) {
    section.hidden = true;
    return;
  }

  $('#storyTimeline').innerHTML = items.map((item) => {
    const year = validText(item.year, '');
    const phase = validText(item.phase, '');
    const title = validText(item.title, '');
    const story = validText(item.story, '');
    return `
      <article class="timeline__item reveal">
        <span class="timeline__dot" aria-hidden="true"></span>
        <div class="timeline__card">
          ${year ? `<span class="timeline__year">${esc(year)}</span>` : ''}
          ${phase ? `<p class="timeline__phase">${esc(phase)}</p>` : ''}
          ${title ? `<h3>${esc(title)}</h3>` : ''}
          ${story ? `<p>${esc(story)}</p>` : ''}
        </div>
      </article>`;
  }).join('');
}

function renderGallery() {
  const section = $('#gallery');
  const photos = Array.isArray(state.data.media?.photoGallery) ? state.data.media.photoGallery : [];

  if (!photos.length) {
    section.hidden = true;
    return;
  }

  state.gallery = photos.map((photo, index) => {
    const caption = validText(photo?.caption, `Foto ${index + 1}`);
    return {
      src: validText(photo?.url, ''),
      caption,
      placeholder: placeholderImage(caption, 800, 1000)
    };
  });

  const grid = $('#galleryGrid');
  grid.innerHTML = state.gallery.map((item, index) => `
    <button class="gallery__item reveal" type="button" data-index="${index}" aria-label="Lihat foto: ${esc(item.caption)}">
      <img src="${esc(item.src || item.placeholder)}" data-placeholder="${esc(item.placeholder)}" alt="${esc(item.caption)}" loading="lazy">
      <span class="gallery__caption">${esc(item.caption)}</span>
    </button>`).join('');

  bindImageFallbacks(grid);
  $$('.gallery__item', grid).forEach((button) => {
    button.addEventListener('click', () => openLightbox(Number(button.dataset.index)));
  });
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

function renderDressCode() {
  const section = $('#dresscode');
  const dressCodeId = Number(state.data.themeCodeId) || 2;
  const dressCodeList = Array.isArray(state.theme?.themeCode) ? state.theme.themeCode : [];
  const dressCode = dressCodeList.find((item) => Number(item?.id) === dressCodeId) || {};
  const palette = (Array.isArray(dressCode.colorPalette) ? dressCode.colorPalette : [])
    .map((color) => String(color).trim())
    .filter((color) => /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color));

  applyDressCodeTheme(palette);

  if (!state.data.dressCodeSection?.show) {
    section.hidden = true;
    return;
  }

  const theme = validText(dressCode.theme, '');
  const description = validText(dressCode.description, '');

  if (!theme && !description && !palette.length) {
    section.hidden = true;
    return;
  }

  $('#dressCodeContent').innerHTML = `
    <div class="reveal">
      ${theme ? `<h3 class="dresscode__theme">${esc(theme)}</h3>` : ''}
      ${description ? `<p class="dresscode__desc">${esc(description)}</p>` : ''}
      ${palette.length ? `<div class="palette">${palette.map((color) => `
        <div class="swatch">
          <span class="swatch__color" style="background:${esc(color)}"></span>
          <span class="swatch__code">${esc(color)}</span>
        </div>`).join('')}</div>` : ''}
    </div>`;
}

function renderGift() {
  const section = $('#gift');
  const gift = state.data.digitalGift || {};
  const accounts = (Array.isArray(gift.accounts) ? gift.accounts : []).filter((account) => {
    return validText(account?.accountNumber, '');
  });
  const physical = gift.physicalGiftAddress || {};
  const physicalEnabled = physical.enabled && (
    validText(physical.recipientName, '') ||
    validText(physical.fullAddress, '')
  );

  if (!accounts.length && !physicalEnabled) {
    section.hidden = true;
    return;
  }

  const accountCards = accounts.map((account) => {
    const typeLabel = String(account.type).toLowerCase() === 'ewallet' ? 'E-Wallet' : 'Transfer Bank';
    const provider = validText(account.provider, typeLabel);
    const number = validText(account.accountNumber, '');
    const holder = validText(account.accountHolder, '');
    return `
      <article class="gift-card reveal">
        <p class="gift-card__type">${esc(typeLabel)}</p>
        <h3>${esc(provider)}</h3>
        <p class="gift-card__number">${esc(number)}</p>
        ${holder ? `<p class="gift-card__holder">a.n. ${esc(holder)}</p>` : ''}
        <button class="copy-btn" type="button" data-copy="${esc(number)}">Salin Nomor</button>
      </article>`;
  }).join('');

  let physicalCard = '';
  if (physicalEnabled) {
    const recipient = validText(physical.recipientName, '');
    const phone = validText(physical.phoneNumber, '');
    const address = validText(physical.fullAddress, '');
    const copyValue = [recipient, phone, address].filter(Boolean).join(', ');
    physicalCard = `
      <article class="gift-address reveal">
        <h3>Kirim Hadiah Fisik</h3>
        ${recipient ? `<p class="gift-address__name">${esc(recipient)}</p>` : ''}
        ${phone ? `<p class="gift-address__phone">${esc(phone)}</p>` : ''}
        ${address ? `<p>${esc(address)}</p>` : ''}
        ${copyValue ? `<button class="copy-btn" type="button" data-copy="${esc(copyValue)}">Salin Alamat</button>` : ''}
      </article>`;
  }

  $('#giftContent').innerHTML = accountCards + physicalCard;
}

function renderRsvp() {
  const section = $('#rsvp');
  const rsvp = state.data.rsvpAndWishes?.rsvp || {};

  if (rsvp.enabled === false) {
    section.hidden = true;
    return;
  }

  const options = Array.isArray(rsvp.attendanceOptions) && rsvp.attendanceOptions.length
    ? rsvp.attendanceOptions.map((option) => String(option))
    : ['Hadir', 'Tidak Hadir', 'Masih Ragu'];
  state.attendanceOptions = options;

  const minGuests = 1;
  const maxGuests = Math.max(minGuests, Number(rsvp.maxGuestsPerInvitation) || minGuests);

  $('#rsvpFormWrap').innerHTML = `
    <form class="rsvp__form" id="rsvpForm" novalidate>
      <div class="field">
        <label for="rsvpName">Nama</label>
        <input id="rsvpName" name="name" type="text" value="${esc(state.guest)}" required maxlength="60" autocomplete="name" disabled>
      </div>
      <div class="field">
        <label for="rsvpAttendance">Kehadiran</label>
        <select id="rsvpAttendance" name="attendance" required>
          ${options.map((option) => `<option value="${esc(option)}">${esc(option)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label for="rsvpGuests">Jumlah Tamu</label>
        <input id="rsvpGuests" name="guests" type="number" min="${minGuests}" max="${maxGuests}" step="1" value="${minGuests}" required>
      </div>
      <div class="field">
        <label for="rsvpMessage">Ucapan &amp; Doa</label>
        <textarea id="rsvpMessage" name="message" rows="4" required maxlength="500" placeholder="Tulis ucapan dan doa terbaik..."></textarea>
        <span class="field__hint"><span id="messageCount">0</span>/500</span>
      </div>
      <button class="btn btn--solid" type="submit"${state.wishesEnabled ? '' : ' disabled'}>Kirim Ucapan</button>
      <p class="rsvp__note" id="rsvpDeadline"></p>
    </form>`;

  const form = $('#rsvpForm');
  const nameInput = $('#rsvpName');
  const messageInput = $('#rsvpMessage');
  const messageCount = $('#messageCount');
  const deadlineEl = $('#rsvpDeadline');
  const deadline = validText(rsvp.deadline, '');

  nameInput.value = state.guest;

  if (deadlineEl) {
    if (!state.wishesEnabled) {
      deadlineEl.textContent = 'Pengiriman ucapan saat ini ditutup.';
    } else if (deadline) {
      const deadlineDate = parseDate(deadline);
      const closed = !Number.isNaN(deadlineDate.getTime()) && Date.now() > deadlineDate.getTime() + 86399999;
      deadlineEl.textContent = closed
        ? 'Batas konfirmasi telah berakhir. Anda tetap dapat mengirim ucapan dan doa.'
        : `Mohon konfirmasi kehadiran sebelum ${formatDate(deadline)}.`;
    } else {
      deadlineEl.textContent = '';
    }
  }

  const updateCount = () => {
    messageCount.textContent = String(messageInput.value.length);
  };

  messageInput.addEventListener('input', updateCount);
  updateCount();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!state.wishesEnabled) {
      toast('Pengiriman ucapan saat ini ditutup.', true);
      return;
    }
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const name = nameInput.value.trim();
    const attendance = $('#rsvpAttendance').value;
    const guests = Math.min(maxGuests, Math.max(minGuests, Math.round(Number($('#rsvpGuests').value)) || minGuests));
    const message = messageInput.value.trim();

    if (!name || !message) {
      toast('Mohon lengkapi nama dan ucapan.', true);
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = 'Mengirim...';

    try {
      const response = await fetch('/api/wishes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName: name.slice(0, 60),
          attendance,
          numberOfAttendance: guests,
          message: message.slice(0, 500)
        })
      });

      if (!response.ok) {
        let errorMessage = '';
        try {
          const errorBody = await response.json();
          errorMessage = validText(errorBody?.error, '');
        } catch (error) {
          errorMessage = '';
        }
        throw new Error(errorMessage || 'Gagal menyimpan ucapan.');
      }

      const body = await response.json();
      const wish = normalizeWish(body?.wish);
      if (!wish) throw new Error('Respons server tidak valid.');

      state.wishes.unshift(wish);
      state.wishes.sort((a, b) => b.id - a.id);
      renderWishes();
      form.reset();
      nameInput.value = state.guest;
      updateCount();
      toast('Terima kasih atas ucapan dan doanya.');
    } catch (error) {
      const text = error instanceof TypeError
        ? 'Gagal menyimpan ucapan. Periksa koneksi internet Anda.'
        : error.message;
      toast(text, true);
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Kirim Ucapan';
    }
  });

  renderWishes();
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
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function renderWishes() {
  const list = $('#wishesList');
  const summary = $('#wishesSummary');
  if (!list || !summary) return;

  const attending = state.wishes
    .filter((wish) => attendanceClass(wish.attendance) === 'is-attend')
    .reduce((total, wish) => total + (Number(wish.guests) || 1), 0);

  summary.textContent = `${attending} Hadir`;

  if (!state.wishes.length) {
    list.innerHTML = '<p class="wishes__empty">Belum ada ucapan. Jadilah yang pertama.</p>';
    return;
  }

  list.innerHTML = state.wishes.slice(0, 8).map((wish) => `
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
    </article>`).join('');
}

function renderFooter() {
  $('#footerNames').textContent = state.coupleLabel;
  const hashtag = getHashtag();
  const hashtagEl = $('#footerHashtag');
  if (hashtag) {
    hashtagEl.textContent = hashtag;
    hashtagEl.hidden = false;
  }
}

function setupMusic(info) {
  const audio = $('#audio');
  const button = $('#musicToggle');
  if (!info || !audio || !button) return null;

  const audioUrl = validText(info.audioUrl, '');
  if (!audioUrl) return null;

  audio.src = audioUrl;
  audio.loop = info.loop !== false;
  audio.preload = 'none';

  const title = validText(info.title, 'Musik');
  const artist = validText(info.artist, '');
  const label = artist ? `${title} - ${artist}` : title;

  button.hidden = false;
  button.title = label;
  button.setAttribute('aria-label', `Putar musik: ${label}`);

  const syncState = () => {
    const playing = !audio.paused;
    button.classList.toggle('is-playing', playing);
    button.setAttribute('aria-pressed', String(playing));
  };

  audio.addEventListener('play', syncState);
  audio.addEventListener('pause', syncState);
  audio.addEventListener('error', () => {
    button.classList.add('is-unavailable');
    button.title = 'Musik tidak tersedia';
  });

  button.addEventListener('click', async () => {
    if (audio.error) {
      toast('Musik tidak tersedia.', true);
      return;
    }
    try {
      if (audio.paused) {
        await audio.play();
        toast(`Memutar: ${label}`);
      } else {
        audio.pause();
      }
    } catch (error) {
      toast('Musik tidak dapat diputar.', true);
    }
  });

  return { audio, info, autoplay: info.autoplay === true, label };
}

function setupObservers() {
  if (!('IntersectionObserver' in window)) {
    $$('.reveal').forEach((el) => el.classList.add('in-view'));
    return;
  }

  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('in-view');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

  $$('.reveal').forEach((el) => revealObserver.observe(el));

  const links = $$('.dock__link');
  const navObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      links.forEach((link) => {
        link.classList.toggle('is-active', link.getAttribute('href') === `#${entry.target.id}`);
      });
    });
  }, { rootMargin: '-42% 0px -52% 0px', threshold: 0 });

  $$('main section[id]').forEach((section) => navObserver.observe(section));
}

function openInvitation() {
  if (!state.rendered) return;
  const cover = $('#cover');
  cover.classList.add('is-open');
  cover.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('is-locked');
  $('#dock').hidden = false;
  setupObservers();
  window.scrollTo({ top: 0, behavior: 'auto' });

  if (state.music?.autoplay) {
    state.music.audio.play().catch(() => {});
  }

  window.setTimeout(() => {
    cover.style.display = 'none';
  }, 900);
}

function openLightbox(index) {
  if (!state.gallery.length) return;
  state.lightboxIndex = index;
  state.lastFocus = document.activeElement;
  updateLightbox();
  const lightbox = $('#lightbox');
  lightbox.classList.add('is-open');
  lightbox.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  $('#lightboxClose').focus();
}

function updateLightbox() {
  const item = state.gallery[state.lightboxIndex];
  if (!item) return;
  const image = $('#lightboxImg');
  image.onerror = () => {
    image.onerror = null;
    image.src = item.placeholder;
  };
  image.src = item.src || item.placeholder;
  image.alt = item.caption;
  $('#lightboxCaption').textContent = item.caption;
}

function moveLightbox(direction) {
  if (!state.gallery.length) return;
  state.lightboxIndex = (state.lightboxIndex + direction + state.gallery.length) % state.gallery.length;
  updateLightbox();
}

function closeLightbox() {
  const lightbox = $('#lightbox');
  if (!lightbox.classList.contains('is-open')) return;
  lightbox.classList.remove('is-open');
  lightbox.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  if (state.lastFocus && typeof state.lastFocus.focus === 'function') {
    state.lastFocus.focus();
  }
}

let toastTimer = null;

function toast(message, isError = false) {
  const element = $('#toast');
  if (!element) return;
  element.textContent = message;
  element.classList.toggle('is-error', isError);
  element.classList.add('is-open');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    element.classList.remove('is-open');
  }, 2600);
}

async function copyText(text, button) {
  if (!text) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const helper = document.createElement('textarea');
      helper.value = text;
      helper.style.position = 'fixed';
      helper.style.opacity = '0';
      document.body.appendChild(helper);
      helper.select();
      document.execCommand('copy');
      helper.remove();
    }
    toast('Berhasil disalin.');
    if (button) {
      const original = button.textContent;
      button.textContent = 'Tersalin';
      window.setTimeout(() => {
        button.textContent = original;
      }, 1600);
    }
  } catch (error) {
    toast('Gagal menyalin.', true);
  }
}

function bindStaticEvents() {
  $('#openInvitation').addEventListener('click', openInvitation);

  $('#lightboxClose').addEventListener('click', closeLightbox);
  $('#lightboxPrev').addEventListener('click', () => moveLightbox(-1));
  $('#lightboxNext').addEventListener('click', () => moveLightbox(1));
  $('#lightbox').addEventListener('click', (event) => {
    if (event.target.id === 'lightbox') closeLightbox();
  });

  document.addEventListener('keydown', (event) => {
    if (!$('#lightbox').classList.contains('is-open')) return;
    if (event.key === 'Escape') closeLightbox();
    if (event.key === 'ArrowLeft') moveLightbox(-1);
    if (event.key === 'ArrowRight') moveLightbox(1);
  });

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-copy]');
    if (!button) return;
    copyText(button.dataset.copy, button);
  });
}

function showLoadError(error) {
  console.error(error);
  document.body.classList.remove('is-locked');
  const cover = $('#cover');
  cover.innerHTML = `
    <div class="cover__content">
      <p class="cover__eyebrow">Undangan Pernikahan</p>
      <div class="cover__error">
        <h2>Data undangan gagal dimuat</h2>
        <p>Jalankan folder ini melalui server lokal agar file JSON di folder <strong>data</strong> dapat diakses.</p>
        <code>python3 server.py</code>
        <p>Lalu buka <strong>http://localhost:14045</strong> di browser.</p>
      </div>
    </div>`;
}

async function init() {
  bindStaticEvents();
  try {
    const [both, bride, groom, wishData, theme, musicLibrary] = await Promise.all([
      loadJson(DATA_URLS.both),
      loadJson(DATA_URLS.bride),
      loadJson(DATA_URLS.groom),
      loadJson(DATA_URLS.wish).catch(() => null),
      loadJson(DATA_URLS.theme).catch(() => null),
      loadJson(DATA_URLS.music).catch(() => null)
    ]);
    state.data = both;
    state.bride = bride;
    state.musicLibrary = musicLibrary;
    state.groom = groom;
    state.theme = theme;
    state.wishes = parseWishes(wishData);
    state.wishesEnabled = both?.guestWishes?.enabled !== false;
    state.guest = resolveGuestName();
    renderAll();
    state.rendered = true;
    $('#coverContent').classList.remove('is-loading');
    const button = $('#openInvitation');
    button.disabled = false;
    button.textContent = 'Buka Undangan';
  } catch (error) {
    showLoadError(error);
  }
}

init();
