# APK build guide — phone se cloud build

## Pehle ek zaroori baat

Is environment mein Android SDK/Gradle nahi mile. Isliye yahan APK build ya real phone test ka daava nahi hai. Repository ka GitHub Actions workflow cloud runner par `app-debug.apk` banane ki koshish karta hai. Maujooda launcher legacy hai; uska AI chat secure backend se abhi connected nahi hai. Compose UI integration **NOT IMPLEMENTED** hai.

## GitHub Actions se APK download

1. GitHub app ya Chrome mein ARTH AI repository kholein.
2. **Actions** tab par tap karein. **Build ARTH AI packages** workflow chunein.
3. Naye run ke paas status dekhein. Gray/yellow ka matlab chal raha hai; hara check ka matlab workflow steps successful hue; laal cross ka matlab build fail hua.
4. Hara run kholein → **Artifacts** tak neeche scroll karein → `ArthAI-debug-apk` par tap karein.
5. Download hua artifact ZIP Files app mein kholein → **Extract** → `app-debug.apk` dhoondhein.
6. APK par tap karein. Android “Install unknown apps” permission dikhaye to sirf us file manager/browser ke liye allow karein jisse APK khol rahe hain; install ke baad permission wapas off kar sakte hain.
7. Agar install/build error aaye, Actions run → **Build debug APK** step → error ki relevant lines copy karein. Puri secret values ya API keys share na karein.

## APK ko chalane ke baad

- Microphone/speech recognizer tabhi use karein jab aap mic dabate hain. Continuous “Hey Arth” listener nahi hai.
- Call action dialer kholta hai; Call button aap dabate hain. WhatsApp text sirf tayyar hota hai; Send aap dabate hain.
- Purane native Settings screen mein “Anthropic API Key” label dikh sakta hai. **Is legacy screen mein provider key na daalein**—secure backend integration us launcher mein nahi hai.
- Claude API key ko backend hosting ke private environment secret mein rakhein. API use paid ho sakti hai.

## Troubleshooting

- **Workflow nahi dikh raha:** project branch mein `.github/workflows/build.yml` hona chahiye. Repository **Actions** tab mein GitHub Actions enable karein.
- **Android SDK/platform error:** Actions log mein exact missing SDK platform/build tools dekhein; workflow ko `android-35` aur build-tools `35.0.0` set karna chahiye.
- **Gradle/Kotlin error:** pehla `Build debug APK` error dekhein; build successful hone se pehle APK install na karein.
- **App install nahi hota:** purana ARTH AI install ho to usse uninstall karke dobara try karein; Android version/API compatibility check karein.
- **AI nahi bolta:** native launcher AI chat backend se connected nahi hai. Web/PWA mein backend setup guide ka use karein.
