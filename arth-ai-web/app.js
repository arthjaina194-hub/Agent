(() => {
  "use strict";

  const KEYS = {
    journal: "arthAi.tradingJournal.v1",
    notes: "arthAi.quickNotes.v1",
    chat: "arthAi.chat.v1",
    connection: "arthAi.connection.v1"
  };

  const state = {
    journal: readJson(KEYS.journal, []),
    notes: readJson(KEYS.notes, []),
    chat: readJson(KEYS.chat, []),
    connection: readJson(KEYS.connection, {
      mode: "proxy",
      url: "",
      key: "",
      model: ""
    })
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  function readJson(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function toast(message) {
    const element = $("#toast");
    element.textContent = message;
    element.classList.add("show");
    clearTimeout(toast.timeout);
    toast.timeout = setTimeout(() => element.classList.remove("show"), 2600);
  }

  function openView(name) {
    $$(".view").forEach((view) => view.classList.toggle("active", view.id === `view-${name}`));
    $$(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === name));
    if (name === "chat") {
      setTimeout(() => $("#chat-input").focus(), 80);
    }
  }

  function formatTime(timestamp) {
    try {
      return new Date(timestamp).toLocaleString();
    } catch {
      return "";
    }
  }

  function renderJournal() {
    const targets = [$("#dashboard-journal"), $("#trading-list")];
    const markup = state.journal.length
      ? state.journal.map((entry) => `
          <article class="item">
            <strong>${escapeHtml(entry.title)}</strong>
            <button class="delete" type="button" data-delete-journal="${escapeHtml(entry.id)}" aria-label="Delete journal entry">×</button>
            <p>${escapeHtml(entry.entry)}</p>
            <time>${escapeHtml(formatTime(entry.createdAt))}</time>
          </article>
        `).join("")
      : '<div class="card empty">No trading journal entries yet.</div>';
    targets.forEach((target) => {
      if (target) target.innerHTML = markup;
    });
  }

  function renderNotes() {
    const target = $("#notes-list");
    const markup = state.notes.length
      ? state.notes.map((entry) => `
          <article class="item">
            <strong>Quick note</strong>
            <button class="delete" type="button" data-delete-note="${escapeHtml(entry.id)}" aria-label="Delete note">×</button>
            <p>${escapeHtml(entry.text)}</p>
            <time>${escapeHtml(formatTime(entry.createdAt))}</time>
          </article>
        `).join("")
      : '<div class="card empty">No quick notes yet.</div>';
    if (target) target.innerHTML = markup;
  }

  function renderChat() {
    const target = $("#chat-messages");
    if (!target) return;
    if (!state.chat.length) {
      target.innerHTML = '<article class="message assistant"><span>A</span><div><strong>Arth</strong><p>Namaste! Settings mein API/backend connection add karein.</p></div></article>';
      return;
    }
    target.innerHTML = state.chat.map((message) => `
      <article class="message ${message.role === "user" ? "user" : "assistant"}">
        <span>${message.role === "user" ? "Y" : "A"}</span>
        <div><strong>${message.role === "user" ? "You" : "Arth"}</strong><p>${escapeHtml(message.text)}</p></div>
      </article>
    `).join("");
    target.scrollTop = target.scrollHeight;
  }

  function addJournal(title, entry) {
    const cleanTitle = title.trim();
    const cleanEntry = entry.trim();
    if (!cleanTitle && !cleanEntry) {
      toast("Add an instrument or journal entry.");
      return;
    }
    state.journal.unshift({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      title: cleanTitle || "Trading journal",
      entry: cleanEntry || "(No details)",
      createdAt: Date.now()
    });
    saveJson(KEYS.journal, state.journal);
    renderJournal();
    toast("Journal entry saved.");
  }

  function addNote(text) {
    const clean = text.trim();
    if (!clean) {
      toast("Write a note first.");
      return;
    }
    state.notes.unshift({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      text: clean,
      createdAt: Date.now()
    });
    saveJson(KEYS.notes, state.notes);
    renderNotes();
    toast("Note saved.");
  }

  function appendChat(role, text) {
    state.chat.push({ role, text, createdAt: Date.now() });
    state.chat = state.chat.slice(-100);
    saveJson(KEYS.chat, state.chat);
    renderChat();
  }

  async function requestAi(message) {
    if (!state.connection.url) {
      throw new Error("Settings mein AI endpoint URL add karein.");
    }
    const headers = { "Content-Type": "application/json" };
    if (state.connection.key) {
      headers.Authorization = `Bearer ${state.connection.key}`;
    }
    let body;
    if (state.connection.mode === "direct") {
      body = {
        model: state.connection.model || "provider-model",
        messages: [
          ...state.chat
            .filter((item) => item.role === "user" || item.role === "assistant")
            .filter((item) => item.text !== "Thinking…")
            .slice(-20)
            .map((item) => ({
            role: item.role === "assistant" ? "assistant" : "user",
            content: item.text
          }))
        ]
      };
      if (!body.messages.length || body.messages[body.messages.length - 1].content !== message) {
        body.messages.push({ role: "user", content: message });
      }
    } else {
      body = { message, history: state.chat.slice(-20) };
    }

    const response = await fetch(state.connection.url, {
      method: "POST",
      headers,
      body: JSON.stringify(body)
    });
    const raw = await response.text();
    let payload = {};
    try {
      payload = raw ? JSON.parse(raw) : {};
    } catch {
      payload = { text: raw };
    }
    if (!response.ok) {
      throw new Error(payload.error || payload.message || `AI endpoint returned HTTP ${response.status}.`);
    }
    if (typeof payload.reply === "string") return payload.reply;
    if (typeof payload.text === "string") return payload.text;
    if (typeof payload.message === "string") return payload.message;
    if (typeof payload.output === "string") return payload.output;
    if (typeof payload.response === "string") return payload.response;
    if (Array.isArray(payload.choices) && typeof payload.choices[0]?.message?.content === "string") {
      return payload.choices[0].message.content;
    }
    if (typeof payload.content === "string") return payload.content;
    throw new Error("AI endpoint returned no readable text reply.");
  }

  async function sendChat(message) {
    const clean = message.trim();
    if (!clean) return;
    appendChat("user", clean);
    appendChat("assistant", "Thinking…");

    try {
      const reply = await requestAi(clean);
      state.chat[state.chat.length - 1] = {
        role: "assistant",
        text: reply,
        createdAt: Date.now()
      };
    } catch (error) {
      state.chat[state.chat.length - 1] = {
        role: "assistant",
        text: `Could not reach AI: ${error.message}`,
        createdAt: Date.now()
      };
    }
    saveJson(KEYS.chat, state.chat);
    renderChat();
  }

  function fillSettings() {
    $("#ai-mode").value = state.connection.mode || "proxy";
    $("#ai-url").value = state.connection.url || "";
    $("#ai-key").value = state.connection.key || "";
    $("#ai-model").value = state.connection.model || "";
  }

  function setup() {
    $$("[data-view]").forEach((button) => {
      button.addEventListener("click", () => openView(button.dataset.view));
    });

    $("#journal-form").addEventListener("submit", (event) => {
      event.preventDefault();
      addJournal($("#journal-title").value, $("#journal-entry").value);
      $("#journal-title").value = "";
      $("#journal-entry").value = "";
    });
    $("#trading-form").addEventListener("submit", (event) => {
      event.preventDefault();
      addJournal($("#trading-title").value, $("#trading-entry").value);
      $("#trading-title").value = "";
      $("#trading-entry").value = "";
    });
    $("#quick-note-form").addEventListener("submit", (event) => {
      event.preventDefault();
      addNote($("#quick-note").value);
      $("#quick-note").value = "";
    });
    $("#notes-form").addEventListener("submit", (event) => {
      event.preventDefault();
      addNote($("#notes-input").value);
      $("#notes-input").value = "";
    });
    $("#chat-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const input = $("#chat-input");
      const message = input.value;
      input.value = "";
      sendChat(message);
    });

    $("#dashboard-journal").addEventListener("click", (event) => {
      const button = event.target.closest("[data-delete-journal]");
      if (!button) return;
      state.journal = state.journal.filter((entry) => entry.id !== button.dataset.deleteJournal);
      saveJson(KEYS.journal, state.journal);
      renderJournal();
      toast("Journal entry deleted.");
    });
    $("#trading-list").addEventListener("click", (event) => {
      const button = event.target.closest("[data-delete-journal]");
      if (!button) return;
      state.journal = state.journal.filter((entry) => entry.id !== button.dataset.deleteJournal);
      saveJson(KEYS.journal, state.journal);
      renderJournal();
      toast("Journal entry deleted.");
    });
    $("#notes-list").addEventListener("click", (event) => {
      const button = event.target.closest("[data-delete-note]");
      if (!button) return;
      state.notes = state.notes.filter((entry) => entry.id !== button.dataset.deleteNote);
      saveJson(KEYS.notes, state.notes);
      renderNotes();
      toast("Note deleted.");
    });

    $("#save-ai").addEventListener("click", () => {
      const url = $("#ai-url").value.trim();
      if (url && !/^https?:\/\//i.test(url) && !/^https?:\/\//i.test(location.protocol)) {
        toast("Enter a complete http(s) endpoint URL.");
        return;
      }
      state.connection = {
        mode: $("#ai-mode").value,
        url,
        key: $("#ai-key").value,
        model: $("#ai-model").value.trim()
      };
      saveJson(KEYS.connection, state.connection);
      toast(url ? "AI connection saved locally." : "AI endpoint removed.");
    });
    $("#delete-ai").addEventListener("click", () => {
      state.connection = { mode: "proxy", url: "", key: "", model: "" };
      saveJson(KEYS.connection, state.connection);
      fillSettings();
      toast("Saved AI connection removed.");
    });
    $("#clear-local").addEventListener("click", () => {
      if (!window.confirm("Delete all journal entries, notes, chat history, and AI settings?")) return;
      Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
      state.journal = [];
      state.notes = [];
      state.chat = [];
      state.connection = { mode: "proxy", url: "", key: "", model: "" };
      renderJournal();
      renderNotes();
      renderChat();
      fillSettings();
      toast("ARTH AI local data deleted.");
    });
    $("#theme-stop").addEventListener("click", () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      toast("Stopped speech output.");
    });

    fillSettings();
    renderJournal();
    renderNotes();
    renderChat();

    if ("serviceWorker" in navigator && location.protocol !== "file:" && location.protocol !== "capacitor:" && location.protocol !== "app:") {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  setup();
})();
