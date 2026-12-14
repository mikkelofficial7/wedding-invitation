'use strict';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://vxncliffskprhyppkcbp.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'sb_publishable_el2Y6fcySomwOk34Rb12Yg_yxoPg-Yd';
const TABLE = 'visitor_wishes';

function supabaseHeaders(extra = {}) {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    ...extra
  };
}

function rowToWish(row) {
  return {
    id: row.id,
    guestName: row.guest_name,
    attendance: row.guest_attendance_status,
    numberOfAttendance: row.guest_attendance_number,
    message: row.guest_message,
    createdAt: row.created_at
  };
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

function respond(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body)
  };
}

exports.handler = async (event) => {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return respond(500, { error: 'Konfigurasi server belum lengkap.' });
  }

  const endpoint = `${SUPABASE_URL}/rest/v1/${TABLE}`;

  if (event.httpMethod === 'GET') {
    try {
      const response = await fetch(`${endpoint}?select=*&order=id.desc`, {
        headers: supabaseHeaders()
      });
      if (!response.ok) throw new Error(`Supabase GET gagal (${response.status}).`);
      const rows = await response.json();
      const wishes = (Array.isArray(rows) ? rows : []).map(rowToWish);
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
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: supabaseHeaders({ Prefer: 'return=representation' }),
        body: JSON.stringify([
          {
            guest_name: wishInput.guestName,
            guest_attendance_status: wishInput.attendance,
            guest_attendance_number: wishInput.guests,
            guest_message: wishInput.message
          }
        ])
      });
      if (!response.ok) throw new Error(`Supabase POST gagal (${response.status}).`);
      const rows = await response.json();
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row) throw new Error('Supabase tidak mengembalikan data.');
      return respond(201, { wish: rowToWish(row) });
    } catch (error) {
      return respond(500, { error: 'Gagal menyimpan ucapan.' });
    }
  }

  return respond(405, { error: 'Method not allowed.' });
};
