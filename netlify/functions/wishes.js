'use strict';

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const WISHES_KEY = 'wedding:wishes';
const COUNTER_KEY = 'wedding:wishes:next_id';

async function redis(command) {
  const response = await fetch(UPSTASH_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${UPSTASH_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(command)
  });
  const data = await response.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

function cleanWish(payload) {
  const guestName = String(payload.guestName ?? '').trim();
  const attendance = String(payload.attendance ?? '').trim();
  const message = String(payload.message ?? '').trim();
  let guests = Number.parseInt(payload.numberOfAttendance, 10);
  if (!Number.isFinite(guests)) guests = 1;

  if (!guestName) throw new Error('Nama wajib diisi.');
  if (!attendance) throw new Error('Kehadiran wajib dipilih.');
  if (!message) throw new Error('Ucapan wajib diisi.');
  if (guestName.length > 60) throw new Error('Nama terlalu panjang.');
  if (attendance.length > 40) throw new Error('Kehadiran tidak valid.');
  if (message.length > 500) throw new Error('Ucapan terlalu panjang.');

  guests = Math.max(1, Math.min(guests, 10));
  return { guestName, attendance, guests, message };
}

function formatTimestamp() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type)?.value ?? '00';
  return `${get('day')}-${get('month')}-${get('year')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

function respond(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body)
  };
}

exports.handler = async (event) => {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) {
    return respond(500, { error: 'Konfigurasi server belum lengkap.' });
  }

  if (event.httpMethod === 'GET') {
    try {
      const raw = await redis(['LRANGE', WISHES_KEY, '0', '-1']);
      const wishes = (raw || []).map((item) => JSON.parse(item));
      return respond(200, { guestWishes: { enabled: true, initialWishes: wishes } });
    } catch (error) {
      return respond(500, { error: 'Gagal membaca data ucapan.' });
    }
  }

  if (event.httpMethod === 'POST') {
    let payload;
    try {
      payload = JSON.parse(event.body || '{}');
    } catch (error) {
      return respond(400, { error: 'Format data tidak valid.' });
    }

    let wishInput;
    try {
      wishInput = cleanWish(payload);
    } catch (error) {
      return respond(400, { error: error.message });
    }

    try {
      const id = await redis(['INCR', COUNTER_KEY]);
      const wish = {
        id,
        guestName: wishInput.guestName,
        attendance: wishInput.attendance,
        numberOfAttendance: wishInput.guests,
        message: wishInput.message,
        createdAt: formatTimestamp()
      };
      await redis(['RPUSH', WISHES_KEY, JSON.stringify(wish)]);
      return respond(201, { wish });
    } catch (error) {
      return respond(500, { error: 'Gagal menyimpan ucapan.' });
    }
  }

  return respond(405, { error: 'Method not allowed.' });
};
