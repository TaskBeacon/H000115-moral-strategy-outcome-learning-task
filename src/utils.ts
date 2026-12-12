import type { ReducedTrialRow, TaskSettings, TrialSnapshot } from "psyflow-web";

export type SettingsView = TaskSettings & Record<string, unknown>;
export type Strategy = "cbr" | "rule";
export type Environment = "cbr_success" | "rule_success";
export type Answer = "yes" | "no";

export interface DilemmaSpec {
  action_strategy: Strategy;
  scenario_stim: string;
  question_stim: string;
}

export interface TrialPlan extends DilemmaSpec {
  item_id: string;
  item_index: number;
  environment: Environment;
}

export interface RatingScale {
  minimum: number;
  maximum: number;
  initial: number;
  step: number;
  coarse_step: number;
}

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
];

function rotateRight(value: number, amount: number): number {
  return (value >>> amount) | (value << (32 - amount));
}

export function sha256Bytes(text: string): Uint8Array {
  const message = Array.from(new TextEncoder().encode(text));
  const bitLength = message.length * 8;
  message.push(0x80);
  while (message.length % 64 !== 56) message.push(0);
  for (let shift = 56; shift >= 0; shift -= 8) {
    message.push(shift >= 32 ? 0 : (bitLength >>> shift) & 0xff);
  }
  const hash = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];
  for (let offset = 0; offset < message.length; offset += 64) {
    const words = new Uint32Array(64);
    for (let index = 0; index < 16; index += 1) {
      const start = offset + index * 4;
      words[index] = (
        (message[start] << 24) |
        (message[start + 1] << 16) |
        (message[start + 2] << 8) |
        message[start + 3]
      ) >>> 0;
    }
    for (let index = 16; index < 64; index += 1) {
      const s0 = rotateRight(words[index - 15], 7) ^ rotateRight(words[index - 15], 18) ^ (words[index - 15] >>> 3);
      const s1 = rotateRight(words[index - 2], 17) ^ rotateRight(words[index - 2], 19) ^ (words[index - 2] >>> 10);
      words[index] = (words[index - 16] + s0 + words[index - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let index = 0; index < 64; index += 1) {
      const sigma1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choice = (e & f) ^ (~e & g);
      const temp1 = (h + sigma1 + choice + SHA256_K[index] + words[index]) >>> 0;
      const sigma0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (sigma0 + majority) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0; d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    [a, b, c, d, e, f, g, h].forEach((value, index) => { hash[index] = (hash[index] + value) >>> 0; });
  }
  return Uint8Array.from(hash.flatMap((value) => [value >>> 24, value >>> 16, value >>> 8, value].map((byte) => byte & 0xff)));
}

export async function assignEnvironment(
  subjectId: string | number,
  seed: number,
  environments: readonly string[]
): Promise<Environment> {
  if (environments.join(",") !== "cbr_success,rule_success") {
    throw new Error("Expected the canonical CBR and rule environments in assignment order");
  }
  const message = `${Math.trunc(seed)}:${subjectId}`;
  const digest = globalThis.crypto?.subtle
    ? new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(message)))
    : sha256Bytes(message);
  let prefix = 0n;
  for (const byte of digest.slice(0, 8)) prefix = (prefix << 8n) | BigInt(byte);
  const selected = environments[Number(prefix % BigInt(environments.length))];
  if (selected !== "cbr_success" && selected !== "rule_success") {
    throw new Error(`Unsupported learning environment: ${selected}`);
  }
  return selected;
}

export function buildSchedule(settings: SettingsView, environment: Environment, demo = false): TrialPlan[] {
  const order = settings.dilemma_order as string[];
  const bank = settings.dilemma_bank as Record<string, DilemmaSpec>;
  if (settings.seed_mode !== "same_across_sub" || settings.total_blocks !== 1 ||
      settings.total_trials !== 13 || order.length !== 13 || new Set(order).size !== 13 ||
      settings.conditions.join(",") !== order.join(",")) {
    throw new Error("Expected one fixed-seed block in the full 13-dilemma order");
  }
  const plans = order.map((itemId, index) => {
    const source = bank[itemId];
    if (!source) throw new Error(`Dilemma material not found: ${itemId}`);
    if (source.action_strategy !== "cbr" && source.action_strategy !== "rule") {
      throw new Error(`Unsupported action strategy for ${itemId}`);
    }
    return { ...source, item_id: itemId, item_index: index + 1, environment };
  });
  if (plans.filter((plan) => plan.action_strategy === "cbr").length !== 8) {
    throw new Error("Expected eight CBR and five rule actions");
  }
  return demo ? [plans[0], plans[4]] : plans;
}

export function choiceAnswer(responseKey: unknown, choiceKeys: Record<string, unknown>): Answer | null {
  const key = String(responseKey ?? "");
  if (key === String(choiceKeys.yes)) return "yes";
  if (key === String(choiceKeys.no)) return "no";
  return null;
}

