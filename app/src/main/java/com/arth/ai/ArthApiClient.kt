package com.arth.ai

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

internal class ArthApiClient {
    fun ask(endpoint: String, accessToken: String, message: String, language: String): String {
        val connection = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = 45_000
            doOutput = true
            setRequestProperty("content-type", "application/json")
            setRequestProperty("authorization", "Bearer $accessToken")
        }
        try {
            val body = JSONObject()
                .put("message", message)
                .put("language", language)
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val response = (if (status in 200..299) connection.inputStream else connection.errorStream)
                ?.bufferedReader()?.use { it.readText() }
                ?: throw IOException("Backend returned an empty response (HTTP $status).")
            val data = try {
                JSONObject(response)
            } catch (error: org.json.JSONException) {
                throw IOException("Backend returned invalid JSON (HTTP $status).", error)
            }
            if (status !in 200..299) {
                throw IOException(data.optString("error").ifBlank { "Backend request failed (HTTP $status)." })
            }
            val reply = data.optString("reply").trim()
            if (reply.isEmpty()) throw IOException("Backend returned no reply text.")
            return reply
        } finally {
            connection.disconnect()
        }
    }

    fun exportJson(
        tasks: List<LocalItem>,
        notes: List<LocalItem>,
        journal: List<LocalItem>,
        history: List<ChatMessage>,
        activity: List<ActivityItem>
    ): String =
        JSONObject()
            .put("version", 1)
            .put("exportedAt", java.time.Instant.now().toString())
            .put("tasks", JSONArray().apply { tasks.forEach { put(itemJson(it)) } })
            .put("notes", JSONArray().apply { notes.forEach { put(itemJson(it)) } })
            .put("journal", JSONArray().apply { journal.forEach { put(itemJson(it)) } })
            .put("chatHistory", JSONArray().apply {
                history.forEach { put(JSONObject().put("role", it.role).put("text", it.text).put("createdAt", it.createdAt)) }
            })
            .put("activity", JSONArray().apply {
                activity.forEach { put(JSONObject().put("title", it.title).put("createdAt", it.createdAt)) }
            })
            .toString(2)

    private fun itemJson(item: LocalItem) =
        JSONObject().put("id", item.id).put("text", item.text).put("createdAt", item.createdAt).put("done", item.done)
}

data class LocalItem(
    val id: String,
    val text: String,
    val createdAt: Long,
    val done: Boolean = false
)

data class ChatMessage(val role: String, val text: String, val createdAt: Long)

data class ActivityItem(val title: String, val createdAt: Long)
