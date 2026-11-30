import type { StringTable } from "./types";

export const EN_STRINGS: StringTable = {
  appTitle: "Haq",
  demoBadge: "DEMO - not a government service",
  startButton: "Start / शुरू करें",
  privacyNotice:
    "Browser speech service is used. Do not speak real Aadhaar or bank numbers.",

  s0Greeting:
    "Namaste, I am Haq. Tell me about your pension. Speak in Hindi, Marathi, or English.",
  askScheme: "Which pension? Old-age, widow, or disability?",
  askSchemeOptions: "Please say: old-age, widow, or disability pension.",
  askState: "Which state do you live in?",
  askStateOptions: "Please say: Maharashtra, Uttar Pradesh, or Bihar.",
  askEver: "Did you ever get this pension?",
  askLast: "Which month did money last come?",
  askBank: "Did you change your bank or SIM?",
  askVerify: "Was your yearly check done this year?",

  readback: "I heard: {scheme}, {state}, last received {month}. Correct? Say yes or no.",
  readbackNever: "I heard: {scheme}, {state}, never received. Correct? Say yes or no.",
  askWhichWrong: "Which is wrong? Pension, state, or month?",
  confirmItem: "Did you mean {value}? Yes or no.",

  checking: "Checking.",
  demo: "This is a demonstration.",
  cannotCheckPayment: "I cannot check your payment.",

  cause1: "Your application or papers are likely incomplete.",
  action1: "Visit the Common Service Centre or tehsil office.",
  cause2: "Aadhaar likely points to an old bank account.",
  action2: "Ask your bank to link Aadhaar again.",
  cause3: "Your life certificate has likely lapsed.",
  action3: "Submit it at your bank or Common Service Centre.",
  cause4: "Your name likely differs on Aadhaar and bank.",
  action4: "Ask your bank to correct your name.",
  cause5: "I cannot be sure.",

  offerComplaint: "Shall I write a complaint?",
  recordingPrompt: "Speak your complaint now. Tap Done when finished.",
  recordingDone: "Done",
  sendWithoutRecording: "Send without recording",

  grievanceLine1: "The pensioner has a {scheme} in {state}.",
  grievanceLine2Stopped: "Payment stopped after {month}.",
  grievanceLine2Never: "The pension has never arrived.",
  grievanceLine3Restore: "Check: {cause}; please restore payment.",
  grievanceLine3Start: "Check: {cause}; please start payment.",

  inYourWords: "In your words",
  confirmSend: "Should I send it? Yes or no?",
  offerReRecord: "Let us record your words again.",
  sent: "Sent. Your number is {ref}.",

  followUp: "I will call you in a week. I will ask if money came.",
  simulateWeekLater: "Simulate one week later",
  askArrived: "Did the money arrive?",
  closedWarm: "Good to hear. Take care.",

  helper: "Connecting you to a helper at your nearest Common Service Centre.",
  helperPhoneLabel: "Demo helpline",
  talkToPerson: "Talk to a person",
  repeatButton: "Repeat",

  silence: "I could not hear you. Please speak louder.",
  noise: "There is a lot of noise. Please move somewhere quieter.",
  notUnderstood: "Sorry, I did not catch that.",
  ambiguousInput: "I heard two answers. Please say only one.",
  micUnavailable: "Voice is unavailable here. Use the buttons below.",
  networkError: "Speech service needs internet. Use the buttons below.",
  askLang: "Hindi or Marathi?",
  langSwitched: "Okay, English.",

  yesLabel: "Yes",
  noLabel: "No",
  unknownLabel: "I don't know",
  tryVoiceAgain: "Try voice again",
  keypadActive: "Button mode",

  schemeOldAge: "old-age pension",
  schemeWidow: "widow pension",
  schemeDisability: "disability pension",

  stateMaharashtra: "Maharashtra",
  stateUttarPradesh: "Uttar Pradesh",
  stateBihar: "Bihar",

  month01: "January",
  month02: "February",
  month03: "March",
  month04: "April",
  month05: "May",
  month06: "June",
  month07: "July",
  month08: "August",
  month09: "September",
  month10: "October",
  month11: "November",
  month12: "December",

  statusIdle: "Tap mic to speak",
  statusListening: "Listening...",
  statusThinking: "Thinking...",
  statusSpeaking: "Speaking...",

  itemScheme: "Pension",
  itemState: "State",
  itemMonth: "Month",

  clearDemoData: "Clear demo data"
};
