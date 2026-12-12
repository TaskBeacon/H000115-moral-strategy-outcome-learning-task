# CHANGELOG

## Unreleased — 2026-12-12

- Preserved the configured seed through enrollment. Earlier builds could assign different environments from desktop sessions with the same participant ID.
- Clipped each adjustment before the next key. Added confirmed rating RT, capture-limit flags, outcome stimulus identity, session provenance and closing onset trigger 60.
- Added a two-item demo covering opposite action framings and regression tests for materials, assignment, rating boundaries and omissions.

## [0.1.0] - 2026-08-29

### Added

- Added the full 13-dilemma browser port of canonical T000115.
- Added exact SHA-256 environment assignment, action-to-strategy coding, deterministic contingent outcome selection, both integer rating loops, structured reduced data, unit tests, and source-to-web alignment notes.
- Synchronized all Chinese scenarios, questions, and 52 outcome narratives from the stable canonical task.
- Added a pure-TypeScript SHA-256 fallback for local non-secure origins and matched the canonical choice-timeout notice stage.
