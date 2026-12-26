# Digital Wedding Invitation Data & Assets

Served in [digi-wedding-invite.netlify.app](hdigi-wedding-invite.netlify.app)

A structured JSON dataset and visual asset package for a digital wedding invitation, featuring customizable bride/groom profiles, multi-session event schedules, 10 curated dress code palettes, digital gift registries, and dynamic guest URL parameters.

---

## 📁 Project Structure

```text
├── grooms.json          # Groom profile, birth order, and parents' details
├── bride.json           # Bride profile, birth order, and parents' details
├── both.json            # Shared couple info, events, dress codes, gifts, media & RSVP
├── assets/
│   ├── groom.jpg        # Groom portrait (Kevin Jonathan Tanuwijaya)
│   ├── bride.jpg        # Bride portrait (Clarissa Angelica Susanto)
│   └── gallery/
│       ├── prewed-1.jpg # Prewedding gallery photo 1 (Traditional courtyard)
│       ├── prewed-2.jpg # Prewedding gallery photo 2 (Golden hour outdoor)
│       └── prewed-3.jpg # Prewedding gallery photo 3 (Peranakan indoor)
└── README.md            # Project documentation
```

---

## 🗂️ JSON Schema Overview

### 1. `grooms.json` & `bride.json`
Contains individual profile metadata for each partner:
* **`role`**: `"groom"` or `"bride"`.
* **`fullNameWithTitle`**: Full legal name including academic or religious titles.
* **`nickname`**: Display name used across UI headers and stories.
* **`birthOrder`**: Numeric order (`orderNumber`) and Indonesian ordinal label (`label`, e.g., `"Putra Pertama"`, `"Putri Kedua"`).
* **`profilePhoto`**: Image `url` and accessible `alt` text.
* **`parents`**:
  * `introPhrase`: Introductory family text (e.g., `"Putra pertama dari pasangan"`).
  * `father` & `mother`: Full names with titles, `isDeceased` boolean flag, and `deceasedPrefix` (`"Alm."` / `"Almh."`).

---

### 2. `both.json`
Contains shared wedding configuration and event data:

| Key | Type | Description |
| :--- | :--- | :--- |
| `couple` | `Object` | Wedding hashtag (`#KevinClarissaForeverAsOne`). |
| `dressCodeId` | `Number` | Active theme ID referencing an item in `theme.json`'s `dressCode` array (currently `2`). |
| `musicBackgroundId` | `Number` | Active track ID referencing an item in `music.json`'s `backgroundMusic` array (currently `1`). |
| `guestParameter` | `Object` | URL query parameter configuration (`queryParamKey`: `"to"`) and fallback guest name (`"Tamu Undangan"`). |
| `openingQuote` | `Object` | Opening scripture/quote `text` and `source` (`Matius 19:6`). |
| `loveStory` | `Array<Object>` | Chronological relationship milestones with `phase`, `year` (`MM - YYYY`), `title`, and `story`. |
| `events` | `Object` | `timezone` (`WIB`/`WITA`/`WIT`) and `sessions` (`akad`, `resepsi`, `adat`) with dates, times, venue addresses, Google Maps links, and `latitude`/`longitude` coordinates. |
| `digitalGift` | `Object` | Bank/e-wallet transfer accounts (`accounts`) and optional `physicalGiftAddress` delivery details. |
| `media` | `Object` | `photoGallery` array. |
| `guestWishes` | `Object` | `enabled` toggle — when `false`, the RSVP wish form still renders but its submit button stays disabled. |
| `rsvpAndWishes` | `Object` | RSVP form toggle, deadline, max guest limit, and attendance options. |

### 3. `music.json`
Library of background music tracks, each with `id`, `audioUrl`, `autoplay`, and `loop`. Set `both.json`'s `musicBackgroundId` to the `id` of the track that should play.

---

## 🎨 Available Dress Code Themes (`dressCodeId`)

Set `dressCodeId` in `both.json` to switch between any of the 10 pre-configured themes:

