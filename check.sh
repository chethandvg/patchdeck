#!/usr/bin/env bash
# SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
# SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
#
# The whole local check list, in order. Stops at the first failure.
# Usage: bash check.sh            (after npm ci)
set -euo pipefail
cd "$(dirname "$0")"
step() { printf '\n== %s\n' "$*"; }
step "type check (tsc on the typed comments)"; npx tsc -p jsconfig.json
step "unit tests (Node; the real engine in WebAssembly)"; npm test --silent
step "JSON Schemas (schema/*.schema.json are what the code says)"; node scripts/schema.mjs --check
EK="$(command -v ek || echo ../.venv/Scripts/ek)"
step "claims ledger (ek validate; the README's table is up to date)"; "$EK" validate claims.yaml && "$EK" readme-table --check claims.yaml README.md
step "licences of every installed package"; node scripts/licences.mjs | tail -1
step "licence texts of the crates built into the analysis and the engine (public/licenses/analysis.txt and engine.txt, against cargo)"; node scripts/notices.mjs --check
step "pack the app (Vite)"; npx vite build
step "browser tests (Chromium, Firefox, WebKit) on the packed app"; node tests/browser/run.mjs
step "all checks passed"
