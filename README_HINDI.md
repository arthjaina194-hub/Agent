# ARTH AI — Personal Assistant

ARTH AI ek Android-first personal assistant project hai. Is repository mein Web app, installable PWA source, ek native Android project, aur AI ke liye secure backend shamil hain. Teenon platforms ki capabilities alag hain—neeche status sach-sach diya gaya hai.

## Jaldi shuru karein

1. Android app/API build karne ke liye [APK_BUILD_GUIDE_HINDI.md](APK_BUILD_GUIDE_HINDI.md) dekhein.
2. Mobile se GitHub repo/Actions chalane ke liye [GITHUB_SETUP_GUIDE_HINDI.md](GITHUB_SETUP_GUIDE_HINDI.md) dekhein.
3. Har feature ka status [FEATURE_STATUS.md](FEATURE_STATUS.md) mein hai.
4. Local ZIPs banane ke liye Python 3 se `python3 scripts/package.py` chalayein. Is command se `ArthAI_Web.zip`, `ArthAI_PWA.zip`, aur `ArthAI_Android.zip` bante hain.

## Is build mein kya kaam karta hai

- **Web:** mobile-first dashboard, chat UI, local tasks/notes/history, export/delete controls, Hindi/English/Hinglish command routing, browser speech input/output jab browser support kare, confirmation ke baad web search/site handoff, in-page timer, aur manual trading risk calculator.
- **PWA:** Web UI ke saath install manifest, generated Android-sized icons, offline cached app shell aur versioned service worker. AI backend aur web searches ko internet chahiye.
- **Backend:** Node.js built-in HTTP server, backend-only Anthropic key, 32+ character bearer access token, CORS allow-list, request-size validation, rate limiting, aur provider errors ko safely dikhana. Koi npm dependency nahi.
- **Android:** maujooda launcher ko user ke kehne par jaisa tha waisa hi rakha gaya hai. Naye Compose/MVVM core files project mein hain, lekin Compose UI ko launcher se connect karna **NOT IMPLEMENTED** hai. Launcher ke purane API-key settings se bachkar rahen; provider key phone app mein na daalein. Android native chat abhi secure backend se integrated nahi hai.

## Zaroori suraksha / kharch

- Claude API key sirf backend host ke secret/environment settings mein rakhein. `.env.example` mein asli secret nahi hai. `.env` repository mein commit na karein.
- `ARTH_ACCESS_TOKEN` kam-se-kam 32 random characters ka rakhein; client mein keval backend access token configure hota hai. Public backend ko HTTPS par host karein aur `ALLOWED_ORIGINS` ko apne exact website origin tak simit karein.
- Anthropic API usage provider ke hisaab se paid ho sakta hai; provider account par model access aur billing zaroor dekhein. App khud koi subscription nahi leti.
- ARTH AI OTP, password, PIN, payment, real-money trade ya automatic call/message send nahi karta.
- Voice button ek baar speech recognition kholta hai. “Hey Arth” ka background listener implement nahi hai.

## Capability boundaries

Web/PWA installed Android apps ki list nahi padh sakte, arbitrary notifications/files access nahi kar sakte, aur background timer reliable nahi hota. Native Android intents (jab launcher integration ho) user confirmation aur system picker ke through hi chalne chahiye. Market prices, news/calendar, image generation, booking, real trading, file modification, aur khud ko update karna is build mein nahi hai.

## Packages

ZIP packages source ke hain, APK nahi. APK sirf GitHub Actions ka build successful hone par milega. Build pass hue bina APK ko working nahi kaha jayega. GitHub Actions setup ke baad workflow teen ZIPs aur debug APK artifact upload karta hai.
