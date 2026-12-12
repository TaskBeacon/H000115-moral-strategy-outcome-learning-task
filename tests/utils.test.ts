import { describe, expect, it } from "vitest";

import { parsePsyflowConfig } from "../../psyflow-web/src/core/config";
import { TaskSettings } from "../../psyflow-web/src/core/TaskSettings";
import type { TrialSnapshot } from "../../psyflow-web/src/core/types";
import baseYaml from "../config/config.yaml?raw";
import materialsYaml from "../config/materials.yaml?raw";
import {
  assignEnvironment, buildSchedule, choiceAnswer, choiceStrategy, outcomeForSnapshot,
  ratingLabel, ratingResult, resolveOutcome, sha256Bytes, shouldRunRating
} from "../src/utils";

const base = parsePsyflowConfig(baseYaml);
const materials = parsePsyflowConfig(materialsYaml);
const settings = TaskSettings.from_dict({ ...base.task_config, ...materials.task_config });
const keys = settings.rating_keys as Record<string, string>;
const scale = settings.moral_rating as Parameters<typeof ratingResult>[3];

function rating(response: (string | null)[]) {
  return { trial_id: 1, trial_index: 0, block_id: "test", condition: "moral", trial_state: {},
    units: Object.fromEntries(response.map((key, index) => [
    ratingLabel("moral", index), { response: key, rt: key ? 0.125 : null, close_time: 0.125 }
  ])) } as TrialSnapshot;
}

describe("integer ratings", () => {
  it("clips each step, immediately reverses at the boundaries and sums response time", () => {
    for (const [coarse, fine, expected] of [["pageup", "left", 99], ["pagedown", "right", 1]] as const) {
      const snapshot = rating([...Array(6).fill(coarse), fine, "space"]);
      expect(ratingResult(snapshot, "moral", 205, scale, keys, 180)).toEqual({
        rating: expected, rt: 1, adjustments: 7, timedOut: false, stepLimit: false
      });
      expect(shouldRunRating(snapshot, "moral", 8, keys, 180)).toBe(false);
    }
  });

  it("distinguishes deadline, unconfirmed step limit and missing decisions", () => {
    const snapshot = rating(["right"]);
    expect(shouldRunRating(snapshot, "moral", 1, keys, 0.125)).toBe(false);
    expect(ratingResult(snapshot, "moral", 1, scale, keys, 180))
      .toMatchObject({ rating: null, rt: null, timedOut: false, stepLimit: true });
    expect(ratingResult(rating(["left", null]), "moral", 205, scale, keys, 180))
      .toMatchObject({ rating: null, rt: null, timedOut: true, stepLimit: false });
    expect(outcomeForSnapshot(snapshot, buildSchedule(settings, "rule_success")[0], { yes: "f", no: "j" }))
      .toBeNull();
  });
});

it("preserves the effective seed, all 52 outcomes and two opposite demo frames", async () => {
  settings.add_subinfo({ subject_id: 115 });
  expect(settings.overall_seed).toBe(115115);
  const environment = await assignEnvironment(115, settings.overall_seed, settings.environments as string[]);
  expect(environment).toBe("rule_success");
  const full = buildSchedule(settings, environment);
  expect(full.map((item) => item.item_id)).toEqual(settings.conditions);
  expect(full).toHaveLength(13);
  const demo = buildSchedule(settings, environment, true);
  expect(demo.map((item) => item.item_index)).toEqual([1, 5]);
  expect(demo.map((item) => item.action_strategy)).toEqual(["cbr", "rule"]);
  for (const item of full) {
    expect(materials.stim_config[item.scenario_stim]).toBeDefined();
    expect(materials.stim_config[item.question_stim]).toBeDefined();
    for (const answer of ["yes", "no"]) {
      for (const valence of ["positive", "negative"]) {
        expect(materials.stim_config[`outcome_${item.item_id}_${answer}_${valence}`]).toMatchObject({
          text: expect.stringMatching(/\S/), color: valence === "positive" ? "#16803C" : "#B42318"
        });
      }
    }
  }
});

describe("moral strategy outcome mapping", () => {
  const keys = { yes: "f", no: "j" };

  it("converts yes/no through the item action framing", () => {
    expect(choiceAnswer("f", keys)).toBe("yes");
    expect(choiceAnswer("j", keys)).toBe("no");
    expect(choiceStrategy("yes", "cbr")).toBe("cbr");
    expect(choiceStrategy("no", "cbr")).toBe("rule");
    expect(choiceStrategy("yes", "rule")).toBe("rule");
    expect(choiceStrategy("no", "rule")).toBe("cbr");
  });

  it("reinforces only the strategy named by the stable environment", () => {
    expect(resolveOutcome("cbr", "cbr_success")).toMatchObject({
      outcome_valence: "positive",
      environment_aligned: true
    });
    expect(resolveOutcome("rule", "cbr_success")).toMatchObject({
      outcome_valence: "negative",
      environment_aligned: false
    });
    expect(resolveOutcome("rule", "rule_success")).toMatchObject({
      outcome_valence: "positive",
      environment_aligned: true
    });
  });

  it("matches the Python SHA-256 environment assignment vector", async () => {
    expect(Array.from(sha256Bytes("115115:115"), (byte) => byte.toString(16).padStart(2, "0")).join(""))
      .toBe("580a0c9341067ccb840174e540dc313c6dbbf5574ef4b0c9e4dbcaf3f1b0dea6");
    expect(await assignEnvironment(115, 115115, ["cbr_success", "rule_success"]))
      .toBe("rule_success");
  });
});
