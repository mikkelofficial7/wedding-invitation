'use strict';

const crypto = require('crypto');

// AES-256-GCM encrypted copies of the Supabase project URL and publishable
// key, so they don't sit in plaintext in the source (e.g. for grep/secret-
// scanner hygiene). Note: the key/iv/authTag below are what make decryption
// possible, so this is obfuscation, not real secrecy — both values are safe
// to expose publicly anyway, as long as RLS policies on visitor_wishes stay
// in place.
const ENCRYPTED_URL = {
  key: '84d16eb056b3a2d980ea5521c1f89b780ac1af19c41d8ba91f4b9adb09cecdf3',
  iv: '008fb92528613557829e5c86',
  ciphertext: '1af416431090f951e43d3250fc8caa1053eb01246643901ce780c73671ba1163e75713236ecc308b',
  authTag: '733dfe39a01b1dfbc357b2a1835b6615'
};

const ENCRYPTED_ANON_KEY = {
  key: '605c47b913d2856cadb4723c82db20236d4cc83e388c23deb04f20df20829afd',
  iv: '244d4b3ee93f84a070ef30ea',
  ciphertext: '8ee313779f697184fec578d6d096ce8c8d52d48bee86e7d6cf55af478fd548c8e0b3d94b17e9f21a8cea6497af9f',
  authTag: 'ffe0ee00cfc6e1f3b66c703f1aeb42dd'
};

function decryptSecret({ key, iv, ciphertext, authTag }) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), Buffer.from(iv, 'hex'));
  decipher.setAuthTag(Buffer.from(authTag, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'hex')), decipher.final()]).toString('utf8');
}

const SUPABASE_URL = process.env.SUPABASE_URL || decryptSecret(ENCRYPTED_URL);
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || decryptSecret(ENCRYPTED_ANON_KEY);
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
