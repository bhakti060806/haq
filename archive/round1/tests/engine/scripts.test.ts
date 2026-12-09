import { describe, expect, it } from "vitest";
import { performMockLookup } from "../../src/data/lookup";
import { createInitialContext, reduceEngine } from "../../src/engine/reducer";
import { parseUtterance } from "../../src/nlu/parse";
import { EN_P1_SCRIPT } from "../scripts/en";
import { HI_P1_SCRIPT } from "../scripts/hi";
import { MR_P1_SCRIPT } from "../scripts/mr";

const fixedDeps = { now: () => 1700000000000, random: () => 0.42 };

describe("P1 conversation scripts (en, hi, mr)", () => {
  for (const script of [EN_P1_SCRIPT, HI_P1_SCRIPT, MR_P1_SCRIPT]) {
    it(`completes ${script.name} from S0 to S9`, () => {
      let res = reduceEngine(createInitialContext(), { type: "START" }, fixedDeps);
      res = reduceEngine(res.context, { type: "SPEAK_COMPLETED" }, fixedDeps);

      for (const step of script.steps) {
        expect(res.context.state).toBe(step.expectedState);

        if (res.context.state === "S7_RECORD") {
          res = reduceEngine(
            res.context,
            { type: "RECORDING_COMPLETED", redactedTranscript: step.transcript },
            fixedDeps
          );
          continue;
        }

        const parsed = parseUtterance(step.transcript, step.confidence);
        res = reduceEngine(res.context, { type: "UTTERANCE", parsed }, fixedDeps);

        if (res.context.state === "S4_CHECKING") {
          const outcome = performMockLookup({
            scheme: res.context.answers.scheme!,
            state: res.context.answers.state!,
            profileId: script.profileId,
            simulateFailure: false
          });
          res = reduceEngine(res.context, { type: "LOOKUP_COMPLETED", outcome }, fixedDeps);
          // S5 -> S6 -> S7
          res = reduceEngine(res.context, { type: "SPEAK_COMPLETED" }, fixedDeps);
          res = reduceEngine(res.context, { type: "SPEAK_COMPLETED" }, fixedDeps);
        }
      }

      expect(res.context.state).toBe("S9_FOLLOWUP");
      expect(res.context.lang).toBe(script.lang);
      expect(res.context.causeResult?.ruleId).toBe(3);
      expect(res.context.referenceId).toMatch(/^HQ-2026-\d{4}$/);
    });
  }
});
