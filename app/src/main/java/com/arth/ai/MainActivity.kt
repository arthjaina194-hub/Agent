package com.arth.ai

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognizerIntent
import android.view.Gravity
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.content.Context
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.io.IOException
import java.util.Locale
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private val worker = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val agent = PhoneAgent()
    private val claude = ClaudeClient()
    private lateinit var preferences: SharedPreferences
    private lateinit var messages: LinearLayout
    private lateinit var scroll: ScrollView
    private lateinit var input: EditText
    private lateinit var sendButton: Button
    private lateinit var voiceButton: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        preferences = getSharedPreferences("arth_settings", MODE_PRIVATE)
        buildScreen()
        addMessage(
            "Arth",
            "Hi! I can open apps, search the web, set alarms or timers, and prepare calls or WhatsApp messages for your review. Try “open YouTube” or tap the mic."
        )
    }

    private fun buildScreen() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(18), dp(20), dp(12))
            setBackgroundColor(0xFF171717.toInt())
        }
        val titleRow = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
        }
        val title = TextView(this).apply {
            text = "ARTH AI"
            textSize = 22f
            setTextColor(0xFFF4E7D1.toInt())
            typeface = android.graphics.Typeface.DEFAULT_BOLD
        }
        titleRow.addView(title, LinearLayout.LayoutParams(0, dp(48), 1f))
        titleRow.addView(button("Settings") { showSettings() })
        root.addView(titleRow)

        val subtitle = TextView(this).apply {
            text = "Your phone assistant · actions stay under your control"
            textSize = 13f
            setTextColor(0xFFB7B7B7.toInt())
            setPadding(0, 0, 0, dp(12))
        }
        root.addView(subtitle)

        scroll = ScrollView(this).apply {
            isFillViewport = true
        }
        messages = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(4), 0, dp(12))
        }
        scroll.addView(messages)
        root.addView(scroll, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
        ))

        val inputRow = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
        }
        input = EditText(this).apply {
            hint = "Ask Arth…"
            setHintTextColor(0xFF9B9B9B.toInt())
            setTextColor(0xFFFFFFFF.toInt())
            setBackgroundColor(0xFF292929.toInt())
            setPadding(dp(12), dp(8), dp(12), dp(8))
            singleLine = true
            imeOptions = EditorInfo.IME_ACTION_SEND
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_SEND) {
                    submitCommand()
                    true
                } else false
            }
        }
        inputRow.addView(input, LinearLayout.LayoutParams(0, dp(52), 1f))
        voiceButton = button("Mic") { startVoiceInput() }
        inputRow.addView(voiceButton)
        sendButton = button("Send") { submitCommand() }
        inputRow.addView(sendButton)
        root.addView(inputRow)
        setContentView(root)
    }

    private fun submitCommand() {
        val command = input.text.toString().trim()
        if (command.isEmpty()) return
        input.text.clear()
        (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager)
            .hideSoftInputFromWindow(input.windowToken, 0)
        addMessage("You", command)

        when (val result = agent.handle(this, command)) {
            is PhoneAgent.Result.Reply -> addMessage("Arth", result.text)
            is PhoneAgent.Result.Confirm -> confirmAction(result)
            null -> askClaude(command)
        }
    }

    private fun confirmAction(action: PhoneAgent.Result.Confirm) {
        AlertDialog.Builder(this)
            .setTitle(action.title)
            .setMessage(action.message)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Continue") { _, _ ->
                try {
                    startActivity(action.intent)
                    addMessage("Arth", "Done — please review the action in the app that opened.")
                } catch (_: ActivityNotFoundException) {
                    addMessage("Arth", "This phone doesn’t have an app that can handle that action.")
                }
            }
            .show()
    }

    private fun askClaude(prompt: String) {
        val apiKey = preferences.getString("anthropic_api_key", "").orEmpty()
        if (apiKey.isBlank()) {
            addMessage(
                "Arth",
                "I don’t know how to do that yet. Add a Claude API key in Settings for general questions. Phone commands like “open YouTube”, “set timer for 5 minutes”, “call +1…”, and “whatsapp +1… message” work without a key."
            )
            return
        }
        sendButton.isEnabled = false
        voiceButton.isEnabled = false
        addMessage("Arth", "Thinking…")
        worker.execute {
            try {
                val answer = claude.ask(apiKey, prompt)
                mainHandler.post {
                    replaceLastAssistantMessage(answer)
                    setBusy(false)
                }
            } catch (error: IOException) {
                mainHandler.post {
                    replaceLastAssistantMessage("I couldn’t reach Claude: ${error.message ?: "request failed"}")
                    setBusy(false)
                }
            }
        }
    }

    private fun startVoiceInput() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQUEST_AUDIO)
            return
        }
        launchSpeechRecognizer()
    }

    private fun launchSpeechRecognizer() {
        try {
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault())
                .putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak a command for Arth")
            startActivityForResult(intent, REQUEST_SPEECH)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "No speech recognition service is available.", Toast.LENGTH_LONG).show()
        }
    }

    @Deprecated("Speech recognition activity result API")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQUEST_SPEECH && resultCode == RESULT_OK) {
            val spoken = data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
            if (!spoken.isNullOrBlank()) input.setText(spoken)
        }
    }

    @Deprecated("Permission callback API")
    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQUEST_AUDIO) {
            if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
                launchSpeechRecognizer()
            } else {
                Toast.makeText(this, "Microphone permission is needed for voice input.", Toast.LENGTH_LONG).show()
            }
        }
    }

    private fun showSettings() {
        val keyInput = EditText(this).apply {
            hint = "Anthropic API key (optional)"
            inputType = android.text.InputType.TYPE_CLASS_TEXT or
                android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD
            setText(preferences.getString("anthropic_api_key", ""))
        }
        AlertDialog.Builder(this)
            .setTitle("Settings")
            .setMessage("The key is stored on this device and used only for Claude answers.")
            .setView(keyInput)
            .setNegativeButton("Cancel", null)
            .setNeutralButton("Remove key") { _, _ ->
                preferences.edit().remove("anthropic_api_key").apply()
                Toast.makeText(this, "API key removed.", Toast.LENGTH_SHORT).show()
            }
            .setPositiveButton("Save") { _, _ ->
                val key = keyInput.text.toString().trim()
                if (key.isEmpty()) {
                    preferences.edit().remove("anthropic_api_key").apply()
                    Toast.makeText(this, "API key removed.", Toast.LENGTH_SHORT).show()
                } else {
                    preferences.edit().putString("anthropic_api_key", key).apply()
                    Toast.makeText(this, "API key saved on this device.", Toast.LENGTH_SHORT).show()
                }
            }
            .show()
    }

    private fun addMessage(speaker: String, text: String) {
        val view = TextView(this).apply {
            this.text = "$speaker\n$text"
            textSize = 15f
            setTextColor(if (speaker == "You") 0xFFE5C48A.toInt() else 0xFFF1F1F1.toInt())
            setBackgroundColor(if (speaker == "You") 0xFF29251F.toInt() else 0xFF222222.toInt())
            setPadding(dp(14), dp(10), dp(14), dp(10))
        }
        messages.addView(view, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
            bottomMargin = dp(8)
        })
        scroll.post { scroll.fullScroll(View.FOCUS_DOWN) }
    }

    private fun replaceLastAssistantMessage(text: String) {
        val lastAssistant = (messages.childCount - 1 downTo 0)
            .map(messages::getChildAt)
            .firstOrNull { (it as? TextView)?.text?.startsWith("Arth\nThinking…") == true }
        if (lastAssistant is TextView) {
            lastAssistant.text = "Arth\n$text"
        } else {
            addMessage("Arth", text)
        }
        scroll.post { scroll.fullScroll(View.FOCUS_DOWN) }
    }

    private fun setBusy(busy: Boolean) {
        sendButton.isEnabled = !busy
        voiceButton.isEnabled = !busy
    }

    private fun button(label: String, action: () -> Unit): Button =
        Button(this).apply {
            text = label
            isAllCaps = false
            setOnClickListener { action() }
        }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    override fun onDestroy() {
        worker.shutdownNow()
        super.onDestroy()
    }

    companion object {
        private const val REQUEST_AUDIO = 10
        private const val REQUEST_SPEECH = 11
    }
}
