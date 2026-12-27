# ARTH AI feature status

Status definitions: **WORKING**, **PARTIALLY WORKING**, **NOT IMPLEMENTED**, **PLATFORM LIMITATION**, **REQUIRES EXTERNAL API**, **NOT TESTED**.

## Web app

| Area | Status | Detail |
|---|---|---|
| Android-first dashboard and navigation | WORKING | Responsive dashboard, chat, tasks, agents, activity, settings and risk tool. |
| Hindi/English/Hinglish local commands | PARTIALLY WORKING | Script/keyword language hint and a limited set of Hindi/English commands; not a full language model by itself. |
| Voice input/output | PARTIALLY WORKING | Browser speech recognition and speechSynthesis when supported and permitted. Tap to talk only. |
| Chat with Claude | REQUIRES EXTERNAL API | Backend URL/token plus Anthropic server key and network required; API usage may be paid. |
| Web search and sites | PARTIALLY WORKING | Opens a browser search/site only after user confirmation. |
| Calls and WhatsApp | PARTIALLY WORKING | Confirmation-gated dialer/message handoff; user must review and tap Call/Send. |
| Tasks, notes, activity, export/delete | WORKING | Local browser storage; export excludes connection token. |
| Installed app launch, native camera, notification reading | PLATFORM LIMITATION | Browser sandbox does not provide these capabilities. |
| Live trading intelligence | NOT IMPLEMENTED | No live prices, news, calendar, strategy signal or execution. |
| Manual position-size calculator | PARTIALLY WORKING | Uses user-supplied values; no price or broker specification is inferred. |

## PWA

| Area | Status | Detail |
|---|---|---|
| Install manifest and Android icons | WORKING | PNG icons are generated when packaging. Serve through HTTPS for installability. |
| Offline application shell | PARTIALLY WORKING | HTML/CSS/JS shell cached; chat API, web search, sites and voice provider need internet/browser support. |
| Update handling | PARTIALLY WORKING | Versioned cache deletes old app-shell caches; new assets activate on normal service-worker lifecycle. |
| Background wake phrase and reliable timer | PLATFORM LIMITATION | Not implemented; Android/browser may suspend background work. |

## Native Android

| Area | Status | Detail |
|---|---|---|
| Current launcher and phone actions | NOT TESTED | Existing Activity was kept unchanged at user request. A compatibility Claude bridge blocks provider-key use; launcher AI chat does not connect to backend. |
| Compose UI and MVVM core | NOT IMPLEMENTED | Compose/MVVM classes and dependencies are included, but not attached to the launcher. |
| App open, search, alarms, timers, calls, WhatsApp | NOT TESTED | The retained legacy phone-action code exists, but was not built or device-tested here. Calls/messages are handoffs, never auto-sent. |
| Native camera/gallery picker | NOT IMPLEMENTED | Planned actions exist in the new core model but are not connected to the retained launcher. |
| Secure native backend chat | NOT IMPLEMENTED | Web/PWA use the backend. The old launcher must be replaced/updated before its AI chat is safe and functional. |
| Notification access, background wake word, CameraX | PLATFORM LIMITATION | Not integrated; Android special access/foreground service and separate user approval would be required. |

## Architecture-only / future modules

| Module | Status | Detail |
|---|---|---|
| Voice Intelligence | PARTIALLY WORKING | Tap-to-talk where supported; no always-on listener. |
| Phone Automation | PARTIALLY WORKING | Limited intent and web handoffs; no lock-screen or app-protection bypass. |
| Camera/Photography | PARTIALLY WORKING | External camera handoff only; no CameraX analysis. |
| Video Editing | NOT IMPLEMENTED | No engine or editor integration. |
| Image Generation/Editing | REQUIRES EXTERNAL API | No provider configured. |
| Forex/Gold/Crypto trading | NOT IMPLEMENTED | No market data or trading provider. |
| Coding/Software Development | REQUIRES EXTERNAL API | Text answers only; no repository write or code execution. |
| Excel/Data/Documents | NOT IMPLEMENTED | No document-generation tools. |
| Business Management | NOT IMPLEMENTED | No integrations. |
| Social Media | PARTIALLY WORKING | Opens sites/apps after user review; no account automation. |
| Travel Planning | REQUIRES EXTERNAL API | Text planning only; no live bookings/prices. |
| Research/Web Search | PARTIALLY WORKING | User-approved search links; no page scraping. |
| Education | REQUIRES EXTERNAL API | Text answers through configured backend. |
| File Management | PLATFORM LIMITATION | No arbitrary device file access; picker-based user selection only. |
| Audio/Music | PARTIALLY WORKING | Text-to-speech only. |
| Learning/Memory | PARTIALLY WORKING | Explicit local tasks, notes/history and export/delete; no model training. |
| Personal Assistant | PARTIALLY WORKING | Chat/tasks/notes/activity and supported handoffs. |
| Security/Permissions | PARTIALLY WORKING | Backend auth, action confirmation and data controls; OS permission review stays with user. |

## Validation status

Backend tests and source packaging can run locally with Node.js and Python. Android SDK/Gradle are not installed in the current environment, so no APK build or device test is claimed. GitHub Actions is configured as the cloud-build path.
