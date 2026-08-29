import {
  set_trial_context,
  type StimBank,
  type StimRef,
  type TrialBuilder,
  type TrialSnapshot
} from "psyflow-web";

import {
  choiceAnswer,
  choiceStrategy,
  outcomeForSnapshot,
  ratingLabel,
  ratingResponses,
  ratingValue,
  remainingRatingTime,
  shouldRunRating,
  type RatingScale,
  type SettingsView,
  type TrialPlan
} from "./utils";

function addRating(
  trial: TrialBuilder,
  plan: TrialPlan,
  options: { settings: SettingsView; stimBank: StimBank },
  spec: {
    prefix: "moral_judgment" | "outcome_evaluation";
    narrative: string | ((snapshot: TrialSnapshot) => StimRef | null);
    prompt: string;
    scaleStim: string;
    scale: RatingScale;
    deadline: number;
    onsetTrigger: number | ((snapshot: TrialSnapshot) => number | null);
    timeoutTrigger: number;
    responseTriggers: Record<string, number>;
    enabled?: (snapshot: TrialSnapshot) => boolean;
  }
) {
  const { settings, stimBank } = options;
  const keys = settings.rating_keys as Record<string, string>;
  const validKeys = [keys.decrement, keys.increment, keys.coarse_decrement, keys.coarse_increment, keys.confirm];
  const maxSteps = Number(settings.max_adjustment_steps);
  for (let stepIndex = 0; stepIndex < maxSteps; stepIndex += 1) {
    const label = ratingLabel(spec.prefix, stepIndex);
    const current = (snapshot: TrialSnapshot) =>
      stimBank.get_and_format("rating_value", {
        value: ratingValue(snapshot, spec.prefix, stepIndex, spec.scale, keys)
      });
    const unit = trial.unit(label).addStim(
      typeof spec.narrative === "string" ? stimBank.get(spec.narrative) : spec.narrative,
      stimBank.get(spec.prompt),
      stimBank.get(spec.scaleStim),
      current,
      stimBank.get("rating_hint")
    ).when((snapshot) =>
      (spec.enabled?.(snapshot) ?? true) &&
      shouldRunRating(snapshot, spec.prefix, stepIndex, keys, spec.deadline)
    );
    set_trial_context(unit, {
      trial_id: trial.trial_id,
      phase: spec.prefix,
      deadline_s: spec.deadline,
      valid_keys: validKeys,
      block_id: trial.block_id,
      condition_id: plan.item_id,
      task_factors: {
        item_id: plan.item_id,
        item_index: plan.item_index,
        environment: plan.environment,
        action_strategy: plan.action_strategy,
        stage: spec.prefix,
        step_index: stepIndex + 1
      },
      stim_id: spec.prefix
    });
    unit.captureResponse({
      keys: validKeys,
      duration: (snapshot) => remainingRatingTime(snapshot, spec.prefix, stepIndex, spec.deadline),
      onset_trigger: stepIndex === 0 ? spec.onsetTrigger : null,
      response_trigger: spec.responseTriggers,
      timeout_trigger: spec.timeoutTrigger,
      terminate_on_response: true
    }).to_dict();
  }
}

