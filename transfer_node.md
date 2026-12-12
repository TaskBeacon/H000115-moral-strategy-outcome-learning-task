# T000115 → H000115 transfer notes

| Area | Canonical T000115 | Web H000115 | Status |
|---|---|---|---|
| Materials | `config/materials.yaml`, 13 scenarios/questions and 52 outcomes | Exact synchronized copy | Aligned |
| Order | Fixed 13-item Experiment 1 order | Same order | Aligned |
| Environment | SHA-256 of `seed:subject_id`, first 8 bytes modulo 2 | Same algorithm via Web Crypto, with an exact pure-TypeScript fallback for non-secure local origins | Aligned |
| Strategy coding | Yes/No crossed with item `action_strategy` | Same conversion | Aligned |
| Feedback | Strategy × environment deterministically selects valence and narrative | Same mapping and config stimulus IDs | Aligned |
| Moral rating | Integer 0–100, initial 50; ±1/±10; Space confirms | Same controls, range, initial value, ceiling | Aligned |
| Choice | F=Yes, J=No | Same | Aligned |
| Outcome rating | Integer −100–100, initial 0; ±1/±10; Space confirms | Same controls, range, initial value, ceiling | Aligned |
| Data | Trial row with strategy, environment, valence, ratings | Same core reduced fields plus raw web stage rows | Aligned |
| Lifecycle | PsychoPy windows and serial/mock triggers | Browser stages and runtime trigger metadata | Platform-specific |

The browser task is derived output. Behavioral changes must be made first in T000115 and then synchronized here.

## December 2026 audit

Both platforms preserve seed 115115 before hashing the subject ID. Older enrollment routines could overwrite the seed differently across platforms. The demo selects source items 1 and 5 and marks both rows synthetic. Human sessions retain the full fixed order. Per-key clipping and cumulative confirmed RT apply to both scales. Skipped evaluation, timeout and key-capture limit are separate cases.

## Historical validation record (initial release)

- `taps-validate` (web profile): 5 PASS, 0 WARN, 0 FAIL.
- TypeScript typecheck and three task-specific Vitest tests: PASS.
- Shared production site build: PASS (116 HTML tasks discovered).
- Static-browser run, participant 115: all 13 reduced trials completed, 46 raw stage rows, no warnings or errors. The first item was visually inspected through moral rating, F/J choice, contingent negative outcome, and outcome rating.
