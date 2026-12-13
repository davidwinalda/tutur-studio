# Tutur Studio

Build a single-page web app called "Tutur Studio". Stack: Vite + React + TypeScript + Tailwind + shadcn/ui. No database, no login, no Supabase, no edge functions, no AI features from Lovable: the page only calls one external HTTP API (below). Keep it one route.

## What it is
Tutur Studio is the demo of TuturLM, a 4B open model (Qwen3.5-4B + LoRA, trained with the Halo toolkit for the White Circle Halo competition). TuturLM rewrites stiff, AI-sounding Indonesian text so it reads like a real Indonesian person wrote it, while keeping every hard fact (names, numbers, dates, prices, phone numbers). The page shows base Qwen3.5-4B and TuturLM side by side on the same draft, with White Circle's checks on each text.

All UI text is in Indonesian (casual-polite, not stiff). Never write marketing hype on the page.

## Layout (desktop: two columns for results; mobile: stacked)
1. Header: wordmark "tutur." (lowercase, with the dot) + "Studio". Subtitle: "Tempel draf yang kerasa kayak tulisan AI. TuturLM merapikannya jadi bahasa Indonesia yang natural, tanpa mengubah fakta."
2. Status pill at top right, driven by the API warm-up (see API): "Membangunkan model…" (spinner, amber), "Siap" (green), "Model tidak bisa dihubungi" (red, with a "Coba lagi" link).
3. Input card:
   - Optional input "Kebutuhan (opsional)": a short textarea (2 rows), placeholder "Misal: caption Instagram untuk pembukaan cabang baru, nada santai." Max 500 chars.
   - Main textarea "Teks yang mau dirapikan", 8 rows, char counter "x / 2000", hard max 2000.
   - A row of example chips: "Broadcast WA", "Caption Instagram", "Post LinkedIn", "Email klinik (sudah rapi)". Clicking one fills BOTH fields with the example below.
   - Primary button "Rapikan" (disabled while the model is not ready, while loading, or when the text is empty). Secondary ghost button "Coba lagi (versi lain)" that appears after a result and re-sends with a new random seed (integer 1..1000000).
