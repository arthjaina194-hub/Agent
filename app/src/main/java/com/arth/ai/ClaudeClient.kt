package com.arth.ai

import java.io.IOException

/**
 * Compatibility bridge for the retained launcher. Provider credentials are not sent from this app.
 * The legacy screen is kept unchanged at the user's request; secure native chat is not integrated yet.
 */
internal class ClaudeClient {
    fun ask(apiKey: String, prompt: String): String {
        if (apiKey.isBlank() || prompt.isBlank()) throw IOException("A backend connection is required.")
        throw IOException("Secure backend chat is not connected to the retained native launcher yet. Use the Web/PWA backend for AI chat.")
    }
}
