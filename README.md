# Moral Strategy Outcome-Learning Task — Web

Browser companion for canonical [T000115](https://github.com/TaskBeacon/T000115-moral-strategy-outcome-learning-task), running on the shared `psyflow-web` jsPsych runtime.

![Task flow](task_flow.png)

## Paradigm

One participant is assigned to one stable learning environment and completes the fixed 13-dilemma Experiment 1 sequence. Every trial presents a realistic moral dilemma, a 0–100 moral-rightness rating initialized at 50, a Yes/No action choice, deterministic choice-contingent feedback, and a −100–100 outcome rating initialized at 0. The proposed action is CBR-consistent in eight dilemmas and rule-consistent in five, so action responses are converted to strategies before feedback is resolved.

## Run in the shared preview

```powershell
cd E:\Taskbeacon\psyflow-web
npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173/?task=H000115-moral-strategy-outcome-learning-task`.

The demo uses fictional participant details and the first and fifth dilemmas, retaining source item numbers 1 and 5. Press Space to start. On each scale, use Left/Right for one point or PageDown/PageUp for ten and Space to confirm. Press F for Yes or J for No. Choosing F twice shows opposite outcome valences. Press Space on the summary to finish.

## Export and interpretation

The demo produces two reduced rows with `run_mode=demo` and `synthetic_fixture=true`. Participant sessions produce 13 rows with `run_mode=human` and `synthetic_fixture=false`. Each row includes `subject_id`, `schedule_seed`, environment and the displayed `outcome_stim_id`. Enrollment preserves seed 115115 for SHA-256 assignment with the subject ID. Subject 115 receives rule success. Earlier builds could overwrite the seed during enrollment. Use the recorded environment when analyzing older sessions.

Rating RT is the sum of key response times in seconds through confirmation. Adjustments clip at each endpoint. Unconfirmed ratings are null, with separate `*_rating_timed_out` and `*_rating_step_limit` flags for time and the 205-capture ceiling. After a missing choice the assigned reinforcement rule remains known, but no outcome is shown. Strategy, valence, alignment and evaluation are null, and the skipped evaluation is never counted as a timeout.

## Validation

```powershell
cd E:\Taskbeacon\psyflow-web
npm run generate:tasks
npx tsc --noEmit -p ..\H000115-moral-strategy-outcome-learning-task\tsconfig.json
npx vitest run --config ..\H000115-moral-strategy-outcome-learning-task\vitest.config.js
```

See `transfer_node.md` for the Python-to-web alignment matrix. The exact Chinese materials are in `config/materials.yaml` and remain subordinate to canonical T000115.

## Evidence

- Maier, Cheung, and Lieder (2025), *Nature Human Behaviour*: https://doi.org/10.1038/s41562-025-02271-w
- Open materials: https://osf.io/4up5z/

