import type { StringTable } from "./types";

export const MR_STRINGS: StringTable = {
  appTitle: "हक्क", // TODO(native-review)
  demoBadge: "DEMO - सरकारी सेवा नाही", // TODO(native-review)
  startButton: "Start / शुरू करें", // TODO(native-review)
  privacyNotice: "Browser ची आवाज सेवा वापरली जाते. खरे Aadhaar किंवा bank नंबर बोलू नका.", // TODO(native-review)

  s0Greeting:
    "नमस्ते, मैं हक़ हूँ। अपनी पेंशन के बारे में बताइए। आप हिंदी, मराठी या अंग्रेज़ी में बोल सकते हैं।", // TODO(native-review)
  askScheme: "कोणती pension आहे? वृद्ध, विधवा की दिव्यांग?", // TODO(native-review)
  askSchemeOptions: "कृपया बोला: वृद्ध, विधवा किंवा दिव्यांग pension.", // TODO(native-review)
  askState: "तुम्ही कोणत्या राज्यात राहता?", // TODO(native-review)
  askStateOptions: "कृपया बोला: महाराष्ट्र, उत्तर प्रदेश किंवा बिहार.", // TODO(native-review)
  askEver: "ही pension कधी मिळाली आहे का?", // TODO(native-review)
  askLast: "शेवटचे पैसे कोणत्या महिन्यात आले?", // TODO(native-review)
  askBank: "तुम्ही bank किंवा SIM बदलले आहे का?", // TODO(native-review)
  askVerify: "या वर्षी तुमची वार्षिक पडताळणी झाली का?", // TODO(native-review)

  readback: "मी ऐकले: {scheme}, {state}, शेवटचे पैसे {month}. बरोबर आहे? हो किंवा नाही म्हणा.", // TODO(native-review)
  readbackNever: "मी ऐकले: {scheme}, {state}, कधीच मिळाली नाही. बरोबर आहे? हो किंवा नाही म्हणा.", // TODO(native-review)
  askWhichWrong: "काय चुकले आहे? Pension, राज्य की महिना?", // TODO(native-review)
  confirmItem: "तुम्हाला {value} म्हणायचे आहे का? हो किंवा नाही?", // TODO(native-review)

  checking: "तपासत आहोत.", // TODO(native-review)
  demo: "हे फक्त एक demo आहे.", // TODO(native-review)
  cannotCheckPayment: "मी तुमचे पैसे तपासू शकत नाही.", // TODO(native-review)

  cause1: "कदाचित अर्ज मंजूर नाही, किंवा कागदपत्रे अपूर्ण आहेत.", // TODO(native-review)
  action1: "Common Service Centre किंवा tehsil office मध्ये जा.", // TODO(native-review)
  cause2: "कदाचित Aadhaar जुन्या bank खात्याशी जोडलेले आहे.", // TODO(native-review)
  action2: "bank ला Aadhaar पुन्हा जोडायला सांगा.", // TODO(native-review)
  cause3: "कदाचित तुमचा हयातीचा दाखला जुना झाला आहे.", // TODO(native-review)
  action3: "तो bank किंवा Common Service Centre मध्ये द्या.", // TODO(native-review)
  cause4: "कदाचित Aadhaar आणि bank मधील नाव वेगळे आहे.", // TODO(native-review)
  action4: "bank मध्ये जाऊन नाव दुरुस्त करा.", // TODO(native-review)
  cause5: "नक्की सांगता येत नाही.", // TODO(native-review)

  offerComplaint: "मी तक्रार लिहू का?", // TODO(native-review)
  recordingPrompt: "तुमची तक्रार बोला. बोलून झाल्यावर पूर्ण झाले दाबा.", // TODO(native-review)
  recordingDone: "पूर्ण झाले", // TODO(native-review)
  sendWithoutRecording: "रेकॉर्ड न करता पाठवा", // TODO(native-review)

  grievanceLine1: "अर्जदाराची {scheme} {state} राज्यात आहे.", // TODO(native-review)
  grievanceLine2Stopped: "{month} नंतर पैसे थांबले आहेत.", // TODO(native-review)
  grievanceLine2Never: "ही pension कधीच मिळाली नाही.", // TODO(native-review)
  grievanceLine3Restore: "तपासा: {cause}, आणि पैसे सुरू करा.", // TODO(native-review)
  grievanceLine3Start: "तपासा: {cause}, आणि पैसे सुरू करा.", // TODO(native-review)

  inYourWords: "तुमच्या शब्दांत", // TODO(native-review)
  confirmSend: "हे पाठवू का? हो की नाही?", // TODO(native-review)
  offerReRecord: "चला, तुमचे शब्द पुन्हा बोलूया.", // TODO(native-review)
  sent: "पाठवले. तुमचा क्रमांक {ref} आहे.", // TODO(native-review)

  followUp: "एका आठवड्याने फोन करू. पैसे आले का ते विचारू.", // TODO(native-review)
  simulateWeekLater: "एका आठवड्यानंतर काय होते पहा", // TODO(native-review)
  askArrived: "पैसे आले का?", // TODO(native-review)
  closedWarm: "ऐकून बरे वाटले. काळजी घ्या.", // TODO(native-review)

  helper: "जवळच्या Common Service Centre मधील मदतनीसाशी जोडत आहोत.", // TODO(native-review)
  helperPhoneLabel: "Demo हेल्पलाइन", // TODO(native-review)
  talkToPerson: "मदतनीसाशी बोला", // TODO(native-review)
  repeatButton: "पुन्हा सांगा", // TODO(native-review)

  silence: "आवाज ऐकू आला नाही. मोठ्याने बोला.", // TODO(native-review)
  noise: "खूप गोंधळ आहे. शांत ठिकाणी जा.", // TODO(native-review)
  notUnderstood: "माफ करा, समजले नाही.", // TODO(native-review)
  ambiguousInput: "दोन उत्तरे ऐकू आली. कृपया एकच बोला.", // TODO(native-review)
  micUnavailable: "येथे आवाज काम करत नाही. खालील बटणे वापरा.", // TODO(native-review)
  networkError: "आवाज सेवेसाठी इंटरनेट लागते. खालील बटणे वापरा.", // TODO(native-review)
  askLang: "Hindi की Marathi?", // TODO(native-review)
  langSwitched: "ठीक आहे, मराठी.", // TODO(native-review)

  yesLabel: "हो", // TODO(native-review)
  noLabel: "नाही", // TODO(native-review)
  unknownLabel: "माहित नाही", // TODO(native-review)
  tryVoiceAgain: "पुन्हा आवाजात बोला", // TODO(native-review)
  keypadActive: "बटण मोड", // TODO(native-review)

  schemeOldAge: "वृद्ध pension", // TODO(native-review)
  schemeWidow: "विधवा pension", // TODO(native-review)
  schemeDisability: "दिव्यांग pension", // TODO(native-review)

  stateMaharashtra: "महाराष्ट्र", // TODO(native-review)
  stateUttarPradesh: "उत्तर प्रदेश", // TODO(native-review)
  stateBihar: "बिहार", // TODO(native-review)

  month01: "जानेवारी", // TODO(native-review)
  month02: "फेब्रुवारी", // TODO(native-review)
  month03: "मार्च", // TODO(native-review)
  month04: "एप्रिल", // TODO(native-review)
  month05: "मे", // TODO(native-review)
  month06: "जून", // TODO(native-review)
  month07: "जुलै", // TODO(native-review)
  month08: "ऑगस्ट", // TODO(native-review)
  month09: "सप्टेंबर", // TODO(native-review)
  month10: "ऑक्टोबर", // TODO(native-review)
  month11: "नोव्हेंबर", // TODO(native-review)
  month12: "डिसेंबर", // TODO(native-review)

  statusIdle: "बोलण्यासाठी माइक दाबा", // TODO(native-review)
  statusListening: "ऐकत आहोत...", // TODO(native-review)
  statusThinking: "विचार करत आहोत...", // TODO(native-review)
  statusSpeaking: "बोलत आहोत...", // TODO(native-review)

  itemScheme: "Pension", // TODO(native-review)
  itemState: "राज्य", // TODO(native-review)
  itemMonth: "महिना", // TODO(native-review)

  clearDemoData: "Demo माहिती पुसा" // TODO(native-review)
};