export function choiceStrategy(answer: Answer | null, actionStrategy: Strategy): Strategy | null {
  if (answer === null) return null;
  if (answer === "yes") return actionStrategy;
  return actionStrategy === "cbr" ? "rule" : "cbr";
}

export function resolveOutcome(strategy: Strategy, environment: Environment) {
  const reinforced_strategy: Strategy = environment === "cbr_success" ? "cbr" : "rule";
  const environment_aligned = strategy === reinforced_strategy;
  return {
    reinforced_strategy,
    environment_aligned,
    outcome_valence: environment_aligned ? "positive" as const : "negative" as const
  };
}

function responseAt(snapshot: TrialSnapshot, label: string): string | null {
  const value = snapshot.units[label]?.response;
  return typeof value === "string" && value.length ? value : null;
}

function closeTimeAt(snapshot: TrialSnapshot, label: string): number {
  const value = snapshot.units[label]?.close_time;
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function ratingLabel(prefix: string, index: number): string {
  return `${prefix}_step_${String(index + 1).padStart(3, "0")}`;
}

export function ratingResponses(snapshot: TrialSnapshot, prefix: string, beforeStep: number): string[] {
  return Array.from({ length: beforeStep }, (_, index) => responseAt(snapshot, ratingLabel(prefix, index)))
    .filter((value): value is string => value !== null);
}

export function ratingValue(
  snapshot: TrialSnapshot,
  prefix: string,
  beforeStep: number,
  scale: RatingScale,
  keys: Record<string, string>
): number {
  const deltas: Record<string, number> = {
    [keys.decrement]: -scale.step, [keys.increment]: scale.step,
    [keys.coarse_decrement]: -scale.coarse_step, [keys.coarse_increment]: scale.coarse_step
  };
  return ratingResponses(snapshot, prefix, beforeStep).reduce((value, key) =>
    Math.min(scale.maximum, Math.max(scale.minimum, value + (deltas[key] ?? 0))), scale.initial
  );
}

export function remainingRatingTime(
  snapshot: TrialSnapshot,
  prefix: string,
  beforeStep: number,
  deadline: number
): number {
  const elapsed = Array.from({ length: beforeStep }, (_, index) =>
    closeTimeAt(snapshot, ratingLabel(prefix, index))
  ).reduce((sum, value) => sum + value, 0);
  return Math.max(0, deadline - elapsed);
}

export function shouldRunRating(
  snapshot: TrialSnapshot,
  prefix: string,
  stepIndex: number,
  keys: Record<string, string>,
  deadline: number
): boolean {
  const prior = ratingResponses(snapshot, prefix, stepIndex);
  if (prior.includes(keys.confirm)) return false;
  if (stepIndex > 0) {
    const previous = responseAt(snapshot, ratingLabel(prefix, stepIndex - 1));
    if (![keys.decrement, keys.increment, keys.coarse_decrement, keys.coarse_increment].includes(String(previous))) {
      return false;
    }
  }
  return remainingRatingTime(snapshot, prefix, stepIndex, deadline) > 0;
}

export function ratingResult(
  snapshot: TrialSnapshot,
  prefix: string,
  maxSteps: number,
  scale: RatingScale,
  keys: Record<string, string>,
  deadline: number
) {
  const responses = ratingResponses(snapshot, prefix, maxSteps);
  const confirmed = responses.includes(keys.confirm);
  const stepLimit = !confirmed && responses.length === maxSteps &&
    remainingRatingTime(snapshot, prefix, maxSteps, deadline) > 0;
  const rts = responses.map((_, index) => snapshot.units[ratingLabel(prefix, index)]?.rt);
  return {
    rating: confirmed ? ratingValue(snapshot, prefix, responses.length, scale, keys) : null,
    rt: confirmed && rts.every((rt): rt is number => typeof rt === "number")
      ? rts.reduce((sum, rt) => sum + rt, 0) : null,
    adjustments: responses.filter((key) => key !== keys.confirm).length,
    timedOut: !confirmed && !stepLimit,
    stepLimit
  };
}

export function outcomeForSnapshot(
  snapshot: TrialSnapshot,
  plan: TrialPlan,
  choiceKeys: Record<string, unknown>
) {
  const answer = choiceAnswer(snapshot.units.decision_choice?.response, choiceKeys);
  const strategy = choiceStrategy(answer, plan.action_strategy);
  return strategy === null ? null : { answer, strategy, ...resolveOutcome(strategy, plan.environment) };
}

export function summarizeTrials(rows: ReducedTrialRow[]) {
  const choices = rows.map((row) => row.choice_strategy).filter((value) => value === "cbr" || value === "rule");
  return {
    choice_count: choices.length,
    cbr_choices: choices.filter((value) => value === "cbr").length,
    rule_choices: choices.filter((value) => value === "rule").length,
    aligned_choices: rows.filter((row) => row.environment_aligned === true).length,
    moral_rating_count: rows.filter((row) => typeof row.moral_rating === "number").length,
    outcome_rating_count: rows.filter((row) => typeof row.outcome_rating === "number").length
  };
}
