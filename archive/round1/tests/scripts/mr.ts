import type { ConversationScript } from "./en";

export const MR_P1_SCRIPT: ConversationScript = {
  name: "Marathi P1 S0->S9",
  lang: "mr-IN",
  profileId: "P1",
  steps: [
    {
      expectedState: "S1_PROBLEM",
      transcript: "माझी विधवा pension महाराष्ट्र मध्ये दोन महिने झाले आली नाही",
      confidence: 0.92
    },
    {
      expectedState: "S2_COLLECT",
      transcript: "नाही",
      confidence: 0.92
    },
    {
      expectedState: "S2_COLLECT",
      transcript: "माहित नाही",
      confidence: 0.92
    },
    {
      expectedState: "S3_READBACK",
      transcript: "होय",
      confidence: 0.95
    },
    {
      expectedState: "S7_OFFER",
      transcript: "होय",
      confidence: 0.92
    },
    {
      expectedState: "S7_RECORD",
      transcript: "सप्टेंबर नंतर माझे पैसे आले नाहीत.",
      confidence: 0.9
    },
    {
      expectedState: "S8_READBACK",
      transcript: "होय",
      confidence: 0.95
    }
  ]
};
