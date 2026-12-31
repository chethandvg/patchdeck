#!/usr/bin/env bash
# SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
# SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
#
# The whole local check list, in order. Stops at the first failure.
# Usage: bash check.sh            (after npm ci; PATCHDECK_SHOTS=1 writes the browser tests' pictures to _shots/)
# The steps run one after another: those beside the two sets of tests take about 6 s together (5.6 s measured).
# Inside the two sets what measures no time runs side by side, and what measures time runs alone (package.json;
# tests/browser/queue.mjs).
set -euo pipefail
cd "$(dirname "$0")"
step() { printf '\n== %s\n' "$*"; }
step "type check (tsc on the typed comments)"; npx tsc -p jsconfig.json
step "unit tests (Node; the real engine in WebAssembly), the files side by side"; npm run test:side --silent
step "the unit test that times the engine's blocks, with nothing beside it"; npm run test:time --silent
step "JSON Schemas (schema/*.schema.json are what the code says)"; node scripts/schema.mjs --check
step "text table (every key used and there; the pages show its words)"; node scripts/text.mjs --check
EK="$(command -v ek || echo ../.venv/Scripts/ek)"
step "documents (every link, heading, example and piece of code shown, here and in the libraries beside this folder)"; node scripts/docs.mjs . ../design-system ../web-audio-kit ../track-analysis ../mixing-core
step "claims ledger (ek validate; the README's table is up to date)"; "$EK" validate claims.yaml && "$EK" readme-table --check claims.yaml README.md
step "licences of every installed package"; node scripts/licences.mjs | tail -1
step "licence texts of the crates built into the analysis and the engine (public/licenses/analysis.txt and engine.txt, against cargo)"; node scripts/notices.mjs --check
step "pack the app (Vite)"; npx vite build
step "browser tests (Chromium, Firefox, WebKit) on the packed app"; node tests/browser/run.mjs
step "all checks passed"
