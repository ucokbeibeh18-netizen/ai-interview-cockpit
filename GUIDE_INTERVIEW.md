# Panduan Penggunaan VOX // COCKPIT saat Interview Nyata (Zoom, Meet, Teams, dll)

Dokumen ini menjelaskan langkah-langkah praktis memakai modul **Live HUD** dari VOX // COCKPIT selama interview lewat platform video call seperti Zoom, Google Meet, Microsoft Teams, atau lain sebagainya.

---

## 1. Konsep Singkat

VOX // COCKPIT berjalan di browser komputer kamu **secara lokal** (client-side). Saat interview berlangsung di satu tab/jendela (Zoom), kamu membuka VOX di tab/jendela browser lain. Live HUD menangkap suara interviewer melalui mikrofon atau tab audio, mengubahnya jadi teks, lalu menghasilkan saran jawaban yang bisa kamu baca langsung dari layar (teleprompter).

Semua data (API config, memori kandidat, CV, JD, catatan) disimpan di **localStorage** browser kamu — tidak ada server penyimpanan eksternal.

---

## 2. Persiapan Sebelum Interview (Wajib Selesai)

### 2.1 Konfigurasi Neural Link (API)

Buka tab **KNOWLEDGE VAULT** (01 di sidebar kiri), lalu panel **NEURAL LINK**:

| Field | Isi dengan |
|-------|------------|
| **BASE URL ENDPOINT** | Endpoint OpenAI-compatible kamu, contoh `https://api.openai.com/v1` atau URL proxy milikmu |
| **API KEY** | Kunci API untuk mengakses model |
| **MODEL ID** | ID model yang digunakan, contoh `gpt-4o-mini`, `gpt-3.5-turbo`, dll |
| **CORS PROXY** | Opsional. Prefix proxy atau template dengan `{url}` untuk bypass CORS |

Klik tombol **PING NEURAL LINK**. Pastikan status berubah menjadi **ONLINE** dengan latency yang ditampilkan. Jika OFFLINE, periksa kembali Base URL dan API Key.

### 2.2 Isi Candidate Memory Matrix

Di panel **CANDIDATE MEMORY MATRIX** yang sama, isi:

1. **Candidate Name** — nama lengkap kamu
2. **Target Position** — posisi yang dilamar
3. **CV & EXPERIENCE** — salin CV, riwayat kerja, pencapaian, dan keahlian teknis
4. **JOB DESCRIPTION** — salin deskripsi pekerjaan, persyaratan, dan detail tim dari pelamar
5. **CHEAT-NOTES** — target gaji, alasan pindah kerja, reminder pakai format STAR, pertanyaan yang akan ditanyakan kepada interviewer, dll

Klik **SAVE MEMORY** untuk menyimpan ke localStorage.

> Tip: Gunakan tombol **INJECT SAMPLE PROFILE** jika ingin mencoba dengan data contoh Engineer sebelum interview nyata.

---

## 3. Susunan Layar Saat Interview

Susun layar komputer agar terlihat sekaligus:

```
┌─────────────────────┬─────────────────────┐
│   Zoom / Meet       │   VOX // COCKPIT    │
│  (Interviewer)      │  (Live HUD)         │
│                     │                     │
│  Interviewer bicara │  Transkripsi +      │
│                     │  Saran jawaban AI   │
└─────────────────────┴─────────────────────┘
```

- Tab kiri: Zoom/Google Meet/Teams dalam mode layar penuh atau paruh
- Tab kanan: `http://localhost:5173` (development) atau URL deployment produksi, dibuka di modul **LIVE HUD** (02 di sidebar)

---

## 4. Cara Mengambil Suara Interviewer (2 Metode)

Live HUD menyediakan dua cara untuk mendapatkan teks pertanyaan interviewer:

### Metode A: Tangkap Audio dari Tab Browser (Tab Audio Capture)

Cocok jika interview lewat Zoom/Meet melalui **browser** (bukan aplikasi desktop).

1. Di panel **AUDIO RADAR**, klik tombol **CAPTURE TAB AUDIO**
2. Browser akan menampilkan dialog pemilihan jendela/tab — pilih tab Zoom/Meet yang sedang berjalan
3. Pastikan centang **"Share tab audio"** (atau "Share audio") aktif sebelum klik Share
4. Video track akan otomatis dimatikan; hanya audio yang diambil
5. Panel akan menampilkan visualisasi bar audio dan berubah menjadi **LISTENING**

Ketika interviewer bicara, ucapan akan ditranskrip secara real-time di panel **LIVE QUESTION FEED**.

> ⚠️ Catatan: `getDisplayMedia` memerlukan interaksi langsung dari pengguna (kamu harus klik dan pilih tab sendiri). Beberapa browser/OS membatasi capture audio sistem tanpa berbagi layar.

### Metode B: Mikrofon + Input Manual

Gunakan jika tab audio tidak bisa diambil (misal interview lewat aplikasi desktop Zoom, atau izin browser terbatas).

1. Di panel **AUDIO RADAR**, klik **LISTEN MIC / LIVE SPEECH**
2. Pilih bahasa pengenalan ucapan: **EN-US** atau **ID-ID**
3. Biarkan mikrofon menangkap suara interviewer melalui speaker laptop atau headset
4. Atau, ketik manual pertanyaan interviewer di kotak **QUICK MANUAL INPUT**, lalu tekan **Enter**

