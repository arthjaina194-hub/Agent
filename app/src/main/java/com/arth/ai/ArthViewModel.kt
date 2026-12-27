package com.arth.ai

import android.app.Application
import android.os.Handler
import android.os.Looper
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.UUID

data class ArthUiState(
    val screen: String = "Home",
    val messages: List<ChatMessage> = emptyList(),
    val tasks: List<LocalItem> = emptyList(),
    val notes: List<LocalItem> = emptyList(),
    val journal: List<LocalItem> = emptyList(),
    val activity: List<ActivityItem> = emptyList(),
    val pendingAction: PhoneAction? = null,
    val backendUrl: String = "",
    val backendConnected: Boolean = false,
    val speakReplies: Boolean = false,
    val loading: Boolean = false,
    val error: String? = null
)

class ArthViewModel(application: Application) : AndroidViewModel(application) {
    private val preferences = application.getSharedPreferences("arth_memory", Application.MODE_PRIVATE)
    private val secureTokenStore = SecureTokenStore
    private val apiClient = ArthApiClient()
    private val handler = Handler(Looper.getMainLooper())
    private val timerCallbacks = mutableSetOf<Runnable>()
    private val mutableState = MutableStateFlow(loadState())
    val state: StateFlow<ArthUiState> = mutableState.asStateFlow()

    private fun loadState(): ArthUiState {
        val savedMessages = readArray("chat").mapNotNull { item ->
            runCatching { ChatMessage(item.getString("role"), item.getString("text"), item.getLong("createdAt")) }.getOrNull()
        }
        val savedTasks = readItems("tasks")
        val savedNotes = readItems("notes")
        val savedJournal = readItems("journal")
        val savedActivity = readArray("activity").mapNotNull { item ->
            runCatching { ActivityItem(item.getString("title"), item.getLong("createdAt")) }.getOrNull()
        }
        return ArthUiState(
            messages = savedMessages,
            tasks = savedTasks,
            notes = savedNotes,
            journal = savedJournal,
            activity = savedActivity,
            backendUrl = preferences.getString("backend_url", "").orEmpty(),
            backendConnected = preferences.getString("backend_url", "").orEmpty().isNotBlank(),
            speakReplies = preferences.getBoolean("speak_replies", false)
        )
    }

    private fun readArray(key: String): List<JSONObject> = try {
        val array = JSONArray(preferences.getString(key, "[]"))
        (0 until array.length()).mapNotNull { array.optJSONObject(it) }
    } catch (_: org.json.JSONException) {
        emptyList()
    }

    private fun readItems(key: String): List<LocalItem> = readArray(key).mapNotNull { item ->
        try {
            LocalItem(item.getString("id"), item.getString("text"), item.getLong("createdAt"), item.optBoolean("done"))
        } catch (_: org.json.JSONException) {
            null
        }
    }

    fun changeScreen(screen: String) {
        mutableState.value = mutableState.value.copy(screen = screen)
    }

    fun send(message: String) {
        val text = message.trim()
        if (text.isEmpty() || mutableState.value.loading) return
        appendMessage("user", text)
        recordActivity("Chat · ${text.take(90)}")

        if (text.lowercase() in setOf("stop all", "sab band", "sab roko", "सब रोक दो")) {
            stopAll()
            appendMessage("assistant", "Arth ke timers aur voice response rok diye. Doosre apps ko Android se control karein.")
            return
        }

        val decision = ArthCommandRouter.route(text)
        if (decision != null) {
            val action = decision.action
            when (action) {
                is PhoneAction.AddTask -> {
                    mutableState.value = mutableState.value.copy(
                        tasks = listOf(LocalItem(UUID.randomUUID().toString(), action.text, System.currentTimeMillis())) + mutableState.value.tasks
                    )
                    persist()
                    appendMessage("assistant", decision.reply)
                }
                is PhoneAction.SaveNote -> {
                    mutableState.value = mutableState.value.copy(
                        notes = listOf(LocalItem(UUID.randomUUID().toString(), action.text, System.currentTimeMillis())) + mutableState.value.notes
                    )
                    persist()
                    appendMessage("assistant", decision.reply)
                }
                null -> appendMessage("assistant", decision.reply)
                else -> {
                    mutableState.value = mutableState.value.copy(pendingAction = action)
                    appendMessage("assistant", decision.reply)
                }
            }
            return
        }

        askBackend(text)
    }

    private fun askBackend(text: String) {
        val current = mutableState.value
        if (current.backendUrl.isBlank()) {
            appendMessage("assistant", "Claude/AI backend set nahi hai. Settings mein apne secure backend ka HTTPS URL aur access token save karein. Provider API key app mein kabhi na daalein.")
            return
        }
        val token = try {
            secureTokenStore.read(getApplication())
        } catch (error: IOException) {
            appendMessage("assistant", error.message ?: "Saved backend token could not be read.")
            return
        }
        if (token.isBlank()) {
            appendMessage("assistant", "Backend access token missing hai. Settings mein apne backend ka access token save karein.")
            return
        }
        mutableState.value = mutableState.value.copy(loading = true, error = null)
        viewModelScope.launch {
            val reply = try {
                withContext(Dispatchers.IO) {
                    apiClient.ask(current.backendUrl, token, text, detectLanguage(text))
                }
            } catch (error: IOException) {
                "AI backend error: ${error.message ?: "request failed"}"
            } finally {
                mutableState.value = mutableState.value.copy(loading = false)
            }
            appendMessage("assistant", reply)
            recordActivity("AI answer received")
        }
    }

