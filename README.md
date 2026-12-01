# TIIS Chiller Plant Simulation Software

**TIIS = Tekind Intelligent Integrated System.**
**Software khusus simulasi**, bukan Performance Analyzer / live BAS monitoring.

TIIS versi **0.1 (engineering MVP)**: aplikasi web Next.js + FastAPI, PostgreSQL (Docker) / SQLite (lokal), solver steady-state Python (SciPy), laporan PDF/CSV, tampilan sesuai tema TIIS yang disepakati dan aset asli logo TIIS serta Jaya Teknik.

> **PENTING: BELUM SIAP PRODUKSI / ENGINEERING SIGN-OFF.** Kurva chiller dan tower adalah model demonstrasi sintetis, hasil bukan data pabrikan, bukan sertifikasi ASHRAE/AHRI, bukan estimasi saving yang dijamin. Belum memiliki login dan isolasi tenant. Gunakan hanya di localhost / jaringan pengembangan yang tepercaya. Jangan hubungkan ke kontrol peralatan aktual.

## Cara menjalankan paling mudah (Docker)

Butuh Docker Desktop + Docker Compose. PostgreSQL berjalan dalam jaringan Docker privat tanpa port publik:

```bash
cd TIIS_Chiller_Plant_Simulator
docker compose up --build
```

Buka **http://localhost:3000** untuk aplikasi dan **http://localhost:8000/docs** untuk dokumentasi API. `ports` telah dibatasi hanya ke `127.0.0.1`. Pertama kali memerlukan internet untuk mengunduh paket frontend/backend.

## Cara menjalankan tanpa Docker (Windows)

Prasyarat Python 3.11+ dan Node.js 20+ tersedia di PATH. Dari folder proyek, jalankan PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File .\run_windows.ps1
```

Dua layanan berjalan: frontend pada http://localhost:3000 dan backend pada http://localhost:8000. Untuk pemeriksaan manual gunakan dua terminal:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn tiis.api:app --reload --port 8000
```

```powershell
cd frontend
npm install
npm run dev
```

Linux/macOS:

```bash
./run_linux_macos.sh
```

## Menu dan kemampuan saat ini

| Menu | Status v0.1 | Fungsi |
|---|---|---|
| Dashboard | **Berfungsi** | KPI, hasil model, operating conditions, visual schematic, analisis |
| Project | **Berfungsi untuk metadata dan model** | CRUD terbatas dengan PostgreSQL / SQLite dan versi |
| Plant Builder | **Editor visual terbatas** | Pindah node, sambungkan, simpan layout di browser. Koneksi gambar **belum** menjadi jaringan hidronik otomatis |
| Equipment Database | **Berfungsi untuk input numerik** | Chiller, pump VSD/non-VSD, cooling tower, branch, kurva H-Q/efficiency CSV |
| Hydronic Network | **Model cabang** | Darcy-Weisbach, head, friction loss, jalur kritis dan perkiraan valve opening |
| Control & Sequencing | **Berfungsi** | Forced ON/OFF, PLR cap, pump starter, tower mode |
| Load Profile | **Berfungsi** | Titik beban atau multi-step; contoh 24 jam dan import CSV |
| Scenario & Optimization | **Berfungsi** | Kombinasi staging, setpoint reset, load limits, pump/tower constraints |
| Run Simulation | **Berfungsi** | Steady-state, enumerasi kombinasi chiller, SciPy SLSQP allocation |
| Results & Reports | **Berfungsi** | Output per equipment, chart, PDF/CSV |
| AI Analysis | **Rule based, dengan LLM opsional** | Analisis read-only. Bisa dihubungkan ke endpoint LLM yang kompatibel |
| Settings | **Informasi sistem** | Status API dan peringatan keamanan |

### Cara mencoba skenario kompleks