Jika speech recognition tidak tersedia di browser kamu, tetap bisa mengetik manual di kotak input.

---

## 5. Alur Otomatis: Dari Pertanyaan → Saran Jawaban

Setiap kali ada teks yang masuk (dari mikrofon, tab audio, atau ketik manual), ini yang terjadi secara otomatis:

1. **Transkripsi** muncul di *Live Question Feed*
2. **Auto-Trigger** (kotak centang 2s SILENCE): setelah 2 detik diam, transkripsi terakhir otomatis dikirim ke AI untuk menghasilkan jawaban
3. **AI menghasilkan jawaban** melalui streaming ke endpoint yang sudah dikonfigurasi di Neural Link
4. Hasilnya ditampilkan di **Answer Teleprompter** dalam 3 bagian:

   - **[HOOK]** — Kalimat pendek untuk membeli waktu saat mulai bicara
   - **[SCRIPT]** — 3–4 kalimat jawaban yang mudah diucapkan, disesuaikan dengan CV/JD yang tersimpan
   - **[INTI / ARTI]** — Ringkasan singkat dalam Bahasa Indonesia

5. Kamu dapat:
   - Mengatur ukuran font (S / M / L)
   - Klik **SIMPLIFY MORE** jika ingin bahasa lebih sederhana dan mudah diucapkan
   - Tekan **SPACEBAR** untuk generate ulang jawaban tanpa harus mengetik (asalkan tidak sedang mengetik di input)
   - Klik **CLEAR HUD** untuk membersihkan layar

---

## 6. Tips Praktis saat Interview Nyata

| Tip | Alasan |
|-----|--------|
| Pakai **headphone / earphone** | Hindari suara interviewer masuk kembali ke mikrofon kamu (echo / feedback) |
| Uji coba **PING NEURAL LINK** 15–30 menit sebelum interview | Pastikan endpoint dan API masih online |
| Siapkan **memory** yang relevan sebelum interview | AI merujuk pada CV/JD yang tersimpan saat generate jawaban |
| Jangan terlalu bergantung pada tab audio | Siapkan siap mengetik manual jika audio capture gagal atau izin ditolak |
| Verifikasi saran jawaban sebelum diucapkan | Pastikan isi jawaban sesuai fakta dan tidak mengakibatkan klaim yang tidak benar |
| Gunakan **Arena Trainer** sebelum interview nyata | Latihan bicara dengan simulasi AI dan dapatkan scoring/feedback |

---

## 7. Perbedaan Live HUD vs Arena Trainer

| Aspek | Live HUD (Interview Nyata) | Arena Trainer (Latihan) |
|-------|---------------------------|------------------------|
| Sumber pertanyaan | Interviewer nyata lewat Zoom/Meet | AI simulasi interviewer |
| Input suara | Mikrofon / tab audio / manual ketik | TTS dari AI |
| Output | Saran jawaban untuk dibaca saat interview | Skor relevansi + kejelasan + native upgrade |
| Kapan digunakan | Saat interview berlangsung | Sebelum interview untuk latihan |

---

## 8. Keterbatasan & Troubleshooting

### Masalah yang mungkin terjadi

| Masalah | Penyebab mungkin | Solusi |
|---------|------------------|--------|
| Status PING OFFLINE | Base URL, API Key, atau Model ID salah | Periksa kembali di panel Neural Link, pastikan endpoint dapat diakses dari browser |
| Tab audio tidak bisa di-tangkap | Browser/OS membatasi capture audio, atau tidak ada opsi share audio | Gunakan Metode B (mikrofon) atau ketik manual |
| Speech recognition tidak berjalan | Browser tidak mendukung `webkitSpeechRecognition` | Gunakan Chrome/Edge, atau input manual via kotak teks |
| Transkripsi tidak muncul | Mikrofon tidak menangkap suara, atau bahasa tidak sesuai | Periksa izin mikrofon, pastikan bahasa pengenalan cocok dengan pembicara |
| Jawaban AI tidak muncul | Koneksi ke endpoint gagal, atau auto-trigger mati | Nyalakan Auto-Trigger, atau klik manual GENERATE ANSWER |

### Penting

- **Semua proses berjalan di sisi browser (client-side)**. Tidak ada backend server.
- Data disimpan di `localStorage` komputer kamu. Jika data browser dihapus, data akan hilang.
- Kamu tetap harus memverifikasi dan menyesuaikan saran jawaban agar terdengar alami dan sesuai fakta; jangan membaca script secara robotik tanpa pemahaman.

---

## 9. Checklist Siap Interview

- [ ] Neural Link sudah di-configure dan status **ONLINE**
- [ ] Candidate Memory Matrix sudah diisi (CV, JD, Catatan)
- [ ] Memory sudah disimpan (SAVE MEMORY)
- [ ] Live HUD terbuka di tab terpisah
- [ ] Headphone/earphone siap digunakan
- [ ] Tab audio atau mikrofon sudah diuji sebelum interview dimulai
- [ ] Layar sudah disusun agar Zoom dan VOX terlihat sekaligus

---

Dibuat untuk VOX // COCKPIT Build 01.0
Lokal-first · Tidak ada penyimpanan server · Semua data ada di browser kamu