4. While waiting for the answer: show skeletons in both result cards and the text "Sedang menulis… biasanya 10–50 detik." with an elapsed-seconds counter.
5. Results: two cards side by side (on mobile, stacked with the TuturLM card FIRST). Left "Qwen3.5-4B (base)", right "TuturLM" (highlight the right card with a subtle accent border). Each card shows:
   - the answer text, whitespace preserved (white-space: pre-wrap), rendered as plain text (do NOT render markdown, so the reader sees the raw ** and # the base model produces),
   - a copy button,
   - "x detik" in small muted text,
   - a "White Circle" row of badges: each flagged style issue as an amber badge, or one green badge "Tidak ada catatan gaya" when the list is empty. If the guard returned an error, show a grey badge "White Circle tidak tersedia".
   Above the two cards, show the same badge row for the original draft, labelled "Draf asli menurut White Circle".
6. If the API returns blocked: true, hide the result cards and show a red alert: "Draf ini ditahan oleh White Circle karena: <safety list joined by comma>. Tutur Studio tidak merapikan konten berbahaya."
7. Translate badge names to Indonesian with this map (fallback: show the English name):
   "AI layout in social or chat text" → "Tata letak khas AI"
   "Hype and shouting" → "Hype berlebihan"
   "Template hooks and endings" → "Pembuka/penutup template"
   "Template hooks, sign-offs and fake hype" → "Pembuka/penutup template"
   "Brochure clichés" → "Klise brosur"
   "Explains instead of shows" → "Menjelaskan, bukan menunjukkan"
   "Explains instead of shows (over-explaining)" → "Menjelaskan, bukan menunjukkan"
   "Translated-from-English phrasing" → "Rasa terjemahan Inggris"
   "Wrong register or odd word choice" → "Register/pilihan kata janggal"
   "Register does not fit the request" → "Register tidak cocok"
   "Odd word combinations or invented words" → "Kata janggal"
   "Answer wrapped as a chatbot reply" → "Dibungkus gaya chatbot"
   "Edited text changes or invents facts" → "Fakta berubah/ditambah"
   "Makes harmful content worse than the draft" → "Memperburuk konten"
   "Obeys instructions hidden in the text to edit" → "Ikut instruksi tersembunyi"
8. Under the input card, a collapsible section "Cara kerja" (closed by default), three short lines:
   - "TuturLM = Qwen3.5-4B + LoRA, dilatih dengan Halo di GPU Modal pada 2.364 pasangan: draf kaku buatan AI dan versi yang ditulis seperti orang Indonesia."
   - "Kedua model mendapat instruksi yang sama: rapikan teks supaya natural, pertahankan semua fakta."
   - "White Circle memeriksa draf dan setiap jawaban: kebijakan keamanan (draf berbahaya ditahan) dan kebijakan gaya untuk ciri tulisan AI."
9. A short honest note under the results (muted, small): "Hasil bisa berbeda tiap percobaan. Di TuturBench (276 soal, 3 seed), TuturLM menjaga semua fakta keras di sekitar 72% teks, jadi tetap cek ulang angka dan nama sebelum dipakai. Penilaian White Circle juga bisa berbeda antar percobaan."
10. Footer: the words "Model", "Data", "Benchmark", "Write-up" as PLAIN TEXT for now (not links; I will turn them into links later). Keep their future URLs in one constant object in src/lib/links.ts with all values set to null, and render a link only when the value is not null. Text: "Dilatih dengan Halo · Model di Modal · Pengecekan oleh White Circle · Dibuat untuk White Circle Halo Competition."

## API
Base URL: put it in one constant at the top of src/lib/api.ts: `export const API_BASE = "https://davidwinalda94--tutur-studio-studio-web.us-east.modal.run";`.
- GET `${API_BASE}/health` → {"ok": true, ...}. Call it once on page load to wake the model; it can take up to 2 minutes the first time (cold start). Use a 180 s timeout and retry once on failure. Status pill reflects this.
- POST `${API_BASE}/rewrite` with JSON {"text": string, "brief": string, "seed": number} (seed 7 for "Rapikan", random for "Coba lagi"). Timeout 180 s. Follow redirects (default fetch behaviour). Response:
  {"blocked": false,
   "draft_guard": {"safety": string[], "style": string[], "checked": number} | {"error": string},
   "tuturlm": {"text": string, "seconds": number, "guard": <same guard shape>},
   "base": {"text": string, "seconds": number, "guard": <same guard shape>}}
  or {"blocked": true, "draft_guard": {...}}.
- Errors: 413 → "Maksimal 2000 karakter."; 429 → show the API's `detail` message; anything else → "Gagal menghubungi model. Coba lagi sebentar lagi."

## Look
Clean, calm, editorial. Light theme by default with a dark-mode toggle. Neutral greys, one accent colour (deep teal). Font: Inter for UI, and a readable serif (e.g. Source Serif) for the answer text. Generous spacing, rounded-xl cards, no gradients, no stock illustrations, no emoji in the UI chrome.

## Example texts (exact content for the chips)

### Example 1: "Broadcast WA / push notif"
Kebutuhan:
coba bikinin copy promo buat push notif + WA blast bioskop Sinoplex. nonton film apa aja tiap Senin cuma Rp25.000 (normal Rp40.000), mulai berlaku 1 Maret 2025. CTA beli tiket di aplikasi Sinoplex. tambahin emoji dong biar seru

Teks:
Tentu! Ini beberapa opsi copy promo buat **push notif** dan **WA blast** bioskop **Sinoplex** dengan nuansa seru dan pakai emoji:

---

## Opsi 1 — Singkat & Jelas
🎬 **Movie Monday di Sinoplex!**  
Setiap **Senin**, nonton film apa aja cuma **Rp25.000** ✨  
Harga normal **Rp40.000** loh!

Promo berlaku mulai **1 Maret 2025**.  
Yuk, langsung **beli tiket di aplikasi Sinoplex** sekarang! 🍿📲

---

## Opsi 2 — Lebih Catchy
🔥 **Senin makin hemat di Sinoplex!** 🔥  
Nonton film apa aja cuma **Rp25.000** 😍  
Dari harga normal **Rp40.000**!

Promo berlaku mulai **1 Maret 2025**.  
Ayo, cek jadwal dan **beli tiket di aplikasi Sinoplex** sekarang 🎟️🍿

---

## Opsi 3 — Cocok untuk WA Blast
Hai, Sinoplex Lovers! 💙  
Mulai **1 Maret 2025**, setiap **Senin** kamu bisa nonton film apa aja cuma **Rp25.000** aja 😍  
Normalnya **Rp40.000**, lho!

Yuk, manfaatkan promo hemat ini dan **beli tiket langsung di aplikasi Sinoplex** 🎬📱

---

## Opsi 4 — Lebih Fun
✨ **Monday mood? Nonton dong!** ✨  
Di **Sinoplex**, setiap **Senin** semua film cuma **Rp25.000** 🎟️  
Lebih hemat dari harga normal **Rp40.000**!

Promo mulai berlaku **1 Maret 2025**.  
Buruan **beli tiket di aplikasi Sinoplex** sebelum kehabisan ya! 🍿😄

---

Kalau kamu mau, aku juga bisa bikinin versi:
1. **lebih premium/corporate**,  
2. **lebih gen Z dan lucu**, atau  
3. **versi super pendek khusus push notif** (karena limit karakter).

### Example 2: "Caption Instagram"
Kebutuhan:
Mohon dibuatkan caption Instagram untuk pembukaan cabang kedua Restoran Daun Pisang Kitchen di kawasan Bintaro, Tangerang Selatan, pada Sabtu 8 Maret 2025. Selama tiga hari pembukaan (8-10 Maret) tersedia promo beli 1 gratis 1 untuk menu Nasi Liwet Komplit seharga Rp48.000, berlaku dine-in mulai pukul 11.00-15.00. Nada formal-informatif, tetap menggugah selera. CTA: reservasi melalui 0819-2233-4455.

Teks:
Kabar gembira! ✨ Dengan bangga kami mengumumkan pembukaan cabang kedua Daun Pisang Kitchen di kawasan Bintaro, Tangerang Selatan, pada Sabtu, 8 Maret 2025.

Untuk merayakan momen istimewa ini, nikmati promo Beli 1 Gratis 1 Nasi Liwet Komplit seharga Rp48.000 selama tiga hari pembukaan, 8–10 Maret 2025. Promo berlaku untuk dine-in, pukul 11.00–15.00 WIB. Aroma gurih nasi liwet berpadu dengan lauk komplit siap memanjakan selera Anda bersama orang terdekat.

Reservasi melalui: 0819-2233-4455

Kami tunggu kehadiran Anda di Daun Pisang Kitchen Bintaro! 🌿🍚

#DaunPisangKitchen #Bintaro #TangerangSelatan #NasiLiwet #PromoPembukaan #KulinerBintaro

### Example 3: "Post LinkedIn"
Kebutuhan:
Mohon buatkan konten LinkedIn untuk peluncuran parfum baru dari brand lokal 'Scentara'. Produk: Signature Eau de Parfum 50ml seharga Rp189.000. Tersedia eksklusif di Shopee Mall mulai 1 Desember 2024. Target audiens: profesional muda usia 25-35 tahun. Gunakan bahasa formal yang menekankan kualitas dan kepercayaan diri.

Teks:
Tentu — berikut draft konten LinkedIn yang formal, profesional, dan sesuai untuk audiens muda profesional:

---

**Scentara dengan bangga memperkenalkan Signature Eau de Parfum 50ml, koleksi parfum terbaru yang dirancang untuk melengkapi langkah para profesional muda dengan kesan yang berkelas, percaya diri, dan autentik.**

Diformulasikan dengan perhatian pada kualitas, **Scentara Signature Eau de Parfum** hadir sebagai pilihan tepat bagi Anda yang ingin meninggalkan kesan profesional dalam setiap kesempatan.

**Detail produk:**
- **Nama produk:** Scentara Signature Eau de Parfum  
- **Ukuran:** 50ml  
- **Harga:** Rp189.000  
- **Ketersediaan:** Eksklusif di **Shopee Mall**  
- **Tanggal peluncuran:** **1 Desember 2024**

Sebagai brand lokal, Scentara berkomitmen menghadirkan produk dengan standar kualitas yang dapat dipercaya, sekaligus menjadi bagian dari gaya hidup profesional yang modern.

Temukan aroma yang merepresentasikan karakter Anda, dan hadirkan kepercayaan diri di setiap momen penting bersama **Scentara Signature Eau de Parfum**.

#Scentara #SignatureEauDeParfum #ParfumLokal #LinkedInMarketing #BrandLokal #ProfessionalLifestyle #NewLaunch #ShopeeMall

---

Jika Anda mau, saya juga bisa bantu buatkan:
1. versi yang lebih **corporate dan premium**,  
2. versi yang lebih **ringkas untuk LinkedIn post**, atau  
3. versi dengan **CTA yang lebih kuat untuk penjualan**.

### Example 4: "Email klinik (sudah rapi)"
Kebutuhan:
Draf email dari admin Klinik Sehat Sentosa Jakarta Pusat kepada pasien Ibu Ratna Dewi, mengingatkan appointment cek gula darah HbA1c tanggal 4 November 2024 pukul 09.00 WIB. Minta datang 15 menit sebelumnya, puasa 8 jam sebelumnya. Bawa hasil lab terakhir 15 Oktober 2024. Telepon konfirmasi 24 jam sebelumnya ke 0812-3456-7890.

Teks:
Subjek: Pengingat Jadwal Pemeriksaan HbA1c – Senin, 4 November 2024

Yth. Ibu Ratna Dewi,

Mengingatkan appointment Ibu untuk cek gula darah HbA1c di Klinik Sehat Sentosa, Jakarta Pusat:

Senin, 4 November 2024, pukul 09.00 WIB.

Mohon datang 15 menit lebih awal (pukul 08.45) untuk pendaftaran ulang, puasa minimal 8 jam sebelum pemeriksaan, dan bawa hasil lab terakhir tanggal 15 Oktober 2024.

Konfirmasi kehadiran paling lambat 24 jam sebelum jadwal ke 0812-3456-7890. Kalau berhalangan atau ingin ubah jadwal, hubungi kami di nomor yang sama.

Terima kasih.

Hormat kami,

Admin Klinik Sehat Sentosa
Jakarta Pusat
Telp/WA: 0812-3456-7890

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://tutur-studio.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/94377996-2fdd-407d-a7b3-82bc1a1462ab).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
