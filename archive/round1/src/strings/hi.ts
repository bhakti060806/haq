import type { StringTable } from "./types";

export const HI_STRINGS: StringTable = {
  appTitle: "हक़", // TODO(native-review)
  demoBadge: "DEMO - सरकारी सेवा नहीं है", // TODO(native-review)
  startButton: "Start / शुरू करें", // TODO(native-review)
  privacyNotice: "ब्राउज़र की आवाज़ सेवा उपयोग होती है। असली Aadhaar या bank नंबर न बोलें।", // TODO(native-review)

  s0Greeting:
    "नमस्ते, मैं हक़ हूँ। अपनी पेंशन के बारे में बताइए। आप हिंदी, मराठी या अंग्रेज़ी में बोल सकते हैं।", // TODO(native-review)
  askScheme: "कौन सी pension है? वृद्ध, विधवा या दिव्यांग?", // TODO(native-review)
  askSchemeOptions: "कृपया बोलिए: वृद्ध, विधवा या दिव्यांग pension।", // TODO(native-review)
  askState: "आप किस राज्य में रहते हैं?", // TODO(native-review)
  askStateOptions: "कृपया बोलिए: महाराष्ट्र, उत्तर प्रदेश या बिहार।", // TODO(native-review)
  askEver: "क्या यह pension कभी मिली है?", // TODO(native-review)
  askLast: "आख़िरी बार पैसा किस महीने आया?", // TODO(native-review)
  askBank: "क्या आपने bank या SIM बदला है?", // TODO(native-review)
  askVerify: "क्या इस साल आपकी सालाना जाँच हुई?", // TODO(native-review)

  readback: "मैंने सुना: {scheme}, {state}, आख़िरी पैसा {month}। सही है? हाँ या नहीं बोलिए।", // TODO(native-review)
  readbackNever: "मैंने सुना: {scheme}, {state}, कभी नहीं मिली। सही है? हाँ या नहीं बोलिए।", // TODO(native-review)
  askWhichWrong: "क्या गलत है? Pension, राज्य या महीना?", // TODO(native-review)
  confirmItem: "क्या आपका मतलब {value} है? हाँ या नहीं?", // TODO(native-review)

  checking: "जाँच कर रहे हैं।", // TODO(native-review)
  demo: "यह सिर्फ़ एक demo है।", // TODO(native-review)
  cannotCheckPayment: "मैं आपका पैसा जाँच नहीं सकता।", // TODO(native-review)

  cause1: "शायद आवेदन मंज़ूर नहीं, या कागज़ अधूरे हैं।", // TODO(native-review)
  action1: "Common Service Centre या tehsil office जाइए।", // TODO(native-review)
  cause2: "शायद Aadhaar पुराने bank खाते से जुड़ा है।", // TODO(native-review)
  action2: "bank से Aadhaar दोबारा जोड़ने को कहिए।", // TODO(native-review)
  cause3: "शायद आपका जीवन प्रमाण पत्र पुराना हो गया है।", // TODO(native-review)
  action3: "इसे bank या Common Service Centre में जमा कीजिए।", // TODO(native-review)
  cause4: "शायद Aadhaar और bank में नाम अलग है।", // TODO(native-review)
  action4: "bank जाकर नाम ठीक करवाइए।", // TODO(native-review)
  cause5: "यह पक्का कहना मुश्किल है।", // TODO(native-review)

  offerComplaint: "क्या मैं शिकायत लिखूँ?", // TODO(native-review)
  recordingPrompt: "अपनी शिकायत बोलिए। पूरा होने पर पूरा हुआ दबाइए।", // TODO(native-review)
  recordingDone: "पूरा हुआ", // TODO(native-review)
  sendWithoutRecording: "बिना रिकॉर्ड किए भेजें", // TODO(native-review)

  grievanceLine1: "आवेदक की {scheme} {state} राज्य में है।", // TODO(native-review)
  grievanceLine2Stopped: "पैसा {month} के बाद रुक गया।", // TODO(native-review)
  grievanceLine2Never: "यह pension कभी नहीं आई।", // TODO(native-review)
  grievanceLine3Restore: "जाँचें: {cause}, और पैसा शुरू करें।", // TODO(native-review)
  grievanceLine3Start: "जाँचें: {cause}, और पैसा शुरू करें।", // TODO(native-review)

  inYourWords: "आपके शब्दों में", // TODO(native-review)
  confirmSend: "क्या इसे भेज दूँ? हाँ या नहीं?", // TODO(native-review)
  offerReRecord: "आइए अपनी बात फिर से बोलिए।", // TODO(native-review)
  sent: "भेज दिया। आपका नंबर {ref} है।", // TODO(native-review)

  followUp: "एक हफ़्ते बाद फ़ोन करेंगे। पूछेंगे कि पैसा आया या नहीं।", // TODO(native-review)
  simulateWeekLater: "एक हफ़्ते बाद का हाल देखें", // TODO(native-review)
  askArrived: "क्या पैसा आ गया?", // TODO(native-review)
  closedWarm: "अच्छा लगा जानकर। अपना ध्यान रखें।", // TODO(native-review)

  helper: "पास के Common Service Centre के सहायक से जोड़ रहे हैं।", // TODO(native-review)
  helperPhoneLabel: "Demo हेल्पलाइन", // TODO(native-review)
  talkToPerson: "इंसान से बात करें", // TODO(native-review)
  repeatButton: "दोहराएँ", // TODO(native-review)

  silence: "आवाज़ नहीं आई। ज़ोर से बोलिए।", // TODO(native-review)
  noise: "बहुत शोर है। शांत जगह पर जाइए।", // TODO(native-review)
  notUnderstood: "माफ़ कीजिए, समझ नहीं आया।", // TODO(native-review)
  ambiguousInput: "दो जवाब सुनाई दिए। कृपया एक ही बोलिए।", // TODO(native-review)
  micUnavailable: "यहाँ आवाज़ काम नहीं कर रही। नीचे के बटन दबाएँ।", // TODO(native-review)
  networkError: "आवाज़ सेवा के लिए इंटरनेट चाहिए। नीचे के बटन दबाएँ।", // TODO(native-review)
  askLang: "Hindi या Marathi?", // TODO(native-review)
  langSwitched: "ठीक है, हिंदी।", // TODO(native-review)

  yesLabel: "हाँ", // TODO(native-review)
  noLabel: "नहीं", // TODO(native-review)
  unknownLabel: "पता नहीं", // TODO(native-review)
  tryVoiceAgain: "फिर से बोलें", // TODO(native-review)
  keypadActive: "बटन मोड", // TODO(native-review)

  schemeOldAge: "वृद्ध pension", // TODO(native-review)
  schemeWidow: "विधवा pension", // TODO(native-review)
  schemeDisability: "दिव्यांग pension", // TODO(native-review)

  stateMaharashtra: "महाराष्ट्र", // TODO(native-review)
  stateUttarPradesh: "उत्तर प्रदेश", // TODO(native-review)
  stateBihar: "बिहार", // TODO(native-review)

  month01: "जनवरी", // TODO(native-review)
  month02: "फ़रवरी", // TODO(native-review)
  month03: "मार्च", // TODO(native-review)
  month04: "अप्रैल", // TODO(native-review)
  month05: "मई", // TODO(native-review)
  month06: "जून", // TODO(native-review)
  month07: "जुलाई", // TODO(native-review)
  month08: "अगस्त", // TODO(native-review)
  month09: "सितंबर", // TODO(native-review)
  month10: "अक्टूबर", // TODO(native-review)
  month11: "नवंबर", // TODO(native-review)
  month12: "दिसंबर", // TODO(native-review)

  statusIdle: "बोलने के लिए माइक दबाएँ", // TODO(native-review)
  statusListening: "सुन रहे हैं...", // TODO(native-review)
  statusThinking: "सोच रहे हैं...", // TODO(native-review)
  statusSpeaking: "बोल रहे हैं...", // TODO(native-review)

  itemScheme: "Pension", // TODO(native-review)
  itemState: "राज्य", // TODO(native-review)
  itemMonth: "महीना", // TODO(native-review)

  clearDemoData: "Demo डेटा साफ़ करें" // TODO(native-review)
};
