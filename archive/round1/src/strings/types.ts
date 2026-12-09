export interface StringTable {
  appTitle: string;
  demoBadge: string;
  startButton: string;
  privacyNotice: string;

  s0Greeting: string;
  askScheme: string;
  askSchemeOptions: string;
  askState: string;
  askStateOptions: string;
  askEver: string;
  askLast: string;
  askBank: string;
  askVerify: string;

  readback: string;
  readbackNever: string;
  askWhichWrong: string;
  confirmItem: string;

  checking: string;
  demo: string;
  cannotCheckPayment: string;

  cause1: string;
  action1: string;
  cause2: string;
  action2: string;
  cause3: string;
  action3: string;
  cause4: string;
  action4: string;
  cause5: string;

  offerComplaint: string;
  recordingPrompt: string;
  recordingDone: string;
  sendWithoutRecording: string;

  grievanceLine1: string;
  grievanceLine2Stopped: string;
  grievanceLine2Never: string;
  grievanceLine3Restore: string;
  grievanceLine3Start: string;

  inYourWords: string;
  confirmSend: string;
  offerReRecord: string;
  sent: string;

  followUp: string;
  simulateWeekLater: string;
  askArrived: string;
  closedWarm: string;

  helper: string;
  helperPhoneLabel: string;
  talkToPerson: string;
  repeatButton: string;

  silence: string;
  noise: string;
  notUnderstood: string;
  ambiguousInput: string;
  micUnavailable: string;
  networkError: string;
  askLang: string;
  langSwitched: string;

  yesLabel: string;
  noLabel: string;
  unknownLabel: string;
  tryVoiceAgain: string;
  keypadActive: string;

  schemeOldAge: string;
  schemeWidow: string;
  schemeDisability: string;

  stateMaharashtra: string;
  stateUttarPradesh: string;
  stateBihar: string;

  month01: string;
  month02: string;
  month03: string;
  month04: string;
  month05: string;
  month06: string;
  month07: string;
  month08: string;
  month09: string;
  month10: string;
  month11: string;
  month12: string;

  statusIdle: string;
  statusListening: string;
  statusThinking: string;
  statusSpeaking: string;

  itemScheme: string;
  itemState: string;
  itemMonth: string;

  clearDemoData: string;
}

export type StringKey = keyof StringTable;
