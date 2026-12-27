# GitHub setup guide — Android phone se

Yeh project GitHub par rakhne aur APK ko cloud mein banane ka tareeqa hai. ZIP source files hain; GitHub par ZIP upload karne se uske andar ke project files apne-aap extract nahi hote.

## Sabse aasan: isi repository ka Actions build

1. Phone par **Chrome** kholkar `github.com` par sign in karein. Account nahi hai to **Sign up** par tap karke email verification poori karein.
2. Is repository ke **Pull requests** tab mein ARTH AI draft PR kholein.
3. PR ke **Checks** tab mein build workflow ka result dekhein. Red failure ho to **Details** aur job log ka error padhein; green success ke bina APK ko working na samjhein.
4. Project ko default branch mein laane ke liye PR review karke **Merge pull request** sirf tab tap karein jab aap changes accept karte hain. Draft ko merge se pehle GitHub mein **Ready for review** karna pad sakta hai.
5. **Actions** tab → **Build ARTH AI packages** → sabse naya successful run kholein.
6. Run page ke **Artifacts** mein `ArthAI_Web`, `ArthAI_PWA`, `ArthAI_Android`, aur `ArthAI-debug-apk` download karein. Artifact ek ZIP hota hai; download ke baad Android Files app mein ZIP par tap karke **Extract** karein.

## Apni nayi repository banani ho

1. GitHub mobile website/app mein **+** → **New repository** par tap karein.
2. Repository ka naam `ArthAI` rakhein; personal project ke liye **Private** chun sakte hain; **Create repository** tap karein.
3. Is project ke files ko new repository mein lane ke liye GitHub browser upload UI se extracted folders/files chunne padenge. Mobile par poore folder ko upload karna har browser mein supported nahi hota; sirf ZIP ko repository mein upload karna kaafi nahi hoga.
4. Agar mobile browser folder upload support na kare, existing repository ke PR ko use karna ya GitHub Codespaces/authorized computer se source commit karna beginner ke liye zyada seedha raasta hai.

## API secret ko backend par set karna

1. Apne Node.js backend host par ek private service banayein. Static hosting (sirf GitHub Pages) Node server aur secrets ko nahi chala sakti.
2. `backend/.env.example` ke variable names ko host ke **Environment variables / Secrets** section mein set karein; asli values repository file mein nahi. Hosting platform ko zaroorat ho to `HOST=0.0.0.0` uske private environment mein set karein; local use default `127.0.0.1` par bandha rehta hai.
3. `ANTHROPIC_API_KEY` mein provider dashboard se mila key, `ARTH_ACCESS_TOKEN` mein kam-se-kam 32 random characters, aur `ALLOWED_ORIGINS` mein apni exact `https://...` website origin dein.
4. Provider key ko web page, GitHub file, issue, chat screenshot, ya client Settings mein kabhi paste na karein.
5. Backend URL HTTPS hona chahiye. Web/PWA ke **Settings** mein backend chat URL `/api/chat` aur backend access token bharein. Browser is token ko us device ke local storage mein rakhta hai; shared/public device par use ke baad **Delete local data** karein.

GitHub, hosting, AI provider aur mobile-data charges zero hone ki guarantee nahi hai. Anthropic API billing account ke hisaab se lag sakti hai. PWA static hosting free ho sakti hai; backend hosting alag service hai.
