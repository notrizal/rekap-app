# Rekap Ikan Telegram Bot (`rekap-app`)

Bot Telegram *headless* (**ChatOps**, tanpa web UI) untuk mencatat penjualan benih ikan harian dan pemasukan produksi bulanan langsung lewat chat Telegram, lalu menghasilkan laporan Excel (`.xlsx`) 4 sheet langsung dari memori (RAM).

## Tech Stack

- **Runtime:** Node.js (JavaScript ESM, disarankan Node.js v20+)
- **Telegram Bot:** [`grammY`](https://grammy.dev/) (Long Polling, pengiriman file via `InputFile` + `Buffer`, single-user guard via `TELEGRAM_USER_ID`)
- **Database & ORM:** TiDB Cloud (MySQL-compatible) + `mysql2/promise` + [Drizzle ORM](https://orm.drizzle.team/) (`drizzle-kit push`)
- **Excel Generator:** [`exceljs`](https://github.com/exceljs/exceljs) (`writeBuffer()` di RAM)

---

## 1. Persiapan & Konfigurasi

1. **Buat Bot Telegram:**
   - Chat `@BotFather` → `/newbot` → salin `TELEGRAM_BOT_TOKEN`.
   - Cek Telegram User ID Anda (misal via `@userinfobot`) → isi ke `TELEGRAM_USER_ID` (semua pesan dari user lain diabaikan tanpa menyentuh database).
2. **Siapkan Database TiDB Cloud (Serverless):**
   - Buat cluster Serverless di TiDB Cloud dan database (misal `rekap_ikan`).
   - Catat `TIDB_HOST`, `TIDB_PORT` (`4000`), `TIDB_USER`, `TIDB_PASSWORD`, dan `TIDB_DATABASE`.
3. **Konfigurasi `.env`:**
   ```bash
   cp .env.example .env
   ```
   Isi variabel di `.env`. Untuk `TIDB_SSL_CA`, **kosongkan saja** (`TIDB_SSL_CA=`) jika menggunakan root CA bawaan sistem; isi path ke file `.pem` hanya jika environment Anda membutuhkannya secara eksplisit.

---

## 2. Sinkronisasi Skema (Manual via Drizzle Kit) & Menjalankan Bot

Skema 9 tabel didefinisikan di [`src/db/schema.js`](src/db/schema.js) dan dikelola secara manual (aplikasi tidak menjalankan DDL/migrasi otomatis saat startup):

```bash
npm install
npm run db:push   # Sinkronisasi skema ke TiDB Cloud via drizzle-kit push
npm run db:seed   # Mengisi nilai default app_settings & fish_modal_costs
npm start         # Menjalankan bot (Long Polling)
```

Perintah database tambahan:
- `npm run db:studio` - Membuka Drizzle Studio untuk melihat data TiDB Cloud secara visual.

Data awal yang diisi oleh `npm run db:seed`:
- `pickup_fee` = `200000`, `quarantine_fee` = `60000`, `admin_salary` = `1500000`
- Harga modal awal: `Patin 3/4 = 65`, `Gurame 3/4 = 400`

*(Catatan: 21 rute tarif kargo awal dari [`src/config/defaults.js`](src/config/defaults.js) tidak diisi oleh `db:seed`, melainkan otomatis di-seed atau disalin dari bulan sebelumnya saat Anda pertama kali memanggil `/tarif`, `/status`, `/rekap`, atau menginput penjualan pada bulan baru.)*

---

## 3. Aturan Bisnis & Format Input

- **Tanggal & Bulan Ringkas:** Hari dan bulan boleh ditulis 1–2 digit, tahun boleh 2 atau 4 digit (`7/12/26`, `07/12/2026`, `12/26`, `12/2026`).
- **Ukuran Ikan Opsional (Default `3/4`):** Jika ukuran tidak ditulis, otomatis dianggap `3/4` untuk semua jenis ikan. Harga modal tetap dicocokkan per `(jenis, ukuran)` di `/modal`.
- **Jenis Ikan Opsional (Default `Patin`):** Jika tidak ditulis di akhir baris, otomatis dianggap `Patin`.
- **Singkatan Ribuan (Mode Campur):**
  - Berlaku untuk **jumlah ikan**, **biaya operasional**, dan **nominal produksi**: angka `< 1000` otomatis dikali `1.000` (misal `12` → `12.000`, `12.5` → `12.500`, `350` → `350.000`), angka `>= 1000` dibaca utuh.
  - **Tidak berlaku** untuk **harga satuan ikan** dan **harga modal** (selalu dibaca utuh apa adanya, misal `160` = Rp 160/ekor).
- **Biaya Otomatis Khusus Kargo** *(aktif jika ada minimal 1 baris kargo pada tanggal tersebut)*:
  - **Jemputan Kargo:** `1 × pickup_fee` (default Rp 200.000), dihitung 1x per hari dan diletakkan paling atas di biaya operasional.
  - **Box Kargo:** `jumlah_box × tarif_per_box` bulan terkait (nilai tarif dikunci saat simpan agar historis aman).
  - **Karantina:** `Math.ceil(total_box_per_pembeli / 10) × quarantine_fee` (default Rp 60.000), dihitung per pembeli (box dari pembeli yang sama di hari yang sama digabung dulu).
- **Baris Modal Otomatis (`D`):** Pada sheet `Tabel Jual Beli`, setiap tanggal + `(jenis, ukuran)` otomatis menghasilkan 1 baris Debit (`D`) sebelum baris Kredit (`K`) terkait.
- **Label Biaya Operasional:** Mendukung singkatan (`TK` → `Tenaga Kerja`, `K` → `Konsumsi`) maupun label multi-kata (misal `Tenaga Kerja 5 350000`).
- **Validasi *All-or-Nothing* & Anti-Duplikat:** Seluruh baris divalidasi sebelum menyentuh database; jika ada 1 baris error, seluruh pesan ditolak dengan daftar nomor baris. Tanggal/bulan yang sudah tersimpan tidak ditimpa otomatis (gunakan `/cek` + `/revisi` atau `/hapus`).

### Contoh Input Penjualan Harian (`1 pesan = 1 tanggal`)

Pengiriman kargo (ukuran default `3/4` tidak perlu ditulis):
```text
19/11/26
BDJ 8 Iwan 128 160
PKN 10 Laduni 160 175
BTH 1 Hendarto 5 400 Gurame

TK 5 350
K 200
```

Pengiriman non-kargo (contoh dengan ukuran custom `2/3`):
```text
30/11/26
Jatiluhur Umar 2/3 150 100
Tulungagung Imam 50 95

Bis 200
Mobil 100
```

### Contoh Input Pemasukan Produksi Bulanan
```text
/produksi 11/26
Ade 3500000
Inu 5900000
Jabluk 7000000
```

---

## 4. Daftar Perintah Bot

### Input & Laporan
- *(Pesan teks diawali tanggal `D/M/YY` atau `DD/MM/YYYY`)*: Simpan data penjualan harian
- `/produksi M/YY`: Simpan data pemasukan produksi bulanan
- `/status M/YY`: Lihat daftar tanggal yang sudah masuk, status produksi, dan ringkasan laba sementara
- `/rekap M/YY`: Generate & kirim file **`Transaksi Patin Bulan <Bulan> <Tahun>.xlsx`** ke chat (tetap bisa dijalankan meski data bulan masih kosong)
- `/help`: Tampilkan panduan singkat & contoh format

### Cek, Revisi & Hapus
- `/cek D/M/YY`: Tampilkan ringkasan (Omzet, Modal, Auto-Kargo) + blok lengkap siap copy berawalan `/revisi`
- `/cek M/YY`: Tampilkan semua tanggal dalam 1 bulan (**1 pesan per tanggal**) siap copy `/revisi`
- `/cek produksi M/YY`: Tampilkan data produksi siap copy berawalan `/revisi`
- `/revisi`: Timpa data penjualan atau produksi secara atomik (*all-or-nothing* dalam transaksi SQL)
- `/hapus D/M/YY` / `/hapus produksi M/YY`: Hapus data tanggal atau produksi bulan tertentu

### Pengaturan & Master Data
- `/tarif M/YY`: Lihat daftar tarif kargo bulan tersebut
- `/tarif M/YY <KODE> <HARGA> [Kota]`: Tambah atau ubah tarif kargo pada bulan tersebut
- `/modal`: Lihat daftar harga modal ikan
- `/modal <JENIS> <UKURAN> <HARGA>`: Tambah/ubah harga modal (mis. `/modal Patin 2/3 55`)
- `/modal hapus <JENIS> <UKURAN>`: Hapus entri harga modal
- `/pembeli`: Lihat daftar alias nama pembeli
- `/pembeli <KODE> <NAMA_LENGKAP>`: Atur alias nama pembeli di Excel (mis. `/pembeli Fauzan H. Fauzan`)
- `/pembeli hapus <KODE>`: Hapus alias nama pembeli
- `/set`: Lihat biaya default saat ini
- `/set jemputan <HARGA>` | `/set karantina <HARGA>` | `/set admin <HARGA>`: Ubah biaya default (`admin` dapat diisi `0` untuk menonaktifkan Gaji Admin di Laporan)

---

## 5. Struktur Output Excel (`.xlsx`)

File dikirim dengan nama **`Transaksi Patin Bulan <Bulan> <Tahun>.xlsx`** dan terdiri dari 4 sheet:
1. **`Tabel Jual Beli`**: Baris Modal (`D`) & Penjualan (`K`), formula `IF`, `SUMIF`, `SUBTOTAL`, total pengeluaran gabungan, dan `SALDO AKHIR`.
2. **`Operasional & Pengiriman`**: Biaya pengiriman & operasional (`Jemputan Kargo`, `Kargo <KODE>`, `Karantina`, dan biaya manual) dengan `VLOOKUP` ke `Acuan Harga`.
3. **`Laporan`** *(tab aktif)*: Laporan Laba Rugi bulanan (Penjualan per jenis ikan, Biaya Modal, Biaya Operasional via `SUMIF`, Gaji Admin, Laba Penjualan, Pendapatan Lain/Produksi, dan Laba Akhir).
4. **`Acuan Harga`**: Daftar tarif kargo (beserta kota tujuan) dan acuan biaya operasional.

---

## 6. Struktur Folder Proyek

```text
├── drizzle.config.js          # Konfigurasi drizzle-kit (dialect mysql + TiDB TLS)
├── scripts/
│   └── generateSampleExcel.js # Generator file contoh ke tmp/ tanpa koneksi DB
├── src/
│   ├── index.js               # Entrypoint aplikasi & graceful shutdown
│   ├── config/                # Validasi .env & nilai default bisnis
│   ├── db/
│   │   ├── schema.js          # Definisi 9 tabel Drizzle ORM
│   │   ├── pool.js            # Pool mysql2/promise + instance Drizzle + transaksi
│   │   ├── seed.js            # Script manual npm run db:seed
│   │   └── repositories/      # Query builder Drizzle per domain
│   ├── services/              # Parser, calculator, excelService, sales & production services
│   └── bot/                   # Auth middleware, HTML formatters, dan command handlers
└── test/                      # Unit test bawaan Node.js (node --test)
```

---

## 7. Pengujian & Sample Excel

```bash
npm test          # Menjalankan unit test (parser, calculator, excelService, schema)
npm run sample:excel  # Membuat file contoh Sample_Rekap_07_2026.xlsx & Sample_Rekap_11_2026.xlsx di tmp/
```
