(() => {
  "use strict";

  const STORE_KEY = "arthai.web.state.v1";
  const CONNECTION_KEY = "arthai.web.connection.v1";
  const AGENTS = [
    ["Voice Intelligence", "PARTIALLY WORKING", "Browser speech recognition and speech output are used only when requested. No always-on wake phrase."],
    ["Android Phone Automation", "PARTIALLY WORKING", "Web links, local timers, and confirmation-gated tel/WhatsApp handoffs. Installed-app access requires native Android."],
    ["Camera & Photography", "PLATFORM LIMITATION", "Web/PWA camera access is not included; use Android camera intents in the native app."],
    ["Video Editing", "NOT IMPLEMENTED", "No editor integration is connected."],
    ["Image Generation & Editing", "REQUIRES EXTERNAL API", "No image provider is configured."],
    ["Trading Intelligence", "PARTIALLY WORKING", "Manual risk-size calculator and local journal; no market feed, signals, or order execution."],
    ["Coding & Software Development", "REQUIRES EXTERNAL API", "General text assistance uses the configured backend; no file-writing or execution tools are connected."],
    ["Excel, Data & Documents", "NOT IMPLEMENTED", "No spreadsheet or document generation integration is included."],
    ["Business Management", "NOT IMPLEMENTED", "No external business systems are connected."],
    ["Social Media", "PARTIALLY WORKING", "Can open public web destinations after confirmation; no account automation."],
    ["Travel Planning", "REQUIRES EXTERNAL API", "General planning answers need the configured AI backend; no live booking or prices."],
    ["Research & Web Search", "PARTIALLY WORKING", "Opens a user-confirmed Google/YouTube search; no automatic page scraping."],
    ["Education", "REQUIRES EXTERNAL API", "General text explanations use the configured AI backend."],
    ["File Management", "PLATFORM LIMITATION", "The browser cannot inspect or organize arbitrary device files."],
    ["Audio & Music", "PARTIALLY WORKING", "Browser speech output only; no music library access."],
    ["Learning & Memory", "PARTIALLY WORKING", "Explicit local tasks, notes, settings, and export/delete controls; no model training."],
    ["Personal Assistant", "PARTIALLY WORKING", "Chat, tasks, notes, activity log, timers, and safe web handoffs."],
    ["Security & Permissions", "PARTIALLY WORKING", "Confirmation gates and Stop All. Browser/OS permission review remains in device settings."]
  ];

  const freshState = () => ({ tasks: [], notes: [], journal: [], history: [], activity: [], speechOutput: false, voiceLanguage: "auto" });
  let state = loadState();
  let connection = loadConnection();
  let activeRecognition = null;
  let timerHandles = new Set();
  let confirmationAction = null;
  let toastTimer;

  const $ = (selector) => document.querySelector(selector);
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
      return { ...freshState(), ...saved };
    } catch {
      return freshState();
    }
  }

  function loadConnection() {
    try {
      return { endpoint: "/api/chat", token: "", ...JSON.parse(localStorage.getItem(CONNECTION_KEY) || "{}") };
    } catch {
      return { endpoint: "/api/chat", token: "" };
    }
  }

  function saveState() {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    renderAll();
  }

  function saveConnection() {
    localStorage.setItem(CONNECTION_KEY, JSON.stringify(connection));
    updateConnectionStatus();
  }

  function logActivity(kind, detail) {
    state.activity.unshift({ kind, detail, at: new Date().toISOString() });
    state.activity = state.activity.slice(0, 100);
    saveState();
  }

  function toast(message) {
    const element = $("#toast");
    element.textContent = message;
    element.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove("show"), 2800);
  }

  function openView(name) {
    const target = document.getElementById(`view-${name}`);
    if (!target) return;
    document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view === target));
    document.querySelectorAll(".nav-item").forEach((button) => button.classList.toggle("active", button.dataset.view === name));
    if (name === "chat") setTimeout(() => $("#chat-input").focus(), 80);
    history.replaceState(null, "", `#${name}`);
  }

  function detectLanguage(text) {
    if (/[\u0900-\u097f]/u.test(text)) return "hi-IN";
    if (/\b(kya|kaise|hai|karna|kholo|batao|mujhe|yaad|bhejo|chalu|band)\b/i.test(text)) return "hi-IN";
    return navigator.language || "en-IN";
  }

  function addChat(role, content) {
    const message = { role, content: String(content), at: new Date().toISOString() };
    state.history.push(message);
    state.history = state.history.slice(-100);
    saveState();
    const row = document.createElement("article");
    row.className = `message ${role === "user" ? "user" : "arth"}`;
    row.innerHTML = `<span class="avatar">${role === "user" ? "Y" : "A"}</span><div><strong>${role === "user" ? "You" : "Arth"}</strong><p>${escapeHtml(message.content)}</p></div>`;
    $("#chat-messages").append(row);
    $("#chat-messages").scrollTop = $("#chat-messages").scrollHeight;
    if (role !== "user" && state.speechOutput && "speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(message.content);
      utterance.lang = detectLanguage(message.content);
      speechSynthesis.speak(utterance);
    }
  }

  function askConfirmation(title, description, action) {
    confirmationAction = action;
    $("#confirm-title").textContent = title;
    $("#confirm-message").textContent = description;
    $("#confirm-dialog").hidden = false;
    $("#confirm-continue").focus();
  }

  function normalizeCommand(text) {
    return text.toLocaleLowerCase().trim().replace(/[.!?।]+$/u, "").replace(/\s+/g, " ");
  }

  function extractSearch(text, normalized) {
    const y = text.match(/^(?:search\s+)?youtube\s+(?:for|pe|par)\s+(.+)$/i);
    if (y) return { query: y[1], type: "youtube" };
    const g = text.match(/^(?:search(?:\s+google)?\s+for|google\s+par|search\s+for|look\s+up)\s+(.+)$/i);
    if (g) return { query: g[1], type: "google" };
    const hi = text.match(/(?:youtube|यूट्यूब).{0,14}(?:पर|pe|में)\s+(.+)/iu);
    if (hi) return { query: hi[1], type: "youtube" };
    return null;
  }

  function handleLocalCommand(text) {
    const n = normalizeCommand(text);
    if (/^(stop all|sab band|sab roko|रोक दो)$/iu.test(n)) {
      stopAll();
      return "Voice playback and Arth timers stopped. Already-opened apps or calls are controlled by Android/browser.";
    }

    const search = extractSearch(text, n);
    if (search?.query) {
      const url = search.type === "youtube"
        ? `https://www.youtube.com/results?search_query=${encodeURIComponent(search.query)}`
        : `https://www.google.com/search?q=${encodeURIComponent(search.query)}`;
      askConfirmation("Open web search?", `${search.type === "youtube" ? "YouTube" : "Google"} search: ${search.query}`, () => window.open(url, "_blank", "noopener"));
      logActivity("Search", `${search.type}: ${search.query}`);
      return "I’ve prepared the search. Continue to open it.";
    }

    const open = n.match(/^(?:please\s+)?(?:open|launch|start|kholo|chalao)\s+(.+)$/i)
      || text.match(/^(?:मुझे\s+)?(.+?)\s+(?:खोलो|खोलिए)$/u);
    if (open?.[1]) {
      const name = open[1].trim();
      const destinations = {
        instagram: "https://www.instagram.com/",
        whatsapp: "https://web.whatsapp.com/",
        youtube: "https://www.youtube.com/",
        chrome: "https://www.google.com/chrome/",
        gallery: "https://photos.google.com/",
        photos: "https://photos.google.com/"
      };
      const key = name.toLowerCase();
      const url = destinations[key] || (/^https:\/\//i.test(name) ? name : null);
      if (!url) return `I can’t inspect installed apps from a browser. Try Instagram, WhatsApp, YouTube, Chrome, or Gallery; otherwise use the Android app.`;
      askConfirmation(`Open ${name}?`, "A browser can open the website, but cannot guarantee the installed app will launch.", () => window.open(url, "_blank", "noopener"));
      logActivity("Open website", name);
      return `Ready to open ${name}. Continue to leave this page.`;
    }

    const call = n.match(/^(?:call|phone|कॉल करो|फोन करो)\s+([+0-9][0-9 ()-]{4,})$/u);
    if (call) {
      const number = call[1].replace(/[ ()-]/g, "");
      askConfirmation("Open the phone dialer?", `Review this number before calling: ${number}. Arth will not place the call.`, () => { window.location.href = `tel:${encodeURIComponent(number)}`; });
      logActivity("Dialer handoff", number);
      return "The dialer is ready for your review. The call is not placed automatically.";
    }

    const message = n.match(/^(?:whatsapp|message on whatsapp|व्हाट्सएप)\s+([+0-9][0-9 ()-]{4,})\s+(?:saying\s+|message\s+)?(.+)$/u);
    if (message) {
      const number = message[1].replace(/[ +()-]/g, "");
      const body = message[2].trim();
      const url = `https://wa.me/${number}?text=${encodeURIComponent(body)}`;
      askConfirmation("Prepare WhatsApp message?", `Recipient: ${number}\nMessage: ${body}\nYou will review and tap Send in WhatsApp.`, () => window.open(url, "_blank", "noopener"));
      logActivity("WhatsApp handoff", `Prepared a message to ${number}`);
      return "The message is only prepared. You’ll review it and tap Send yourself.";
    }

    const timer = n.match(/^(?:set\s+)?timer(?:\s+for)?\s+(\d+)\s*(seconds?|minutes?|hours?|सेकंड|मिनट|घंटे)$/u);
    if (timer) {
      const amount = Number(timer[1]);
      const unit = timer[2];
      const seconds = amount * (/minute|मिनट/u.test(unit) ? 60 : /hour|घंटे/u.test(unit) ? 3600 : 1);
      if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > 86400) return "Please choose a timer from 1 second to 24 hours.";
      askConfirmation("Start an in-app timer?", `Start a ${amount} ${unit} timer in Arth? It may not alert reliably if the browser is closed or suspended.`, () => {
        const handle = setTimeout(() => {
          timerHandles.delete(handle);
          toast("Arth timer finished.");
          if ("Notification" in window && Notification.permission === "granted") new Notification("ARTH AI", { body: "Your in-app timer finished." });
        }, seconds * 1000);
        timerHandles.add(handle);
        if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
      });
      logActivity("Timer prepared", `${amount} ${unit}`);
      return "This is an in-app timer, not a reliable Android alarm. Continue to start it.";
    }

    const task = text.match(/^(?:add\s+task|task|remind\s+me\s+to|याद दिलाओ|टास्क जोड़ो)\s*:?\s*(.+)$/iu);
    if (task?.[1]) {
      state.tasks.unshift({ id: crypto.randomUUID(), text: task[1].trim(), done: false, at: new Date().toISOString() });
      logActivity("Task added", task[1].trim());
      saveState();
      return "Task saved on this device. This does not create an Android reminder or notification.";
    }

    const note = text.match(/^(?:note|save note|नोट|नोट लिखो)\s*:?\s*(.+)$/iu);
    if (note?.[1]) {
      state.notes.unshift({ id: crypto.randomUUID(), text: note[1].trim(), at: new Date().toISOString() });
      logActivity("Note saved", note[1].trim());
      saveState();
      return "Note saved locally on this device.";
    }

    const journal = text.match(/^(?:journal|trade journal|ट्रेड जर्नल)\s*:?\s*(.+)$/iu);
    if (journal?.[1]) {
      state.journal.unshift({ id: crypto.randomUUID(), text: journal[1].trim(), at: new Date().toISOString() });
      logActivity("Trading journal entry saved", journal[1].trim());
      saveState();
      return "Trading journal entry saved locally. This is not a trade signal or order.";
    }

    if (/^(?:show\s+)?(?:my\s+)?tasks$|मेरे टास्क/u.test(n)) {
      const openTasks = state.tasks.filter((item) => !item.done);
      return openTasks.length ? `Your open tasks:\n${openTasks.map((item, index) => `${index + 1}. ${item.text}`).join("\n")}` : "You have no open tasks.";
    }
    return null;
  }

  async function askBackend(text) {
    if (!connection.endpoint) throw new Error("Open Settings and enter your backend chat URL.");
    if (!connection.token) throw new Error("Open Settings and enter the backend access token. Never enter your provider API key here.");
    const response = await fetch(connection.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${connection.token}` },
      body: JSON.stringify({ message: text, language: detectLanguage(text) })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `Backend returned HTTP ${response.status}.`);
    if (typeof body.reply !== "string" || !body.reply.trim()) throw new Error("Backend returned no reply.");
    return body.reply;
  }

  async function submitMessage(text) {
    const command = text.trim();
    if (!command) return;
    openView("chat");
    addChat("user", command);
    logActivity("Chat", command.slice(0, 120));
    const localReply = handleLocalCommand(command);
    if (localReply !== null) {
      addChat("arth", localReply);
      return;
    }
    const pending = document.createElement("article");
    pending.className = "message arth";
    pending.innerHTML = '<span class="avatar">A</span><div><strong>Arth</strong><p>Thinking…</p></div>';
    $("#chat-messages").append(pending);
    try {
      const reply = await askBackend(command);
      pending.remove();
      addChat("arth", reply);
      logActivity("AI answer", "Received a text reply from the configured backend.");
    } catch (error) {
      pending.remove();
      addChat("arth", `I couldn’t get an AI reply: ${error.message}`);
      logActivity("Backend error", error.message);
    }
  }

  function startVoice() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      $("#voice-status").textContent = "This browser does not support speech recognition. Type your command instead.";
      return;
    }
    if (activeRecognition) {
      activeRecognition.stop();
      return;
    }
    const recognition = new Recognition();
    activeRecognition = recognition;
    recognition.lang = state.voiceLanguage === "auto" ? (navigator.language || "en-IN") : state.voiceLanguage;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    $("#voice-status").textContent = "Listening now. Tap the mic again or wait for speech to finish.";
    recognition.onresult = (event) => {
      const text = event.results?.[0]?.[0]?.transcript;
      if (text) {
        $("#chat-input").value = text;
        $("#voice-status").textContent = `Heard: ${text} — review and tap Send.`;
      }
    };
    recognition.onerror = (event) => { $("#voice-status").textContent = `Voice input error: ${event.error}.`; };
    recognition.onend = () => { activeRecognition = null; };
    recognition.start();
  }

  function stopAll() {
    if (activeRecognition) activeRecognition.stop();
    activeRecognition = null;
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    for (const handle of timerHandles) clearTimeout(handle);
    timerHandles.clear();
    confirmationAction = null;
    $("#confirm-dialog").hidden = true;
    $("#voice-status").textContent = "Stopped voice playback/input and all Arth in-app timers.";
    toast("Arth stopped.");
    logActivity("Stop all", "Stopped Arth voice and in-app timers.");
  }

  function renderTasks() {
    const tasks = state.tasks.map((item) => `
      <article class="panel list-item ${item.done ? "completed" : ""}">
        <button class="check-button" type="button" data-task-toggle="${escapeHtml(item.id)}" aria-label="${item.done ? "Reopen" : "Complete"} task">${item.done ? "✓" : ""}</button>
        <div class="item-copy"><p>${escapeHtml(item.text)}</p><small>${new Date(item.at).toLocaleString()}</small></div>
        <button class="delete-button" type="button" data-task-delete="${escapeHtml(item.id)}" aria-label="Delete task">×</button>
      </article>`).join("");
    $("#task-list").innerHTML = tasks || '<div class="panel empty-state">No tasks yet. Add one above or tell Arth “Add task: …”.</div>';
    const notes = state.notes.map((item) => `
      <article class="panel list-item"><span class="stat-icon">✦</span><div class="item-copy"><p>${escapeHtml(item.text)}</p><small>${new Date(item.at).toLocaleString()}</small></div><button class="delete-button" type="button" data-note-delete="${escapeHtml(item.id)}" aria-label="Delete note">×</button></article>`).join("");
    $("#note-list").innerHTML = notes || '<div class="panel empty-state">No saved notes.</div>';
  }

  function activityMarkup(item) {
    return `<article class="panel list-item"><span class="stat-icon">⌁</span><div class="item-copy"><p>${escapeHtml(item.kind)} · ${escapeHtml(item.detail)}</p><small>${new Date(item.at).toLocaleString()}</small></div></article>`;
  }

  function renderActivity() {
    const markup = state.activity.map(activityMarkup).join("");
    $("#activity-list").innerHTML = markup || '<div class="panel empty-state">Activity will appear here on this device.</div>';
    $("#dashboard-activity").innerHTML = state.activity.slice(0, 3).map(activityMarkup).join("") || '<div class="empty-state">No activity yet.</div>';
  }

  function renderAgents() {
    $("#agent-list").innerHTML = AGENTS.map(([name, status, description]) => {
      const style = status === "WORKING" ? "status-working" : status === "PARTIALLY WORKING" ? "status-partial" : "";
      return `<article class="panel agent-card"><h3>${escapeHtml(name)}</h3><span class="status ${style}">${escapeHtml(status)}</span><p>${escapeHtml(description)}</p></article>`;
    }).join("");
  }

  function renderJournal() {
    const entries = state.journal.map((item) => `
      <article class="panel list-item">
        <span class="stat-icon">◉</span>
        <div class="item-copy"><p>${escapeHtml(item.text)}</p><small>${new Date(item.at).toLocaleString()}</small></div>
        <button class="delete-button" type="button" data-journal-delete="${escapeHtml(item.id)}" aria-label="Delete journal entry">×</button>
      </article>`).join("");
    $("#journal-list").innerHTML = entries || '<div class="empty-state">No trading journal entries saved.</div>';
  }

  function renderAll() {
    renderTasks();
    renderActivity();
    renderAgents();
    renderJournal();
    $("#task-count").textContent = state.tasks.filter((item) => !item.done).length;
    $("#memory-count").textContent = state.notes.length;
    $("#activity-count").textContent = state.activity.length;
  }

  function updateConnectionStatus() {
    const connected = Boolean(connection.endpoint && connection.token);
    $("#connection-label").textContent = connected ? "Backend configured" : "Local mode";
    $(".connection").classList.toggle("online", connected);
  }

  function exportMemory() {
    const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), data: state }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "arth-ai-memory.json";
    link.click();
    URL.revokeObjectURL(url);
    toast("Your local data export was prepared.");
  }

  function setup() {
    $("#today-label").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
    document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => openView(button.dataset.view)));
    document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => openView(button.dataset.go)));
    document.querySelectorAll("[data-example]").forEach((button) => button.addEventListener("click", () => submitMessage(button.dataset.example)));
    $("#chat-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const field = $("#chat-input");
      const text = field.value;
      field.value = "";
      void submitMessage(text);
    });
    $("#voice-button").addEventListener("click", startVoice);
    $("#task-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const field = $("#task-input");
      const text = field.value.trim();
      if (!text) return;
      state.tasks.unshift({ id: crypto.randomUUID(), text, done: false, at: new Date().toISOString() });
      field.value = "";
      logActivity("Task added", text);
      saveState();
      toast("Task saved on this device.");
    });
    $("#task-list").addEventListener("click", (event) => {
      const toggle = event.target.closest("[data-task-toggle]");
      const remove = event.target.closest("[data-task-delete]");
      if (toggle) {
        const item = state.tasks.find((task) => task.id === toggle.dataset.taskToggle);
        if (item) item.done = !item.done;
        logActivity(item?.done ? "Task completed" : "Task reopened", item?.text || "");
      } else if (remove) {
        state.tasks = state.tasks.filter((task) => task.id !== remove.dataset.taskDelete);
        logActivity("Task deleted", "Removed a local task.");
      }
      saveState();
    });
    $("#note-list").addEventListener("click", (event) => {
      const remove = event.target.closest("[data-note-delete]");
      if (!remove) return;
      state.notes = state.notes.filter((note) => note.id !== remove.dataset.noteDelete);
      saveState();
    });
    $("#journal-list").addEventListener("click", (event) => {
      const remove = event.target.closest("[data-journal-delete]");
      if (!remove) return;
      state.journal = state.journal.filter((item) => item.id !== remove.dataset.journalDelete);
      saveState();
    });
    $("#clear-activity").addEventListener("click", () => {
      if (!window.confirm("Clear activity history stored on this device?")) return;
      state.activity = [];
      saveState();
    });
    $("#backend-url").value = connection.endpoint;
    $("#backend-token").value = connection.token;
    $("#speech-output").checked = state.speechOutput;
    $("#speech-output").addEventListener("change", (event) => {
      state.speechOutput = event.target.checked;
      saveState();
    });
    $("#voice-language").value = state.voiceLanguage;
    $("#voice-language").addEventListener("change", (event) => {
      state.voiceLanguage = event.target.value;
      saveState();
    });
    $("#backend-form").addEventListener("submit", (event) => {
      event.preventDefault();
      connection.endpoint = $("#backend-url").value.trim() || "/api/chat";
      connection.token = $("#backend-token").value.trim();
      saveConnection();
      toast("Backend connection settings saved on this browser.");
    });
    $("#export-memory").addEventListener("click", exportMemory);
    $("#delete-memory").addEventListener("click", () => {
      if (!window.confirm("Permanently delete local tasks, notes, chat history and activity?")) return;
      state = freshState();
      localStorage.removeItem(STORE_KEY);
      localStorage.removeItem(CONNECTION_KEY);
      connection = { endpoint: "/api/chat", token: "" };
      $("#backend-url").value = connection.endpoint;
      $("#backend-token").value = "";
      $("#speech-output").checked = false;
      saveState();
      updateConnectionStatus();
      $("#chat-messages").innerHTML = "";
      addChat("arth", "Local data deleted. You can start fresh.");
    });
    $("#confirm-cancel").addEventListener("click", () => {
      confirmationAction = null;
      $("#confirm-dialog").hidden = true;
    });
    $("#confirm-continue").addEventListener("click", () => {
      const action = confirmationAction;
      confirmationAction = null;
      $("#confirm-dialog").hidden = true;
      if (action) action();
    });
    $("#stop-all").addEventListener("click", stopAll);
    $("#risk-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const balance = Number($("#balance").value);
      const risk = Number($("#risk-percent").value);
      const stop = Number($("#stop-distance").value);
      const tickValue = Number($("#tick-value").value);
      if (![balance, risk, stop, tickValue].every(Number.isFinite) || balance <= 0 || risk <= 0 || risk > 100 || stop <= 0 || tickValue <= 0) {
        $("#risk-result").textContent = "Enter positive valid numbers; risk must be at most 100%.";
        return;
      }
      const riskAmount = balance * risk / 100;
      const units = riskAmount / (stop * tickValue);
      $("#risk-result").textContent = `Estimated risk: ${riskAmount.toFixed(2)} · Size: ${units.toFixed(4)} lots (based only on your inputs).`;
    });
    $("#save-journal").addEventListener("click", () => {
      const note = $("#journal-entry").value.trim();
      const instrument = $("#journal-instrument").value.trim();
      if (!note) {
        toast("Write a journal note first.");
        return;
      }
      const text = instrument ? `${instrument}: ${note}` : note;
      state.journal.unshift({ id: crypto.randomUUID(), text, at: new Date().toISOString() });
      $("#journal-entry").value = "";
      logActivity("Trading journal entry saved", text);
      saveState();
      toast("Journal entry saved locally.");
    });
    const startView = location.hash.slice(1);
    if (startView && $(`#view-${CSS.escape(startView)}`)) openView(startView);
    renderAll();
    updateConnectionStatus();
    const hasManifest = document.querySelector('link[rel="manifest"]');
    if (hasManifest && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => toast("Offline shell could not be updated."));
    }
    $("#chat-messages").innerHTML = "";
    if (state.history.length) {
      state.history.forEach((message) => addRestoredChat(message.role, message.content));
    } else {
      addRestoredChat("arth", "Namaste! Main yahin hoon. Type ya mic se command dein. Calls aur messages hamesha aapke confirmation ke baad hi open honge.");
    }
  }

  function addRestoredChat(role, content) {
    const row = document.createElement("article");
    row.className = `message ${role === "user" ? "user" : "arth"}`;
    row.innerHTML = `<span class="avatar">${role === "user" ? "Y" : "A"}</span><div><strong>${role === "user" ? "You" : "Arth"}</strong><p>${escapeHtml(content)}</p></div>`;
    $("#chat-messages").append(row);
  }

  setup();
})();
