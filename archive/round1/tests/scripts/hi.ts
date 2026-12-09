import type { ConversationScript } from "./en";

export const HI_P1_SCRIPT: ConversationScript = {
  name: "Hindi P1 S0->S9",
  lang: "hi-IN",
  profileId: "P1",
  steps: [
    {
      expectedState: "S1_PROBLEM",
      transcript: "मेरी विधवा pension महाराष्ट्र में दो महीने से नहीं आई है",
      confidence: 0.92
    },
    {
      expectedState: "S2_COLLECT",
      transcript: "नहीं",
      confidence: 0.92
    },
    {
      expectedState: "S2_COLLECT",
      transcript: "पता नहीं",
      confidence: 0.92
    },
    {
      expectedState: "S3_READBACK",
      transcript: "हाँ",
      confidence: 0.95
    },
    {
      expectedState: "S7_OFFER",
      transcript: "हाँ",
      confidence: 0.92
    },
    {
      expectedState: "S7_RECORD",
      transcript: "सितंबर के बाद पैसा नहीं आया है।",
      confidence: 0.9
    },
    {
      expectedState: "S8_READBACK",
      transcript: "हाँ",
      confidence: 0.95
    }
  ]
};
