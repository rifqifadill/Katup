# KATUP — Kendali Antrean Titik Urai Kemacetan Perkotaan

**Adaptive Multi-Agent Traffic Control System Based on SUMO & TraCI Simulation**

Proyek Rekayasa Perangkat Lunak (*Software Engineering - 01*), Program Studi Teknik Komputer, Departemen Teknik Elektro, Fakultas Teknik Universitas Indonesia (2026).

- **Dosen Pengampu:** Prof. Dr. Ir. Riri Fitri Sari, M.M., M.Sc.
- **Live Web Dashboard Demo:** [https://katup.pages.dev](https://katup.pages.dev)
- **Laporan Final (Bab 1–5):** [KATUP_Report.pdf](KATUP_Report.pdf)
- **Dokumen MoU Pengguna:** [MoU_KATUP.pdf](MoU_KATUP.pdf)

---

## Tim Pengembang (Group 03)

| Nama | NPM | Peran Utama |
| :--- | :---: | :--- |
| **Muhamad Rifqi Fadil Itsnain** | `2406355306` | Project & Simulation Lead (SUMO Road Network, TraCI Socket, Jira & Report) |
| **Muhammad Hashif Jade** | `2406396786` | Observation Agent & Valve Agent Developer (Queue Monitor & Signal Control) |
| **Zulfahmi Fajri** | `2406345425` | Route Agent, Virtual VMS & Simulation Testing Developer |

---

## Arsitektur 3 Agen Cerdas (`katup_controller.py`)

KATUP bekerja dalam siklus kontrol *closed-loop* setiap `1.0` detik melalui jembatan **TraCI** antara **Python** dan **Eclipse SUMO**:

1. **`AgenPengamat` (Observation Agent):** Membaca jumlah kendaraan, panjang antrean, dan kecepatan rata-rata pada ruas menjelang penyempitan (`edge_pre_bottle`) serta memicu status risiko ketika kepadatan >= 60% (atau kecepatan rendah) dan memakai aturan *hysteresis* 2 siklus aman untuk pemulihan.
2. **`AgenKatup` (Valve Agent):** Memangkas durasi lampu hijau arah barat di persimpangan hulu (`titik_urai` / J1) dengan batas aman minimal `10` detik hijau agar arus masuk ke ruas padat terkendali.
3. **`AgenRute` (Route Agent):** Mengalihkan sebagian kendaraan secara adaptif ke jalur alternatif *Northern Bypass* (`edge_W2J -> edge_J2N -> edge_alt_1 -> edge_alt_2 -> edge_post_merge`) dan menandainya dengan warna hijau terang pada simulasi.

---

## Ringkasan Hasil Evaluasi (Bab 5 — Rata-rata 4 Seed)

Pengujian berpasangan dilakukan pada skenario identik (`1,590` kendaraan selama `1,800` detik / 30 menit di 4 random seed: `42, 101, 2024, 777`) tanpa KATUP (*Baseline*) vs. dengan KATUP:

| Metrik Evaluasi (Rata-rata 4 Seed) | Baseline (No KATUP) | Dengan KATUP | Perubahan |
| :--- | :---: | :---: | :---: |
| **Completed Trips** | 562.8 kendaraan | 902.0 kendaraan | **+60.3%** |
| **Average Waiting Time** | 57.9 detik | 34.4 detik | **-40.6%** |
| **Average Travel Time** | 215.7 detik | 166.5 detik | **-22.8%** |
| **Total Vehicle Hours Delay** | 32.1 jam | 14.5 jam | **-54.9%** |
| **Bottleneck Spillback Duration** | 1,032.5 detik | **0.0 detik** | **-100% (Hilang)** |
| **Blocked Intersection J1 Time** | 875.0 detik | **0.0 detik** | **-100% (Hilang)** |

- **Functional & Safety Tests:** **10 / 10 PASS** (`TC-01` s.d. `TC-10`), `1,590` kendaraan terjaga utuh, `0` tabrakan, dan `0` teleportasi.
- **Web Dashboard Tests:** **6 / 6 PASS** (`0.85s` loading time, `1 Hz` WebSocket live telemetry, kontrol Start/Stop `0.1s`).

---

## Struktur Repositori

| Path | Deskripsi |
| :--- | :--- |
| [`katup_controller.py`](katup_controller.py) | Implementasi utama 3 agen (`AgenPengamat`, `AgenKatup`, `AgenRute`) dan loop TraCI. |
| [`katup_scenario.py`](katup_scenario.py) | Generator skenario galian berat (`scenarios/galian_berat`) untuk pengujian berpasangan & live web. |
| [`progress_tahapan/`](progress_tahapan/) | Evolusi bertahap kode dari Stage 1 (`01_simpang_dasar`) hingga Stage 5 (`05_visual_urban_enhancements` dengan `build_network.py`, `.net.xml`, `.rou.xml`, `.poly.xml`, `.sumocfg`). |
| [`scenarios/galian_berat/`](scenarios/galian_berat/) | Skenario uji stress test (`network.net.xml`, `demand.rou.xml`, `detectors.add.xml`, `simulation.sumocfg`). |
| [`tests/evaluate_scenarios.py`](tests/evaluate_scenarios.py) | Skrip pengujian otomatis multi-seed untuk membandingkan Baseline vs. KATUP. |
| [`deploy/`](deploy/) | Backend FastAPI + WebSocket (`server.py`, `run_controller.py`), aset web dashboard, dan skrip deployment VPS ([`deploy/README.md`](deploy/README.md)). |
| [`KATUP_Report.pdf`](KATUP_Report.pdf) | Laporan final lengkap (Bab 1–5). |
| [`MoU_KATUP.pdf`](MoU_KATUP.pdf) | Nota Kesepahaman uji kegunaan bersama perwakilan pengendara mobil (`No. 003/MoU-KATUP/FTUI-PENGENDARA/X/2026`). |

---

## Cara Menjalankan Simulasi

Pastikan **Python 3.12+** dan **Eclipse SUMO 1.20+** (dengan environment variable `SUMO_HOME`) sudah terpasang.

### 1. Menjalankan Simulasi KATUP (Dengan SUMO-GUI)
```powershell
python katup_controller.py
```

### 2. Menjalankan Mode Baseline Tanpa KATUP (Komparasi)
```powershell
python katup_controller.py baseline
```
*(Tambahkan `--nogui` di belakang perintah jika ingin menjalankan tanpa tampilan GUI.)*

### 3. Membuka Peta Simulasi di SUMO-GUI Secara Manual
Untuk skenario galian utama:
```powershell
sumo-gui -c scenarios/galian_berat/simulation.sumocfg
```
Atau untuk koridor visual urban Stage 5 (kanal sungai, taman kota, gedung 2D):
```powershell
cd progress_tahapan/05_visual_urban_enhancements
sumo-gui -c katup.sumocfg
```

### 4. Menjalankan Evaluasi Multi-Seed Otomatis
```powershell
python tests/evaluate_scenarios.py --seeds 42 101 2024 777 --output out_eval
```

### 5. Web Dashboard & Deployment VPS
Panduan menjalankan backend FastAPI/WebSocket dan web dashboard tersedia pada [deploy/README.md](deploy/README.md) serta detail metrik skenario pada [scenarios/galian_berat/README.md](scenarios/galian_berat/README.md).