| ID | Theme Name | Palette Hex Codes |
| :-: | :--- | :--- |
| **1** | Earth Tone & Pastel | `#D8C3A5`, `#A3B18A`, `#EAE7DC`, `#8E8D8A` |
| **2** | **Modern Oriental / Chinese Traditional** *(Active)* | `#8B1E24`, `#D4AF37`, `#C84B31`, `#F5EFE6` |
| **3** | Classic Monochrome & Noir | `#1C1C1E`, `#F8F9FA`, `#4A4E54`, `#C7CCD1` |
| **4** | Garden Botanical & Emerald | `#1B4332`, `#52796F`, `#F4F7F5`, `#E6DEC8` |
| **5** | Royal Navy & Gold | `#102542`, `#C5A059`, `#3A5A8C`, `#F6F5F0` |
| **6** | Sunset Terracotta & Warm Amber | `#B85042`, `#E07A5F`, `#E9C46A`, `#F4EFE6` |
| **7** | Lavender Mist & Lilac | `#9D8189`, `#C8B6FF`, `#D8E2DC`, `#F8F7FF` |
| **8** | Coastal Breeze & Dusty Blue | `#6B9AC4`, `#97B1C4`, `#EDE6D6`, `#F9FBFD` |
| **9** | Burgundy Wine & Blush Rose | `#5E1924`, `#E5B3BB`, `#9A8C98`, `#F7ECEF` |
| **10** | Minimalist Sand & Espresso | `#4A3525`, `#C2A878`, `#D9C7B2`, `#F7F4EF` |

---

## 🔗 Dynamic Guest Name Usage

Personalize the invitation cover for each guest using the `to` query parameter defined in `guestParameter`:

```text
https://your-invitation-domain.com/?to=Budi+Santoso
```

* If `?to=` is present, decode the URL parameter and display the guest's name.
* If `?to=` is omitted or empty, fall back to `guestParameter.defaultGuestName` (`"Tamu Undangan"`).

---

## ☁️ Static Deployment (Netlify)

This project is a static site (HTML/CSS/JS/JSON) and deploys directly to Netlify with no build step. The only backend dependency — RSVP wish submissions — runs as a Netlify Function backed by a [Supabase](https://supabase.com) Postgres table, so no server process (like `server.py`) is needed in production.

1. **Create a `visitor_wishes` table** in your Supabase project with these columns:

   | Column | Type | Notes |
   | :--- | :--- | :--- |
   | `id` | `int8` / identity | primary key, auto-generated |
   | `created_at` | `timestamptz` | default `now()` |
   | `guest_name` | `text` | |
   | `guest_attendance_status` | `text` | |
   | `guest_attendance_number` | `int4` | |
   | `guest_message` | `text` | |

   Add Row Level Security (RLS) policies that allow the `anon` role to `SELECT` and `INSERT` on this table — the function uses the anon public key, so without these policies every request will fail or return empty.
2. **Connect the repo to Netlify** (New site from Git). Netlify reads `netlify.toml`, which:
   * publishes the project root as-is (no build command needed), and
   * deploys `netlify/functions/wishes.js` as a function, redirecting `/api/wishes` to it.
3. **Credentials:** `SUPABASE_URL` and `SUPABASE_ANON_KEY` (the publishable key) are hardcoded as defaults directly in `netlify/functions/wishes.js` — this is safe because the publishable/anon key is meant to be public and is gated entirely by the RLS policies above. No Netlify environment variables are required, but setting `SUPABASE_URL` / `SUPABASE_ANON_KEY` as env vars will override the hardcoded defaults if you ever rotate the key.
4. **Deploy.** The RSVP form will POST to `/api/wishes`, which inserts a row into `visitor_wishes` via Supabase's REST API (PostgREST) and returns the created wish; the page also GETs `/api/wishes` on load to render every wish submitted by any guest, ordered newest-first.

Inserts are real Postgres transactions, so concurrent submissions from multiple guests are handled safely without any race condition.

`server.py` remains available for local development only (`python3 server.py`), using the local `data/wish.json` file as storage — it is not used in the Netlify deployment.

---

## 🚀 Integration Notes

1. **Map Links & Coordinates:** Each session in `events.sessions` includes both a direct `googleMapsUrl` for external navigation and raw `coordinates` (`latitude`, `longitude`) for embedded map widgets (Leaflet, Google Maps JS API, or Mapbox).
2. **Active Theme Lookup:** Resolve the active dress code in your frontend using:
   ```javascript
   const activeDressCode = bothData.dressCode.find(
     (item) => item.id === bothData.dressCodeId
   );
   ```
3. **Media Paths:** Replace placeholder `https://example.com/...` URLs in `grooms.json`, `bride.json`, and `both.json` with your hosted image and MP3 paths.
