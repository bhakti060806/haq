import type { ConversationState, Lang } from "../../src/engine/types";

export interface ScriptStep {
  expectedState: ConversationState;
  transcript: string;
  confidence: number;
}

export interface ConversationScript {
  name: string;
  lang: Lang;
  profileId: "P1";
  steps: ScriptStep[];
}

export const EN_P1_SCRIPT: ConversationScript = {
  name: "English P1 S0->S9",
  lang: "en-IN",
  profileId: "P1",
  steps: [
    {
      expectedState: "S1_PROBLEM",
      transcript: "My widow pension in Maharashtra stopped two months ago",
      confidence: 0.92
    },
    {
      expectedState: "S2_COLLECT",
      transcript: "no",
      confidence: 0.92
    },
    {
      expectedState: "S2_COLLECT",
      transcript: "don't know",
      confidence: 0.92
    },
    {
      expectedState: "S3_READBACK",
      transcript: "yes",
      confidence: 0.95
    },
    {
      expectedState: "S7_OFFER",
      transcript: "yes",
      confidence: 0.92
    },
    {
      expectedState: "S7_RECORD",
      transcript: "My pension stopped after September and I need help.",
      confidence: 0.9
    },
    {
      expectedState: "S8_READBACK",
      transcript: "yes",
      confidence: 0.95
    }
  ]
};
