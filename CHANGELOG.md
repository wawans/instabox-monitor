# Changelog

Semua perubahan penting pada proyek **InstaBox Monitor** dicatat dalam file ini mengikuti format [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) dan Conventional Commits.

## [Unreleased]

### Phase 8 — Ground-Up Frontend Rebuild on Kumi `v0.4.0`
- Membangun ulang seluruh SPA `web/` dari nol menggunakan desain sistem **Kumi `v0.4.0`** (Base UI `@base-ui/react`, Tailwind CSS v4 OKLCH semantic tokens, `@phosphor-icons/react`, serta `@tanstack/react-table` v9) dengan menginstal ~40 komponen terkurasi ke `web/src/components/ui/` (tanpa `lucide-react`, tanpa Radix, tanpa `dark:` override di komponen, dan tanpa dependensi `shiki` agar ukuran binary Go tetap ~14 MB).
- Meng-upgrade navigasi menjadi **collapsible Kumi `Sidebar` (`⌘B`, mobile overlay drawer `< 768px`, auto-collapse icon rail di tablet `768px–1023px`)** dengan badge live, status SSE, tautan repositori GitHub & versi server (`/api/health`), toggle tema bebas-FOUC, dan **Global `CommandPalette` (`⌘K`)** untuk loncat langsung ke VM mana pun atau menjalankan aksi cepat.
- Memindahkan manajemen server-state ke **`@tanstack/react-query`** dengan satu jembatan invalidasi SSE terpusat (`useSSE` + `ActiveOpsProvider`) dan `useCommandStream` terpisah untuk streaming output perintah shell, serta notifikasi `ToastProvider` global.
- Merestrukturisasi halaman monolitik menjadi arsitektur modular per fitur (`web/src/features/{auth,fleet,vm-detail,ports,commands,accounts}`) dengan *route-level code splitting* (`React.lazy` + `manualChunks`), Kumi `DataTable` (termasuk *row selection* + aksi massal, ID VM terpotong + tombol salin, dan tabel proses sortable), grafik Recharts berbasis token `--chart-1..5` yang konsisten di Light & Dark Mode, seluruh dialog berbasis `LayerDialog` / `DeleteResourceDialog`, serta pengungkapan token privat satu-kali via `ClipboardText` bermasker.
- Menambahkan gerbang kualitas otomatis frontend: `pnpm lint:kumi` (validasi aturan desain sistem Kumi pada 91 file sumber) dan suite **Vitest + Testing Library + `vitest-axe`** (8 file uji, 59 test lulus, 0 pelanggaran aksesibilitas), terintegrasi ke `Makefile` dan `.github/workflows/docker-publish.yml`, serta menyelesaikan seluruh 9 temuan hasil QA E2E multi-perangkat (Mobile, Tablet, Desktop, Light & Dark).

### Phase 7 — Multi-VM Shell Command Execution (`Commands`)
- Menambahkan dukungan eksekusi perintah shell ke satu atau beberapa VM sekaligus melalui `POST /v1/machines/{id}/exec` (`ExecMachine` & `ExecMachineStream` SSE di `internal/instabox/`).
- Menambahkan `internal/execmgr/` untuk eksekusi detached di backend (`rootCtx`) dengan live streaming SSE per-job (`/api/commands/jobs/{jobId}/stream`) sehingga menutup atau me-refresh browser tidak membatalkan perintah.
- Menambahkan opsi **`Wake & Run`** (otomatis membangunkan VM `stopped`/`suspended` sebelum menjalankan perintah), pembatalan penuh (**`Cancel All`**) maupun pembatalan tunggal per-VM (**`Stop`**), serta **Zero-Leak** pada `envs` dan `stdin` (hanya menyimpan `env_names_json` dan `has_stdin` di SQLite).
- Menambahkan tabel SQLite `command_jobs` & `command_job_targets` beserta halaman UI **`Commands` (`/commands`)** dengan composer, quick presets, selector multi-VM, output viewer accordion per-VM (`stripAnsi`), serta histori **`Runs`** & **`Saved / Pinned`** (ter-deduplikasi) dengan tombol Re-Run **`Same VMs`** maupun **`New VMs`**.

