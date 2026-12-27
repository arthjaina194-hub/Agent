package com.arth.ai

import java.util.Locale

data class AgentModule(
    val name: String,
    val status: String,
    val details: String
)

object AgentCatalog {
    val modules = listOf(
        AgentModule("Voice Intelligence", "PARTIALLY WORKING", "The retained launcher can start speech recognition. Text-to-speech is not connected; no continuous wake listening."),
        AgentModule("Android Phone Automation", "PARTIALLY WORKING", "Legacy app, web, alarm, timer, dialer and WhatsApp handoffs; no lock-screen or app-protection bypass."),
        AgentModule("Camera & Photography", "NOT IMPLEMENTED", "Camera/gallery intents exist in the new core model but are not connected to the retained launcher."),
        AgentModule("Video Editing", "NOT IMPLEMENTED", "No video editing engine is connected."),
        AgentModule("Image Generation & Editing", "REQUIRES EXTERNAL API", "No image provider is configured."),
        AgentModule("Trading Intelligence", "NOT IMPLEMENTED", "The calculator and journal are available in Web/PWA only; no native trading screen or market feed."),
        AgentModule("Coding & Software Development", "REQUIRES EXTERNAL API", "Backend text answers only; no file-write or code-execution tools."),
        AgentModule("Excel, Data & Documents", "NOT IMPLEMENTED", "No spreadsheet or document generation integration."),
        AgentModule("Business Management", "NOT IMPLEMENTED", "No external business systems are connected."),
        AgentModule("Social Media", "PARTIALLY WORKING", "Can open apps or sites after review; no account automation."),
        AgentModule("Travel Planning", "REQUIRES EXTERNAL API", "Text planning only; no booking or live price integration."),
        AgentModule("Research & Web Search", "PARTIALLY WORKING", "Opens a confirmed browser search; no automatic scraping."),
        AgentModule("Education", "REQUIRES EXTERNAL API", "General text explanations through the configured backend."),
        AgentModule("File Management", "PLATFORM LIMITATION", "Uses Android file pickers only; cannot browse files without user selection."),
        AgentModule("Audio & Music", "PARTIALLY WORKING", "Device text-to-speech; no music library access."),
        AgentModule("Learning & Memory", "PARTIALLY WORKING", "Explicit local tasks, notes, chat history and export/delete controls."),
        AgentModule("Personal Assistant", "PARTIALLY WORKING", "Chat, tasks, notes, activity, supported intents and risk calculator."),
        AgentModule("Security & Permission", "PARTIALLY WORKING", "Sensitive actions are confirmed; Android permission review remains system-controlled.")
    )
}

sealed interface PhoneAction {
    data class OpenApp(val name: String) : PhoneAction
    data class Search(val query: String, val youtube: Boolean = false) : PhoneAction
    data class SetAlarm(val hour: Int, val minute: Int) : PhoneAction
    data class SetTimer(val seconds: Int) : PhoneAction
    data class Call(val number: String) : PhoneAction
    data class WhatsApp(val number: String, val message: String) : PhoneAction
    data object Camera : PhoneAction
    data object Gallery : PhoneAction
    data class AddTask(val text: String) : PhoneAction
    data class SaveNote(val text: String) : PhoneAction
}

data class AgentDecision(val reply: String, val action: PhoneAction? = null)