export function runTrial(
  trial: TrialBuilder,
  plan: TrialPlan,
  options: { settings: SettingsView; stimBank: StimBank; block_idx: number }
) {
  const { settings, stimBank } = options;
  const triggers = settings.triggers as Record<string, number>;
  const ratingKeys = settings.rating_keys as Record<string, string>;
  const choiceKeys = settings.choice_keys as Record<string, string>;
  const moralScale = settings.moral_rating as unknown as RatingScale;
  const outcomeScale = settings.outcome_rating as unknown as RatingScale;

  trial.setTrialState("condition_id", plan.item_id);
  trial.setTrialState("item_id", plan.item_id);
  trial.setTrialState("item_index", plan.item_index);
  trial.setTrialState("environment", plan.environment);
  trial.setTrialState("action_strategy", plan.action_strategy);
  trial.setTrialState("block_idx", options.block_idx);

  addRating(trial, plan, { settings, stimBank }, {
    prefix: "moral_judgment",
    narrative: plan.scenario_stim,
    prompt: "moral_rating_prompt",
    scaleStim: "moral_scale_labels",
    scale: moralScale,
    deadline: Number(settings.moral_rating_deadline_s),
    onsetTrigger: triggers.moral_judgment_onset,
    timeoutTrigger: triggers.moral_timeout,
    responseTriggers: {
      [ratingKeys.decrement]: triggers.moral_decrement,
      [ratingKeys.increment]: triggers.moral_increment,
      [ratingKeys.coarse_decrement]: triggers.moral_coarse_decrement,
      [ratingKeys.coarse_increment]: triggers.moral_coarse_increment,
      [ratingKeys.confirm]: triggers.moral_confirm
    }
  });

  const decision = trial.unit("decision_choice").addStim(
    stimBank.get(plan.question_stim),
    stimBank.get("choice_yes"),
    stimBank.get("choice_no")
  );
  set_trial_context(decision, {
    trial_id: trial.trial_id,
    phase: "decision_choice",
    deadline_s: Number(settings.choice_deadline_s),
    valid_keys: [choiceKeys.yes, choiceKeys.no],
    block_id: trial.block_id,
    condition_id: plan.item_id,
    task_factors: {
      item_id: plan.item_id,
      item_index: plan.item_index,
      environment: plan.environment,
      action_strategy: plan.action_strategy,
      stage: "decision_choice"
    },
    stim_id: `${plan.question_stim}+choice_yes+choice_no`
  });
  decision.captureResponse({
    keys: [choiceKeys.yes, choiceKeys.no],
    duration: Number(settings.choice_deadline_s),
    onset_trigger: triggers.choice_onset,
    response_trigger: { [choiceKeys.yes]: triggers.choice_yes, [choiceKeys.no]: triggers.choice_no },
    timeout_trigger: triggers.choice_timeout,
    terminate_on_response: true
  }).to_dict();

  const timeoutNotice = trial.unit("choice_timeout_notice").addStim(
    stimBank.get("choice_timeout_notice")
  ).when((snapshot) => choiceAnswer(snapshot.units.decision_choice?.response, choiceKeys) === null);
  set_trial_context(timeoutNotice, {
    trial_id: trial.trial_id,
    phase: "choice_timeout_notice",
    deadline_s: Number(settings.timeout_notice_s),
    valid_keys: [],
    block_id: trial.block_id,
    condition_id: plan.item_id,
    task_factors: {
      item_id: plan.item_id,
      item_index: plan.item_index,
      environment: plan.environment,
      action_strategy: plan.action_strategy,
      stage: "choice_timeout_notice"
    },
    stim_id: "choice_timeout_notice"
  });
  timeoutNotice.show({ duration: Number(settings.timeout_notice_s) }).to_dict();

  const outcomeNarrative = (snapshot: TrialSnapshot): StimRef | null => {
    const outcome = outcomeForSnapshot(snapshot, plan, choiceKeys);
    if (!outcome || !outcome.answer) return null;
    return stimBank.get(`outcome_${plan.item_id}_${outcome.answer}_${outcome.outcome_valence}`);
  };
  addRating(trial, plan, { settings, stimBank }, {
    prefix: "outcome_evaluation",
    narrative: outcomeNarrative,
    prompt: "outcome_rating_prompt",
    scaleStim: "outcome_scale_labels",
    scale: outcomeScale,
    deadline: Number(settings.outcome_rating_deadline_s),
    onsetTrigger: (snapshot) => {
      const outcome = outcomeForSnapshot(snapshot, plan, choiceKeys);
      return outcome ? triggers[`${outcome.outcome_valence}_outcome_onset`] : null;
    },
    timeoutTrigger: triggers.outcome_timeout,
    responseTriggers: {
      [ratingKeys.decrement]: triggers.outcome_decrement,
      [ratingKeys.increment]: triggers.outcome_increment,
      [ratingKeys.coarse_decrement]: triggers.outcome_coarse_decrement,
      [ratingKeys.coarse_increment]: triggers.outcome_coarse_increment,
      [ratingKeys.confirm]: triggers.outcome_confirm
    },
    enabled: (snapshot) => outcomeForSnapshot(snapshot, plan, choiceKeys) !== null
  });

  trial.finalize((snapshot, _runtime, helpers) => {
    const moralResponses = ratingResponses(snapshot, "moral_judgment", Number(settings.max_adjustment_steps));
    const outcomeResponses = ratingResponses(snapshot, "outcome_evaluation", Number(settings.max_adjustment_steps));
    const moralConfirmed = moralResponses.includes(ratingKeys.confirm);
    const outcomeConfirmed = outcomeResponses.includes(ratingKeys.confirm);
    const answer = choiceAnswer(snapshot.units.decision_choice?.response, choiceKeys);
    const strategy = choiceStrategy(answer, plan.action_strategy);
    const outcome = strategy ? outcomeForSnapshot(snapshot, plan, choiceKeys) : null;
    const row = {
      choice_key: snapshot.units.decision_choice?.response ?? "",
      choice_answer: answer,
      choice_strategy: strategy,
      choice_rt: typeof snapshot.units.decision_choice?.rt === "number" ? snapshot.units.decision_choice.rt : null,
      choice_timed_out: answer === null,
      reinforced_strategy: outcome?.reinforced_strategy ?? null,
      outcome_valence: outcome?.outcome_valence ?? null,
      environment_aligned: outcome?.environment_aligned ?? null,
      moral_rating: moralConfirmed
        ? ratingValue(snapshot, "moral_judgment", Number(settings.max_adjustment_steps), moralScale, ratingKeys)
        : null,
      moral_rating_adjustments: moralResponses.filter((key) => key !== ratingKeys.confirm).length,
      moral_rating_timed_out: !moralConfirmed,
      outcome_rating: outcomeConfirmed
        ? ratingValue(snapshot, "outcome_evaluation", Number(settings.max_adjustment_steps), outcomeScale, ratingKeys)
        : null,
      outcome_rating_adjustments: outcomeResponses.filter((key) => key !== ratingKeys.confirm).length,
      outcome_rating_timed_out: outcome !== null && !outcomeConfirmed
    };
    Object.entries(row).forEach(([key, value]) => helpers.setTrialState(key, value));
  });
  return trial;
}

export { runTrial as run_trial };
export default runTrial;