### Phase 6.1 — Ports Refinement, Fleet UI Polish, RFC 3339 Metrics & Account Sync Fixes
- Memperbaiki jumlah `VMs` & `Running` yang tetap `0` pada halaman **Accounts** setelah sinkronisasi: menambahkan `GetOrg` (`GET /v1/orgs/{id}`) untuk limits/kuota, menggabungkan hitungan VM live (mencakup sandbox **free** dan **paid** serta `allocatedDiskGiB`) dari snapshot poller ke `GET /api/accounts`, `GET /api/fleet`, & `GET /api/accounts/.../vms/...`, mengubah `POST /api/accounts/{id}/sync` & `POST /api/fleet/sync` agar menunggu sinkronisasi selesai (`SyncAndWait`), serta menambahkan auto-refresh SSE (`fleetGeneratedAt`) dan animasi spinner Sync pada `AccountsPage`.
- Memperbaiki error `since must be an RFC 3339 time` pada VM Detail Metrics dan background poller live telemetry melalui `instabox.NormalizeMetricsSince` (otomatis mengonversi `2m`/`15m`/`1h`/`6h`/`24h` ke timestamp RFC 3339 UTC dengan clamp maks `23h59m30s`) serta mereset error banner saat berpindah tab di VM Detail.
- Menambahkan sinkronisasi cache port per-VM saat membuka tab Ports & Details (`ReplaceMachineCachedPorts`) sambil menjaga kebijakan Zero-Leak token dan menghindari broadcast SSE duplikat.
- Meng-upgrade UX menu **Ports (`/ports`)** dan **VM Detail**: komponen `PortEndpoint` untuk TCP SNI (`openssl`/`psql` snippet tanpa broken link `tls://`), deteksi port duplikat & `maxLength=100` pada `PublishPortModal`, toggle `Show VMs with 0 ports`, quick 1-klik `Start VM`/`Wake VM` di sebelah badge `503`, toast feedback aksi port, kolom `Created`, serta sorting kolom tabel.
- Menghilangkan `vm.orgName` (email personal org) dari tampilan daftar VM pada **Fleet (`/`)** (Mobile Card & Desktop Table) dengan tetap mempertahankan `vm.accountName` dan dropdown filter `All Orgs`.

### Phase 6 — Port Publishing & Management
- Menambahkan dukungan publish, edit (`name`/`access`), rotasi token privat (`rotateToken`), dan unpublish port pada REST client InstaBox (`ListMachinePorts`, `PublishPort`, `UnpublishPort`).
- Menambahkan `UpsertCachedPort` dan `RemoveCachedPort` pada `poller.Manager` dengan kebijakan **Zero-Leak**: `token` dan `tokenUrl` selalu dihapus dari memory cache, SQLite `account_snapshots`, `activity_events`, maupun seluruh endpoint `GET`.
- Menambahkan endpoint API internal `GET/POST /api/accounts/{accountId}/vms/{machineId}/ports` dan `DELETE /api/accounts/{accountId}/vms/{machineId}/ports/{port}`, memperkaya `GET /api/ports` (`orgId`, `orgName`, `canWrite`, `readOnly`), serta validasi port `1024..65535`, reserved port (`5901`/`6768`), `tcp + private`, dan adaptif `403 missing_scope`.
- Meng-upgrade halaman **Ports (`/ports`)** dengan 4 kartu KPI, filter persisten di URL, chip akun, toggle tampilan **`List | Grouped by VM`**, mode responsif mobile/desktop, modal **`PublishPortModal`** (termasuk kuota `X/16` & **One-Time Private Token Reveal**), rotasi token, dan konfirmasi unpublish.
- Meng-upgrade tab **Ports & Details** di **VM Detail** dengan tombol Publish Port, Edit, Rotate Token, Unpublish, dan tautan `Manage in Ports →`.

### Phase 5 — Multi-Arch Docker, GitHub Workflow (GHCR) & Deployment User Guide
- Menambahkan multi-stage `Dockerfile` (`linux/amd64` & `linux/arm64`, distroless non-root ~24.9 MB, built-in `-healthcheck`) dan `.dockerignore`.
- Menambahkan GitHub Actions workflow `.github/workflows/docker-publish.yml` untuk test otomatis serta build & publish image multi-arch ke `ghcr.io/wawans/instabox-monitor`.
- Menambahkan `docker-compose.yml` (GHCR), `docker-compose.local.yml`, `Makefile`, dan `scripts/build-multiarch.sh`.
- Menambahkan panduan pengguna deployment GHCR lengkap di `docs/DEPLOYMENT_GUIDE.md` serta pembaruan final `README.md`.
- Menyesuaikan permission file log debug ke `0644` agar mudah dibaca dari host saat bind-mount `/app/logs` di container distroless non-root.

