# ARTH AI (v0.1 MVP)

> **Current project notice:** this README contains historical v0.1 notes and is not an accurate setup guide for the current project. Use [README_HINDI.md](README_HINDI.md), [FEATURE_STATUS.md](FEATURE_STATUS.md), and the current build guides instead. Do not put an Anthropic API key into the retained native launcher.

पर्सनल Android AI एजेंट। "Hey Arth" बोलिए, Claude समझता है, फ़ोन के ऐप खुलते हैं।

## ⚠️ ईमानदार स्थिति
यह कोड बनाने वाले माहौल में Android SDK नहीं था, इसलिए **अभी तक इसे compile या फ़ोन पर टेस्ट नहीं किया गया है।**
पहले build में छोटी गलतियाँ आ सकती हैं। एरर का टेक्स्ट Claude को भेजिए, वह ठीक कर देगा।

| फीचर | स्थिति |
|---|---|
| Dashboard, Chat, Tasks, Settings | लिखा है, टेस्ट बाकी |
| Claude से समझना + प्लान बनाना | लिखा है, टेस्ट बाकी (API key चाहिए) |
| Hindi / English / Hinglish आवाज़ | लिखा है, टेस्ट बाकी |
| "Hey Arth" बैकग्राउंड सुनना | लिखा है, टेस्ट बाकी |
| ऐप खोलना, YouTube/Chrome सर्च, गैलरी, कैमरा, अलार्म, टाइमर | लिखा है, टेस्ट बाकी |
| WhatsApp संदेश, कॉल, शेयर (हाँ/नहीं पूछकर) | लिखा है, टेस्ट बाकी |
| Camera, Trading, Coding, Video, Image, Excel, Business, Social, Travel, Research, Education, File Manager, Personal Assistant | NOT IMPLEMENTED (अगले चरण) |
| Memory / Learning Core | NOT IMPLEMENTED |

## Android की सीमाएँ (सच)
- "Hey Arth" फ़ोन का स्पीच रिकॉग्नाइज़र बार-बार चालू करके पकड़ता है। बैटरी ज़्यादा खर्च होगी और कभी-कभी बीप की आवाज़ आ सकती है।
- "अर्थ" हिंदी का आम शब्द है, इसलिए कभी-कभी गलत पकड़ सकता है। (अगले चरण में बेहतर wake-word इंजन।)
- बैकग्राउंड से ऐप खोलने के लिए "दूसरे ऐप के ऊपर दिखाने" की अनुमति ज़रूरी है।
- WhatsApp में संदेश **तैयार** होता है, **Send आप दबाते हैं**। कॉल में भी कॉल का बटन आप दबाते हैं। (ऑटो-टैप अगले चरण में, Accessibility से।)
- पैसे/पेमेंट का कोई फीचर नहीं है, और होगा भी नहीं।
- हर वक़्त माइक चालू रहता है तो नोटिफ़िकेशन ज़रूर दिखता है। दूसरों की बातचीत रिकॉर्ड न करें।

## खर्च
- ऐप और GitHub Actions (APK बनाना): मुफ़्त।
- Claude API: **पैसे लगते हैं** (हर कमांड पर थोड़ा)। डिफ़ॉल्ट model सस्ता `claude-haiku-5-5` है।
- आवाज़: फ़ोन का अपना Google speech मुफ़्त है।

## APK बनाना (कंप्यूटर पर, बिना कुछ इंस्टॉल किए)
1. github.com पर मुफ़्त अकाउंट बनाइए, फिर **New repository** (नाम: `ArthAI`, Private रखें)।
2. इस ZIP को unzip कीजिए। Repository में **uploading an existing file** पर क्लिक करके unzip किए फ़ोल्डर की **सारी फ़ाइलें और फ़ोल्डर** खींचकर डालिए, फिर **Commit changes**।
   - अगर `.github` फ़ोल्डर अपलोड न हो: **Add file → Create new file**, नाम `.github/workflows/build.yml` लिखिए और उस फ़ाइल का टेक्स्ट पेस्ट कीजिए।
3. ऊपर **Actions** टैब खोलिए → **Build APK** → **Run workflow**। 5–10 मिनट लगेंगे।
4. हरा ✅ आने पर उस run में नीचे **Artifacts → ArthAI-debug-apk** डाउनलोड कीजिए, ZIP खोलकर `app-debug.apk` निकालिए।
5. APK फ़ोन में भेजिए और खोलिए। "Install unknown apps" की अनुमति माँगे तो दे दीजिए।
6. ❌ लाल आए तो उस run में **Build debug APK** के एरर का टेक्स्ट कॉपी करके Claude को भेजिए।

## पहली बार इस्तेमाल
1. ऐप खोलिए → **Settings** → Claude API Key डालिए → **Save**।
2. Home में ऑर्ब दबाकर बोलिए: "Instagram खोलो" या "YouTube पर lofi songs सर्च करो"।
3. "Hey Arth" के लिए Home का स्विच चालू कीजिए, माइक और "दूसरे ऐप के ऊपर" की अनुमति दीजिए, और Battery settings में ARTH AI को **Unrestricted** कीजिए।

## नया Agent कैसे जुड़ता है
1. `app/src/main/java/com/arth/ai/agents/` में नई क्लास बनाइए जो `Agent` interface लागू करे (PhoneAgent देखिए)।
2. `core/ArthCore.kt` की `agents` लिस्ट में जोड़िए।
Claude को नए agent की जानकारी अपने-आप मिल जाती है।