object ArthCommandRouter {
    fun route(command: String): AgentDecision? {
        val text = command.trim()
        val normalized = text.lowercase(Locale.ROOT).replace(Regex("\\s+"), " ")

        Regex("^(?:please\\s+)?(?:open|launch|start)\\s+(.+)$").find(normalized)
            ?.groupValues?.get(1)?.let { return AgentDecision("I’ll ask before opening $it.", PhoneAction.OpenApp(it)) }
        Regex("^(.+?)\\s+(?:खोलो|खोलिए)$").find(text)?.groupValues?.get(1)
            ?.let { return AgentDecision("मैं खोलने से पहले आपसे पुष्टि करूँगा।", PhoneAction.OpenApp(it)) }
        if (normalized in setOf("open camera", "launch camera", "camera kholo", "कैमरा खोलो")) {
            return AgentDecision("I’ll ask before opening the camera.", PhoneAction.Camera)
        }
        if (normalized in setOf("open gallery", "open photos", "gallery kholo", "गैलरी खोलो")) {
            return AgentDecision("I’ll ask before opening the photo picker.", PhoneAction.Gallery)
        }

        val youtube = Regex("^(?:search\\s+)?youtube\\s+(?:for|pe|par)\\s+(.+)$").find(normalized)
            ?.groupValues?.get(1)
        if (youtube != null) return AgentDecision("I’ll ask before opening YouTube search.", PhoneAction.Search(youtube, true))
        Regex("^(?:search(?:\\s+google)?\\s+for|look\\s+up|google\\s+par)\\s+(.+)$")
            .find(normalized)?.groupValues?.get(1)?.let {
                return AgentDecision("I’ll ask before opening a web search.", PhoneAction.Search(it))
            }

        Regex("^(?:set\\s+)?alarm(?:\\s+for)?\\s+(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?$")
            .find(normalized)?.let { match ->
                var hour = match.groupValues[1].toIntOrNull() ?: return@let
                val minute = match.groupValues[2].takeIf(String::isNotEmpty)?.toIntOrNull() ?: 0
                val meridiem = match.groupValues[3]
                if (minute !in 0..59) return@let
                if (meridiem.isNotEmpty()) {
                    if (hour !in 1..12) return@let
                    hour = when {
                        meridiem == "am" && hour == 12 -> 0
                        meridiem == "pm" && hour != 12 -> hour + 12
                        else -> hour
                    }
                } else if (hour !in 0..23) return@let
                return AgentDecision("I’ll open the clock to review this alarm.", PhoneAction.SetAlarm(hour, minute))
            }

        Regex("^(?:set\\s+)?timer(?:\\s+for)?\\s+(\\d+)\\s*(seconds?|minutes?|hours?|सेकंड|मिनट|घंटे)$")
            .find(normalized)?.let { match ->
                val amount = match.groupValues[1].toLongOrNull() ?: return@let
                val unit = match.groupValues[2]
                val multiplier = when {
                    unit.startsWith("hour") || unit == "घंटे" -> 3600L
                    unit.startsWith("minute") || unit == "मिनट" -> 60L
                    else -> 1L
                }
                val seconds = amount * multiplier
                if (seconds in 1..86_400) {
                    return AgentDecision("I’ll ask before opening the clock timer.", PhoneAction.SetTimer(seconds.toInt()))
                }
            }

        Regex("^(?:call|phone|कॉल करो|फोन करो)\\s+([+\\d][\\d\\s().-]{4,})$")
            .find(normalized)?.groupValues?.get(1)?.let { raw ->
                val number = raw.filter { it.isDigit() || it == '+' }
                if (number.count(Char::isDigit) >= 5) {
                    return AgentDecision("I’ll open the dialer; you review the number and place the call.", PhoneAction.Call(number))
                }
            }

        Regex("^(?:whatsapp|message\\s+on\\s+whatsapp|व्हाट्सएप)\\s+([+\\d][\\d\\s().-]{4,})\\s+(?:saying\\s+)?(.+)$")
            .find(text)?.let { match ->
                val number = match.groupValues[1].filter(Char::isDigit)
                val message = match.groupValues[2].trim()
                if (number.length >= 5 && message.isNotEmpty()) {
                    return AgentDecision(
                        "I’ll prepare the message. You’ll review it and tap Send yourself.",
                        PhoneAction.WhatsApp(number, message)
                    )
                }
            }

        Regex("^(?:add\\s+task|task|remind\\s+me\\s+to|याद दिलाओ|टास्क जोड़ो)\\s*:?\\s*(.+)$")
            .find(text)?.groupValues?.get(1)?.let {
                return AgentDecision("Task saved on this device. It is not an Android notification.", PhoneAction.AddTask(it.trim()))
            }
        Regex("^(?:note|save note|नोट|नोट लिखो)\\s*:?\\s*(.+)$")
            .find(text)?.groupValues?.get(1)?.let {
                return AgentDecision("Note saved locally on this device.", PhoneAction.SaveNote(it.trim()))
            }

        return null
    }
}