1. Buka **Scenario & Optimization**.
2. Masukkan cooling load, misalnya **900 TR**.
3. Atur **CH-01: max PLR 75%**, **CH-02: 100%**, dan **CH-03: OFF**.
4. Klik **Optimize Now**. Sistem seharusnya melaporkan skenario **tidak layak**, karena 375 TR + 500 TR hanya memenuhi 875 TR (lebih kecil dari 900 TR).
5. Kembalikan CH-03 ke **AUTO**, kemudian optimasi ulang dan bandingkan hasil.
6. Ubah CHWS reset 6 hingga 8°C. Batas temperatur terminal saat ini 8°C (ubah dari Project Settings).

### Upload kurva pompa

Input melalui **Equipment Database → Pumps & VSD** dengan format CSV:

```csv
flow_m3h,head_m,efficiency_pct
0,31,48
160,29,68
260,24,77
350,17,70
```

Impor PDF/JPG dan digitalisasi kurva **belum diimplementasikan**. Kurva CSV dipakai untuk interpolasi dalam fungsi pump head/efficiency dan perlu disesuaikan dengan kurva pabrikan.

## Engineering calculation status

- Chiller: model sintetis part-load & temperature modifier. Belum menggunakan kurva EIR/biquadratic pabrikan.
- CHW flow: persamaan energi pada ΔT desain tetap.
- Pump: estimasi operating point dari head–flow & speed, atau import kurva CSV. Tidak sepenuhnya memodelkan seluruh head-loss loop/pump minimum stable flow.
- Hydronic: cabang paralel dengan Darcy-Weisbach + local loss dan DP equipment desain. **Bukan general network solver**.
- Valve: perkiraan equal-percentage Kvs → opening pada ΔP nominal. Bukaan aktuator dinamis, PICV, 3-way mixing belum akurat.
- Cooling tower: estimasi heat rejection/temperature; belum menggunakan kurva Merkel/tower manufacturer.
- Optimizer: kombinasi ON/OFF serta variable setpoint/dispatch untuk steady-state; harus mematuhi batas PLR, flow, pump, tower dan CHWS. Tidak memasukkan minimum run/off time, ramp rate, atau termal transien.
- AI: hanya penjelasan hasil. Tidak mempunyai akses kontrol peralatan.

## API

`GET /api/demo`, `GET /api/projects`, `PUT /api/projects`, `POST /api/hydronic/calculate`, `POST /api/simulate`, `POST /api/optimize`, `POST /api/analyze`, `POST /api/reports/pdf`, `POST /api/reports/csv`, `POST /api/equipment/pump-curve-csv`.

Dokumentasi OpenAPI otomatis tersedia di `http://localhost:8000/docs`.

## AI Analysis opsional

Tanpa konfigurasi, AI Analysis menggunakan interpretasi berbasis aturan. Untuk menyambungkan LLM via endpoint **chat-completions compatible**, isi file `.env` (di folder root) dari `.env.example`:

```
TIIS_AI_ENDPOINT=https://<provider>/v1/chat/completions
TIIS_AI_API_KEY=<secret>
TIIS_AI_MODEL=<model-id>
```

Hanya ringkasan data hasil perhitungan yang dikirim, tanpa nama pelanggan. Respon tidak memodifikasi hasil solver. Pelajari ketentuan keamanan/retensi dari penyedia sebelum menggunakan data proyek sesungguhnya.

## Quality Assurance

```bash
cd backend
python -m pytest -q
```

Pada lingkungan pengembangan paket ini, **11 automated backend tests passed**. Frontend ditulis dalam Next.js/TypeScript dan diperiksa sintaksnya, tetapi **build Next.js tidak dapat dijalankan di lingkungan pengemasan karena dependencies npm tidak tersedia**, jadi tetap jalankan `npm install`, `npm run build` dan inspeksi visual lokal sebelum dipakai.

## Pengembangan lanjutan yang diperlukan

Baca `docs/ENGINEERING_ROADMAP.md` dan `docs/SECURITY.md` sebelum menerapkan TIIS untuk proyek nyata.

Hak/logo: aset merek TIIS dan logo Jaya Teknik berasal dari berkas yang diberikan pengguna, digunakan hanya dalam proyek aplikasi ini. Jangan mendistribusikannya tanpa izin yang sesuai.