    private fun detectLanguage(text: String): String = when {
        Regex("[\\u0900-\\u097f]").containsMatchIn(text) -> "hi-IN"
        Regex("\\b(kya|kaise|hai|karna|kholo|batao|mujhe|yaad|bhejo)\\b", RegexOption.IGNORE_CASE).containsMatchIn(text) -> "hi-IN"
        else -> "auto"
    }

    fun takePendingAction(): PhoneAction? {
        val action = mutableState.value.pendingAction
        mutableState.value = mutableState.value.copy(pendingAction = null)
        return action
    }

    fun actionFinished(message: String) {
        appendMessage("assistant", message)
        recordActivity(message.take(120))
    }

    fun addTask(text: String) {
        val clean = text.trim()
        if (clean.isEmpty()) return
        mutableState.value = mutableState.value.copy(
            tasks = listOf(LocalItem(UUID.randomUUID().toString(), clean, System.currentTimeMillis())) + mutableState.value.tasks
        )
        persist()
        recordActivity("Task added · ${clean.take(90)}")
    }

    fun addNote(text: String) {
        val clean = text.trim()
        if (clean.isEmpty()) return
        mutableState.value = mutableState.value.copy(
            notes = listOf(LocalItem(UUID.randomUUID().toString(), clean, System.currentTimeMillis())) + mutableState.value.notes
        )
        persist()
        recordActivity("Note saved · ${clean.take(90)}")
    }

    fun addJournal(text: String) {
        val clean = text.trim()
        if (clean.isEmpty()) return
        mutableState.value = mutableState.value.copy(
            journal = listOf(LocalItem(UUID.randomUUID().toString(), "Trade: $clean", System.currentTimeMillis())) + mutableState.value.journal
        )
        persist()
        recordActivity("Trading journal entry saved")
    }

    fun backendToken(): String = secureTokenStore.read(getApplication())

    fun toggleTask(id: String) {
        mutableState.value = mutableState.value.copy(tasks = mutableState.value.tasks.map {
            if (it.id == id) it.copy(done = !it.done) else it
        })
        persist()
    }

    fun deleteTask(id: String) {
        mutableState.value = mutableState.value.copy(tasks = mutableState.value.tasks.filterNot { it.id == id })
        persist()
    }

    fun deleteNote(id: String) {
        mutableState.value = mutableState.value.copy(notes = mutableState.value.notes.filterNot { it.id == id })
        persist()
    }

    fun clearActivity() {
        mutableState.value = mutableState.value.copy(activity = emptyList())
        persist()
    }

    fun saveConnection(url: String, token: String) {
        try {
            val normalizedUrl = url.trim().trimEnd('/')
            if (normalizedUrl.isNotEmpty() && !normalizedUrl.startsWith("https://")) {
                throw IOException("Backend URL must use HTTPS. Use a valid hosted HTTPS address.")
            }
            secureTokenStore.write(getApplication(), token.trim())
            preferences.edit().putString("backend_url", normalizedUrl).apply()
            mutableState.value = mutableState.value.copy(
                backendUrl = normalizedUrl,
                backendConnected = normalizedUrl.isNotEmpty(),
                error = null
            )
        } catch (error: IOException) {
            mutableState.value = mutableState.value.copy(error = error.message)
        }
    }

    fun setSpeakReplies(enabled: Boolean) {
        preferences.edit().putBoolean("speak_replies", enabled).apply()
        mutableState.value = mutableState.value.copy(speakReplies = enabled)
    }

    fun exportMemory(): String = apiClient.exportJson(
        mutableState.value.tasks,
        mutableState.value.notes,
        mutableState.value.journal,
        mutableState.value.messages,
        mutableState.value.activity
    )

    fun deleteMemory() {
        preferences.edit().remove("tasks").remove("notes").remove("journal").remove("chat").remove("activity").apply()
        mutableState.value = mutableState.value.copy(
            tasks = emptyList(),
            notes = emptyList(),
            journal = emptyList(),
            messages = emptyList(),
            activity = emptyList()
        )
    }

    fun stopAll() {
        timerCallbacks.forEach(handler::removeCallbacks)
        timerCallbacks.clear()
        mutableState.value = mutableState.value.copy(pendingAction = null)
    }

    private fun appendMessage(role: String, text: String) {
        val messages = (mutableState.value.messages + ChatMessage(role, text, System.currentTimeMillis())).takeLast(100)
        mutableState.value = mutableState.value.copy(messages = messages)
        persist()
    }

    private fun recordActivity(title: String) {
        mutableState.value = mutableState.value.copy(
            activity = (listOf(ActivityItem(title, System.currentTimeMillis())) + mutableState.value.activity).take(100)
        )
        persist()
    }

    private fun persist() {
        val current = mutableState.value
        val taskJson = JSONArray().apply { current.tasks.forEach { put(itemToJson(it)) } }
        val noteJson = JSONArray().apply { current.notes.forEach { put(itemToJson(it)) } }
        val journalJson = JSONArray().apply { current.journal.forEach { put(itemToJson(it)) } }
        val chatJson = JSONArray().apply {
            current.messages.forEach { put(JSONObject().put("role", it.role).put("text", it.text).put("createdAt", it.createdAt)) }
        }
        val activityJson = JSONArray().apply {
            current.activity.forEach { put(JSONObject().put("title", it.title).put("createdAt", it.createdAt)) }
        }
        preferences.edit()
            .putString("tasks", taskJson.toString())
            .putString("notes", noteJson.toString())
            .putString("journal", journalJson.toString())
            .putString("chat", chatJson.toString())
            .putString("activity", activityJson.toString())
            .apply()
    }

    private fun itemToJson(item: LocalItem) = JSONObject()
        .put("id", item.id)
        .put("text", item.text)
        .put("createdAt", item.createdAt)
        .put("done", item.done)

    override fun onCleared() {
        stopAll()
        super.onCleared()
    }
}
