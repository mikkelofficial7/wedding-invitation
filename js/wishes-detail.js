'use strict';

/*
 * Standalone "Ucapan & Doa" detail page. Reached from the main invitation's
 * "Lihat semua ucapan" button (shown only when guestWishes.showDetailPage is
 * true). Lists every wish, not just the top preview. Pure helpers come from
 * shared.js.
 */

const DATA_URLS = {
  both: 'data/both.json',
  bride: 'data/bride.json',
  groom: 'data/grooms.json',
  theme: 'data/theme.json',
  wish: '/api/wishes'
};

const byId = (id) => document.getElementById(id);

function getHashtag(both) {
  const raw = validText(both?.couple?.hashtag, '');
  if (!raw) return '';
  return raw.startsWith('#') ? raw : `#${raw.replace(/\s+/g, '')}`;
}

function renderFooter(coupleLabel, hashtag) {
  const namesEl = byId('footerNames');
  if (namesEl) namesEl.textContent = coupleLabel;
  const hashtagEl = byId('footerHashtag');
  if (hashtagEl && hashtag) {
    hashtagEl.textContent = hashtag;
    hashtagEl.hidden = false;
  }
}

function renderAllWishes(wishes) {
  const list = byId('wishesAllList');
  const countEl = byId('wishesPageCount');
  const attendingEl = byId('wishesPageAttending');
  if (!list) return;

  const attending = wishes
    .filter((wish) => attendanceClass(wish.attendance) === 'is-attend')
    .reduce((total, wish) => total + (Number(wish.guests) || 1), 0);

  if (countEl) countEl.textContent = String(wishes.length);
  if (attendingEl) attendingEl.textContent = `${attending} Hadir`;

  if (!wishes.length) {
    list.innerHTML = '<p class="wishes__empty">Belum ada ucapan. Jadilah yang pertama.</p>';
    return;
  }

  list.innerHTML = wishes.map(wishCardMarkup).join('');
}

function syncBackLink() {
  const back = byId('wishesBack');
  if (!back) return;
  const query = new URLSearchParams(window.location.search).toString();
  if (query) back.href = `index.html?${query}`;
}

async function init() {
  syncBackLink();
  try {
    const [both, bride, groom, theme, wishData] = await Promise.all([
      loadJson(DATA_URLS.both),
      loadJson(DATA_URLS.bride),
      loadJson(DATA_URLS.groom),
      loadJson(DATA_URLS.theme).catch(() => null),
      loadJson(DATA_URLS.wish).catch(() => null)
    ]);

    applyDressCodeTheme(resolveThemePalette(both, theme));

    const groomName = personName(groom, 'Mempelai Pria');
    const brideName = personName(bride, 'Mempelai Wanita');
    const coupleLabel = `${groomName} & ${brideName}`;
    document.title = `Ucapan & Doa | ${coupleLabel}`;

    renderFooter(coupleLabel, getHashtag(both));
    renderAllWishes(parseWishes(wishData));
  } catch (error) {
    const list = byId('wishesAllList');
    if (list) {
      list.innerHTML = '<p class="wishes__empty">Gagal memuat ucapan. Coba muat ulang halaman.</p>';
    }
  }
}

init();
