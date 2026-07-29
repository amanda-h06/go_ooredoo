# System Monitor (Ooredoo Internship Project)

A full-stack system monitoring tool: a Go client collects CPU/memory/disk usage %
from a machine and sends it over TCP to a Go server, which stores readings in
SQLite. A REST API and React frontend let you view, filter, chart, and export
that data.

## Architecture

- **`client/`** — collects system stats every 30s, sends them to the server over TCP.
- **`tcp_server/`** — receives client data, stores it in `monitoring.db` (SQLite via `modernc.org/sqlite`).
- **`models/`** — shared `SystemInfo` struct used by both client and server.
- **`api/`** — REST API serving data from `monitoring.db` to the frontend, as well as auth and Excel export.
- **`frontend/`** — React (Vite) single-page app: login, server list, per-server charts/table, admin user creation, Excel export.

## Requirements

- Go 1.26+
- Node.js + npm
- SQLite is embedded (no separate install needed) via `modernc.org/sqlite`

## Running it

**1. Start the TCP server** (collects and stores readings):
```bash
go run ./tcp_server
```
Creates `monitoring.db` in the current directory on first run, along with a
default admin account (`admin` / `admin123` — change this after first login).

**2. Start the client** (on the machine you want to monitor):
```bash
go run ./client
```
Edit the target IP in `client/main.go` (`net.Dial("tcp", "<server-ip>:8080")`)
to point at wherever the server is running.

**3. Start the REST API**:
```bash
go run ./api
```
Listens on `:8081`. Requires `monitoring.db` to already exist (run the TCP
server at least once first).

**4. Start the frontend**:
```bash
cd frontend
npm install
npm run dev
```
Opens on `http://localhost:5173`.

## Features

- **Live monitoring**: client reports every 30s; frontend polls every 10s while viewing a server.
- **Per-server view**: line charts (CPU / Memory / Disk / combined) and a paginated table.
- **Time-range filter**: last 1h / 6h / 12h / all time.
- **Authentication**: JWT-based login. Only admins can create new accounts (`/create-user`).
- **Excel export**: exports the currently-selected time range to a `.xlsx` file with
  one sheet per metric (CPU / Memory / Disk) plus a combined sheet, each with its own chart.

## Deployment notes

- The TCP server has been run as a `systemd` service on AlmaLinux — see
  `/etc/systemd/system/` unit files for the service definition if deploying there.
- If running under SELinux in `Enforcing` mode, freshly built binaries may hit
  `permission denied` — either `restorecon` the binary or set SELinux to
  `permissive` in `/etc/selinux/config`.

## Known limitations / things to revisit

- JWT secret is hardcoded in `tcp_server/database/auth.go` — fine for now,
  should be an environment variable for any real deployment.
- Default admin password (`admin123`) should be changed immediately after first login.
- Timestamps are stored as local server time (not UTC) — cross-timezone deployments
  should account for this when interpreting "last N hours" filtering.