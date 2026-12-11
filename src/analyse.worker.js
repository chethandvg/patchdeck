// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The worker that analyses tracks: track-analysis's own worker (its WebAssembly build), which answers
// { id, sampleRate, channels, maxSeconds } with { id, progress } while it works, then { id, result }
// or { id, error }. The page starts it (analysis.js) and ends it once its tracks are done, since
// WebAssembly memory never shrinks.
import "@chethandvg/track-analysis/worker";
