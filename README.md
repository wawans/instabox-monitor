# InstaBox Monitor

Dashboard monitoring VM (*sandboxes*) [instabox.sh](https://instabox.sh) dengan dukungan **multi-akun** melalui REST API resmi InstaBox (`https://api.instabox.sh`), dikemas sebagai single binary Go + embedded React SPA dalam Docker image ringan (~20 MB) untuk arsitektur **`linux/amd64`** dan **`linux/arm64`** yang dipublikasikan otomatis ke **GHCR (`ghcr.io/wawans/instabox-monitor`)**.

## Fitur Utama
- **Multi-Akun Terisolasi**: Tiap akun berjalan pada Background Poller terpisah (`defer recover()`), dilengkapi *startup freshness check* dari snapshot SQLite, *tiered metrics polling* (`15s` state/ports, `30s` live CPU/RAM/Disk), backoff `429`/`5xx`, pemulihan `APP_KEY` non-blocking (`key_error`), serta **auto-disable otomatis** setelah *N* kali error `401` berturut-turut (`ACCOUNT_MAX_AUTH_FAILURES`).
- **Antarmuka Modern (Kumi `v0.4.0`)**: Dibangun menggunakan **Kumi `v0.4.0`** (Base UI, Tailwind CSS v4 OKLCH semantic tokens, Phosphor Icons, TanStack Table v9, TanStack Query v5) dengan **collapsible `Sidebar` (`⌘B`)** (drawer overlay di mobile `< 768px`, icon rail otomatis di tablet `768px–1023px`, expanded di desktop), **Global `CommandPalette` (`⌘K`)** untuk loncat langsung ke sandbox atau aksi cepat, serta tema **Dark / Light Mode** bebas-FOUC.
- **Monitoring Real-Time & Historis**:
  - **Fleet Overview (`/`)**: KPI summary (`StatCard`), filter multi-akun/org/state/search tersimpan di URL, update real-time via **SSE**, *row selection* & aksi massal (`Run Command`, `Wake Selected`), ID sandbox terpotong dengan tombol salin instan, **tampilan Card di mobile (`< 768px`)** & **Tabel sortable di tablet/desktop (`>= 768px`)**.
  - **VM Detail Inspector (5 Tab)**: grafik metrik 15m–24h (CPU, RAM, Network, Disk I/O, GPU) dengan palet `--chart-1..5`, kapasitas disk dinamis sesuai `mountPath` beserta warning level, daftar proses sortable (`live`/`last-seen`), serial console log + 20 operasi terakhir, serta ports & diagnostics (`lastOom`, `lastError`, `abuseLock`).
  - **Exposed Ports & Publishing (`/ports`)**: kelola langsung publish HTTP/TCP (`1024..65535`), mode akses `Public` / `Private` (dengan **One-Time Token Reveal** bermasker & kebijakan Zero-Leak), Edit, **Rotate Token**, Unpublish, kuota `X/16`, quick-wake pada badge offline `503`, serta tampilan `List | Grouped by VM` dari menu **Ports** maupun tab **Ports & Details** di **VM Detail**.
  - **Multi-VM Shell Commands (`/commands`)**: eksekusi perintah shell ke satu atau banyak sandbox sekaligus secara *detached* di server dengan live streaming **SSE** (`stdout`/`stderr`), opsi **`Wake & Run`**, pembatalan penuh (`Cancel All`) maupun per-VM (`Stop`), kebijakan Zero-Leak untuk `envs` & `stdin`, serta histori **`Runs`** & **`Saved / Pinned`** dengan Re-Run (`Same VMs` / `New VMs`).
- **Kontrol Lifecycle Aman**: 1-klik **Start** & **Resume/Wake**, konfirmasi **Pause** & **Stop** (termasuk checkbox eksplisit **Force Stop `now=true`**; tanpa Delete VM), tombol massal **`Wake All (N)`** mengikuti filter aktif, dan otomatis adaptif untuk API key read-only.
- **Manajemen Akun Hybrid & Zero-Export**: Tambah akun **Single** maupun **Bulk Import** (CSV/plain-text/JSON/YAML + file upload + *partial success*) dari UI, seeding ENV/YAML (`ACCOUNTS_SEED_MODE=sync|bootstrap`), enkripsi **AES-256-GCM** (`APP_KEY`), deteksi duplikat via `HMAC-SHA256`, kebijakan Zero-Export write-only, serta proteksi login opsional (`APP_PASSWORD`).
- **Conditional Debug Logging**: File log harian `logs/log-yyyy-mm-dd.log` (mengikuti `TZ`, auto-prune 7 hari) **hanya** dibuat dan ditulis ketika `APP_ENV=DEBUG`.

## Quick Start Deployment (Docker GHCR — `amd64` & `arm64`)

Lihat panduan lengkap langkah demi langkah di **[docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md)**.

```bash
cp .env.example .env
# Set APP_KEY (openssl rand -hex 32) dan opsional APP_PASSWORD di .env
docker compose up -d
```

Akses dashboard di `http://localhost:8080`.

## Pengembangan Lokal & Build

```bash
# Jalankan seluruh pengujian (Go vet + race tests + Kumi lint + typecheck + Vitest & axe)
make test

# Build binary penuh dengan embedded React SPA
make build

# Cross-compile static binary linux/amd64 & linux/arm64
make build-all

# Build image Docker lokal
make docker-local

# Build multi-arch Docker image (linux/amd64, linux/arm64) via buildx
make docker-multiarch
```

## Dokumentasi Proyek
- **[Panduan Pengguna Deployment GHCR](docs/DEPLOYMENT_GUIDE.md)**
- [Spesifikasi Teknis (SPEC)](docs/SPEC.md)
- [Milestone & Task Tracker](docs/TASKS.md)
- [Handoff Log](docs/HANDOFF.md)
- [Changelog](CHANGELOG.md)
