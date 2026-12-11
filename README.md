# KATUP — Kendali Antrean Titik Urai Kemacetan Perkotaan

KATUP adalah prototipe simulasi lalu lintas dari Kelompok 03 Rekayasa Perangkat Lunak 01, Teknik Komputer Universitas Indonesia. Sistem membandingkan lampu dengan jadwal tetap dan kendali adaptif di jaringan enam simpang dengan penyempitan dua menjadi satu lajur.

- [Demo web](https://katup.pages.dev/)
- [Laporan final](KATUP_Report.pdf)
- [Hasil pengujian](KATUP_Testing_Results.pdf)
- [MoU evaluasi bersama perwakilan pengendara](MoU_KATUP.pdf)
- [User manual](KATUP_User_Manual.pdf)

## Pembagian tugas

| Anggota | Peran |
| --- | --- |
| Muhamad Rifqi Fadil Itsnain | Jaringan SUMO, skenario, koneksi TraCI, koordinasi Jira dan laporan |
| Muhammad Hashif Jade | Agen Pengamat dan Agen Katup |
| Zulfahmi Fajri | Agen Rute, Virtual VMS, dashboard, integrasi dan pengujian |

## Cara kerja

Setiap detik simulasi, Python membaca kondisi SUMO melalui TraCI. Pengamat menandai risiko saat antrean hilir mencapai 55% panjang ruas atau antrean pendekat Barat mencapai 180 m. Status kembali adaptif setelah antrean hilir di bawah 20% dan antrean Barat di bawah 70 m selama 15 detik simulasi berturut-turut.

Katup menyesuaikan lampu dengan batas hijau minimum 10 detik untuk pendekat Barat dan 12 detik untuk pendekat Utara–Selatan, serta mempertahankan fase kuning dan semua-merah. Rute memeriksa tiga alternatif sebelum J1 berdasarkan kapasitas dan perkiraan waktu tempuh, lalu menandai kendaraan yang dialihkan. FastAPI membaca hasil dan menyiarkan telemetri melalui WebSocket ke dashboard.

## Hasil pengujian

SUMO 1.18.0 menjalankan Baseline dan KATUP masing-masing dengan seed 42, 101, 2024, dan 777. Setiap run berdurasi 1.800 detik dengan 1.590 kendaraan terjadwal dan arus jalan utama tetap 1.500 kendaraan/jam.

| Rata-rata empat seed | Baseline | KATUP |
| --- | ---: | ---: |
| Perjalanan selesai | 850,25 | 1.356 |
| Waktu tunggu perjalanan selesai | 60,00 detik | 29,24 detik |
| Waktu tempuh perjalanan selesai | 219,80 detik | 161,06 detik |
| Total jam kendaraan | 194,38 jam | 86,02 jam |
| Spillback | 709,5 detik | 0 detik |
| Simpang J1 terhalang | 418,5 detik | 0 detik |

Keempat pasangan uji mencatat nol tabrakan dan nol teleport. Total jam kendaraan mencakup waktu kendaraan di dalam jaringan dan saat menunggu masuk. Hasil ini berlaku untuk skenario simulasi yang diuji.

Dashboard menampilkan pasangan seed 42 dengan 847 perjalanan selesai pada Baseline dan 1.361 dengan KATUP. Tabel di atas dan Bab 5 memakai rata-rata empat seed. Ringkasan tiap run tersedia di [hasil uji empat seed](docs/testing/sumo-four-seeds.json).

## Menjalankan lokal

Pasang Eclipse SUMO dan Python 3 dengan TraCI. Berikut contoh untuk Ubuntu. Sesuaikan lokasi SUMO pada instalasi lain dan gunakan desktop grafis untuk opsi GUI.

```bash
export SUMO_HOME=/usr/share/sumo
python3 katup_controller.py
python3 katup_controller.py baseline
python3 katup_controller.py --nogui
python3 tests/evaluate_scenarios.py --seeds 42 101 2024 777 --output out_eval
```

## Struktur repositori

| Lokasi | Isi |
| --- | --- |
| [`katup_controller.py`](katup_controller.py) | Loop TraCI dan logika tiga agen |
| [`katup_scenario.py`](katup_scenario.py) dan [`scenarios/galian_berat/`](scenarios/galian_berat/) | Generator skenario, jaringan SUMO, arus kendaraan, dan detektor |
| [`progress_tahapan/`](progress_tahapan/) | Arsip lima tahap pengembangan awal |
| [`tests/evaluate_scenarios.py`](tests/evaluate_scenarios.py) | Pengujian Baseline dan KATUP dengan seed yang sama |
| [`deploy/`](deploy/) | Backend FastAPI, runner simulasi, dashboard, dan skrip deployment |

## Menjalankan preview web

Pasang dependensi dari [`deploy/public-requirements.txt`](deploy/public-requirements.txt) di lingkungan Python untuk backend. Dari root repo, jalankan `bash deploy/new-preview.sh` dengan `KATUP_PYTHON` mengarah ke Python tersebut. Preview tersedia di `http://127.0.0.1:19020`. Atur `KATUP_PORT` bila port itu sudah dipakai.

Untuk membuat bundel Cloudflare Pages, jalankan `python3 deploy/build-pages-zip.py --api-base URL_BACKEND_HTTPS` dan isi `URL_BACKEND_HTTPS` dengan alamat backend yang aktif. Workflow deployment yang ada mengambil branch `deploy/katup-vps`.
