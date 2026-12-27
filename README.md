# ARTH AI

ARTH AI ka Android-first Web/PWA project `arth-ai-web/` mein hai.

## Web/PWA खोलें

1. Repository mein `arth-ai-web/index.html` par tap करके browser में kholein.
2. Android Chrome mein is file folder ko web server/HTTPS host par upload karke `arth-ai-web/index.html` kholein.
3. Chrome menu → **Add to Home screen** se PWA install karein.
4. Settings mein AI endpoint, optional bearer/API key, aur model name dalein. Keys public source code ya README mein kabhi mat likhein.

Trading journal aur quick notes browser ke `localStorage` mein save hoti hain.

## GitHub Actions se APK

1. GitHub repository mein **Actions** tab kholein.
2. **Build ARTH AI debug APK** workflow chunein.
3. **Run workflow** dabakar manual build start karein. Push par bhi workflow chalta hai.
4. Successful run ke baad **Artifacts** mein `arth-ai-debug-apk` download karein.
5. Downloaded artifact se `app-debug.apk` nikal kar Android par install karein.

The APK is a separate WebView wrapper using `arth-ai-web/`. Existing native launcher files are not modified.
