import {
  StimBank,
  SubInfo,
  TaskSettings,
  TrialBuilder,
  mountTaskApp,
  next_trial_id,
  parsePsyflowConfig,
  reset_trial_counter,
  set_trial_context,
  type CompiledTrial,
  type ReducedTrialRow
} from "psyflow-web";

import configText from "./config/config.yaml?raw";
import materialsText from "./config/materials.yaml?raw";
import { runTrial } from "./src/run_trial";
import { assignEnvironment, buildSchedule, summarizeTrials, type SettingsView } from "./src/utils";

const TASK_ID = "H000115-moral-strategy-outcome-learning-task";

async function loadConfig() {
  const base = parsePsyflowConfig(configText, import.meta.url);
  const materials = parsePsyflowConfig(materialsText, import.meta.url);
  return {
    task_config: { ...base.task_config, ...materials.task_config },
    stim_config: { ...base.stim_config, ...materials.stim_config },
    subform_config: base.subform_config,
    trigger_config: base.trigger_config
  };
}

function excludedTrial(id: string, trialIndex: number): TrialBuilder {
  return new TrialBuilder({ trial_id: id, block_id: id, trial_index: trialIndex, condition: id }).excludeFromReduced();
}

function signal(id: string, trigger: number, index: number): CompiledTrial {
  const trial = excludedTrial(id, index);
  const unit = trial.unit(id);
  set_trial_context(unit, {
    trial_id: id,
    phase: id,
    deadline_s: 0.001,
    valid_keys: [],
    block_id: id,
    condition_id: id,
    task_factors: { stage: id },
    stim_id: null
  });
  unit.show({ duration: 0.001, onset_trigger: trigger });
  return trial.build();
}

function waitScreen(
  stimBank: StimBank,
  id: string,
  stimId: string,
  index: number,
  values: (rows: ReducedTrialRow[]) => Record<string, unknown>,
  onsetTrigger: number | null = null
): CompiledTrial {
  const trial = excludedTrial(id, index);
  const unit = trial.unit(id).addStim((_snapshot, runtime) =>
    stimBank.get_and_format(stimId, values(runtime.getReducedRows()))
  );
  set_trial_context(unit, {
    trial_id: id,
    phase: id,
    deadline_s: null,
    valid_keys: ["space"],
    block_id: id,
    condition_id: id,
    task_factors: { stage: id },
    stim_id: stimId
  });
  unit.waitAndContinue({ keys: ["space"], onset_trigger: onsetTrigger });
  return trial.build();
}

async function buildTrials(
  subjectData: Record<string, string | number>,
  settings: SettingsView,
  stimBank: StimBank
): Promise<CompiledTrial[]> {
  reset_trial_counter();
  const triggers = settings.triggers as Record<string, number>;
  const environment = await assignEnvironment(
    subjectData.subject_id,
    Number(settings.overall_seed),
    settings.environments as string[]
  );
  const demo = subjectData.preview_mode === "demo";
  const schedule = buildSchedule(settings, environment, demo);
  const trials: CompiledTrial[] = [
    signal("experiment_start", triggers.exp_onset, -2),
    waitScreen(stimBank, "instruction", "instruction_text", -1, () => ({ total_trials: schedule.length })),
    signal("block_start", triggers.block_onset, 0)
  ];
  schedule.forEach((plan, index) => {
    const trial = new TrialBuilder({
      trial_id: next_trial_id(),
      block_id: "moral_learning",
      trial_index: index + 1,
      condition: plan.item_id
    });
    trial.setTrialState("subject_id", String(subjectData.subject_id));
    trial.setTrialState("run_mode", demo ? "demo" : "human");
    trial.setTrialState("synthetic_fixture", demo);
    trial.setTrialState("schedule_seed", settings.overall_seed);
    runTrial(trial, plan, { settings, stimBank, block_idx: 0 });
    trials.push(trial.build());
  });
  trials.push(
    signal("block_end", triggers.block_end, schedule.length + 1),
    waitScreen(stimBank, "good_bye", "good_bye_text", schedule.length + 2, summarizeTrials, triggers.good_bye_onset),
    signal("experiment_end", triggers.exp_end, schedule.length + 3)
  );
  return trials;
}

export async function main(root: HTMLElement) {
  const parsed = await loadConfig();
  const settings = TaskSettings.from_dict(parsed.task_config) as SettingsView;
  settings.triggers = parsed.trigger_config;
  const stimBank = new StimBank(parsed.stim_config);
  return mountTaskApp({
    root,
    task_id: TASK_ID,
    task_name: "Moral Strategy Outcome-Learning Task",
    task_description: "Browser companion for canonical T000115, preserving the fixed 13-dilemma sequence, stable outcome-learning environment, strategy coding, and two integer rating scales.",
    settings,
    subInfo: new SubInfo(parsed.subform_config),
    stimBank,
    buildTrials: (subjectData) => buildTrials(subjectData, settings, stimBank)
  });
}

export default main;