### Phase 4 — Frontend Dashboard SPA (React + Tailwind v4 + Recharts)
- Menambahkan SPA React 19 + TypeScript (English UI, default Dark Mode + toggle Light Mode) ter-embed ke binary Go.
- Menambahkan halaman Fleet Overview dengan **Card view di mobile** & **Tabel sortable di tablet/desktop**, tombol lifecycle 1-klik Start/Resume, modal Pause/Stop (dengan opsi Force Stop), serta tombol massal `Wake All (N)` mengikuti filter aktif.
- Menambahkan halaman VM Detail 5 tab (Metrics `15m`–`24h` CPU/RAM/Net/Disk I/O/GPU, Disk, Processes, Console Logs & Operations, Ports & Diagnostics), halaman Public Ports, halaman Login (`APP_PASSWORD`), serta halaman Accounts dengan modal **Single & Bulk Import** (CSV/JSON/YAML + upload) dan banner pemulihan `Auto-Disabled (401)` / `Key Error`.

### Phase 3 — Background Poller, SSE, Auth & Backend REST API
- Menambahkan isolated per-account Background Poller dengan startup freshness check, tiered metrics polling, non-blocking `key_error`, auto-disable setelah *N* kali `401`, dan SSE broker (`/api/events`).
- Menambahkan optional session auth (`APP_PASSWORD`/`APP_USERNAME`) dengan rate limiter login dan cookie `HttpOnly`.
- Menambahkan REST API lengkap termasuk `POST /api/accounts/bulk` (*partial success*, `api_key_hash` duplicate skip), `POST /api/fleet/wake-all`, kontrol lifecycle adaptif + Force Stop, dan entrypoint `cmd/server` dengan `-healthcheck` & embedded `time/tzdata`.

### Phase 2 — InstaBox REST API Client
- Menambahkan tipe data OpenAPI InstaBox lengkap (`internal/instabox/types.go`) dan structured `APIError`.
- Menambahkan HTTP client `X-API-Key` (`internal/instabox/client.go`) dengan auto-pagination cursor, `Idempotency-Key`, Force Stop `?now=true`, dan long-poll `GetOperation`.
- Menambahkan mock test suite lengkap berbasis `httptest.NewServer`.

### Phase 1 — Core Infrastructure, Conditional Logger, Crypto & SQLite Store
- Menambahkan parser konfigurasi env (`APP_KEY`, `APP_PASSWORD`, `APP_ENV`, `POLL_INTERVAL_SECONDS`, `METRICS_POLL_INTERVAL_SECONDS`, `ACCOUNT_MAX_AUTH_FAILURES`, `ACCOUNTS_SEED_MODE`).
- Menambahkan conditional daily file logger `logs/log-yyyy-mm-dd.log` (khusus `APP_ENV=DEBUG`, TZ-aware, auto-prune 7 hari).
- Menambahkan modul enkripsi AES-256-GCM (`APP_KEY` + `.master.key` fallback) dan keyed `HMAC-SHA256` hash (`api_key_hash`) untuk deteksi duplikat Zero-Export.
- Menambahkan persistence SQLite pure-Go (`modernc.org/sqlite` WAL) untuk `accounts`, `account_snapshots`, `sessions`, dan `activity_events`.
- Menambahkan hybrid seeder (`INSTABOX_ACCOUNTS_JSON` / `INSTABOX_ACCOUNTS_FILE`) dengan mode `sync` & `bootstrap` serta proteksi akun UI.

### Phase 0 — Bootstrap & Spec-Driven Development
- Inisialisasi repositori Git dengan konvensi branch per fase dan `.gitignore` ketat untuk kredensial, database, dan file log.
- Menyusun spesifikasi arsitektur lengkap (`docs/SPEC.md`), milestone tracker (`docs/TASKS.md`), dan dokumen handoff (`docs/HANDOFF.md`).
- Menambahkan bootstrap `go.mod`, `.env.example`, dan `accounts.example.yaml`.
