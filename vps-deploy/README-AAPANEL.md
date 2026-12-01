# Panduan Deploy CBT SMAN 1 Batu di VPS (Debian + aaPanel + MySQL)

Folder `vps-deploy/` berisi aplikasi lengkap (Frontend hasil build mode VPS + Backend Express + **MySQL** / fallback JSON + Realtime SSE) tanpa bergantung kuota Firebase/Firestore.

## Isi Folder
- `server.mjs` — Server Express (API `/api/*`, SSE `/api/events`, static `public/`).
- `package.json` — Dependensi produksi (`express`, `mysql2`, `dotenv`).
- `.env.example` — Template koneksi MySQL.
- `public/` — Hasil build frontend (`vite build` dengan `VITE_BACKEND_MODE=vps`).
- `data/` — Penyimpanan JSON (otomatis dimigrasikan ke MySQL saat `.env` MySQL diaktifkan).

## Langkah Deploy di aaPanel

1. **Siapkan MySQL & Node di aaPanel:**
   - **App Store:** install **Nginx**, **MySQL** (MariaDB/MySQL), dan **Node.js version manager** (Node v20/v22 LTS).
   - **Databases -> Add database:** buat database MySQL baru (misal `cbt_sman1batu`), catat **Database name**, **Username**, dan **Password**.

2. **Upload folder `vps-deploy` ke `/www/wwwroot/ujian.sman1batu.sch.id`:**
   - Upload `server.mjs`, `package.json`, `.env.example`, dan folder `public/`.

3. **Buat file `.env` di `/www/wwwroot/ujian.sman1batu.sch.id/.env`:**
   ```env
   PORT=3000
   HOST=0.0.0.0
   MYSQL_HOST=127.0.0.1
   MYSQL_PORT=3306
   MYSQL_USER=cbt_sman1batu
   MYSQL_PASSWORD=password_database_anda
   MYSQL_DATABASE=cbt_sman1batu
   ```
   *(Server otomatis membuat 6 tabel `cbt_exams`, `cbt_students`, `cbt_submissions`, `cbt_admin_accounts`, `cbt_live_sessions`, `cbt_kv` dan otomatis memindahkan semua data lama dari `data/*.json` ke MySQL saat pertama kali menyala).*

4. **Install dependensi di Terminal aaPanel:**
   ```bash
   cd /www/wwwroot/ujian.sman1batu.sch.id
   npm install --omit=dev
   ```

5. **Tambahkan / Restart Node Project di aaPanel:**
   - Buka **Website -> Node project -> Add Node project** (atau **Restart** jika sudah ada):
     - **Project dir:** `/www/wwwroot/ujian.sman1batu.sch.id`
     - **Run opt:** `start [node server.mjs]`
     - **Port:** `3000`
     - **Domain:** isi domain Anda (misal `cbt.kurikulumsmaba.my.id`), aktifkan **Mapping** & **SSL (Let's Encrypt)**.

6. **Verifikasi MySQL Aktif:**
   - Buka `https://domain-anda/api/health` -> pastikan muncul `"storage":"mysql"` dan seluruh jumlah data (`exams`, `students`, `submissions`, `adminAccounts`) sesuai.
