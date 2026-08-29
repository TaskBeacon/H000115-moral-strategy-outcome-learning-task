import { describe, expect, it } from "vitest";

import { assignEnvironment, choiceAnswer, choiceStrategy, resolveOutcome, sha256Bytes } from "../src/utils";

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
