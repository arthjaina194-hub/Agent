package com.arth.ai

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.AlarmClock
import java.util.Locale

internal class PhoneAgent {
    sealed interface Result {
        data class Reply(val text: String) : Result
        data class Confirm(val title: String, val message: String, val intent: Intent) : Result
    }

    fun handle(context: Context, command: String): Result? {
        val text = command.trim()
        val normalized = text.lowercase(Locale.ROOT)

        appToOpen(normalized)?.let { requestedApp ->
            return openApp(context, requestedApp)
        }

        searchQuery(normalized)?.let { query ->
            val intent = Intent(
                Intent.ACTION_VIEW,
                Uri.parse("https://www.google.com/search?q=${Uri.encode(query)}")
            )
            return Result.Confirm("Search the web", "Open a web search for “$query”?", intent)
        }

        setAlarm(normalized)?.let { (hour, minute) ->
            val intent = Intent(AlarmClock.ACTION_SET_ALARM)
                .putExtra(AlarmClock.EXTRA_HOUR, hour)
                .putExtra(AlarmClock.EXTRA_MINUTES, minute)
                .putExtra(AlarmClock.EXTRA_SKIP_UI, false)
            return Result.Confirm("Set an alarm", "Open the clock app to set the requested alarm?", intent)
        }

        setTimer(normalized)?.let { seconds ->
            val intent = Intent(AlarmClock.ACTION_SET_TIMER)
                .putExtra(AlarmClock.EXTRA_LENGTH, seconds)
                .putExtra(AlarmClock.EXTRA_SKIP_UI, false)
            return Result.Confirm("Set a timer", "Open the clock app to set the requested timer?", intent)
        }

        callNumber(normalized)?.let { number ->
            val intent = Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", number, null))
            return Result.Confirm("Open the dialer", "Review the number and place the call yourself.", intent)
        }

        whatsappMessage(normalized)?.let { (number, message) ->
            val uri = Uri.parse("https://wa.me/$number?text=${Uri.encode(message)}")
            val intent = Intent(Intent.ACTION_VIEW, uri)
            return Result.Confirm(
                "Prepare a WhatsApp message",
                "Open WhatsApp with this message ready. You will review and send it yourself.",
                intent
            )
        }

        return null
    }

    private fun openApp(context: Context, requestedApp: String): Result {
        val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val matches = if (android.os.Build.VERSION.SDK_INT >= 33) {
            context.packageManager.queryIntentActivities(
                launcher,
                PackageManager.ResolveInfoFlags.of(0)
            )
        } else {
            @Suppress("DEPRECATION")
            context.packageManager.queryIntentActivities(launcher, 0)
        }
        val match = matches.firstOrNull {
            it.loadLabel(context.packageManager).toString().lowercase(Locale.ROOT)
                .contains(requestedApp)
        } ?: return Result.Reply("I couldn’t find an installed app named “$requestedApp”.")
        val launchIntent = context.packageManager.getLaunchIntentForPackage(match.activityInfo.packageName)
        return if (launchIntent != null) {
            Result.Confirm("Open ${match.loadLabel(context.packageManager)}", "Open this app?", launchIntent)
        } else {
            Result.Reply("I couldn’t find an installed app named “$requestedApp”.")
        }
    }

    private fun appToOpen(text: String): String? =
        Regex("^(?:please\\s+)?(?:open|launch|start)\\s+(.+)$")
            .find(text)?.groupValues?.get(1)?.trim()?.takeIf(String::isNotEmpty)

    private fun searchQuery(text: String): String? =
        Regex("^(?:search(?:\\s+google)?\\s+for|look\\s+up)\\s+(.+)$")
            .find(text)?.groupValues?.get(1)?.trim()?.takeIf(String::isNotEmpty)

    private fun setAlarm(text: String): Pair<Int, Int>? {
        val match = Regex(
            "^(?:set\\s+)?alarm(?:\\s+for)?\\s+(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?$"
        ).find(text) ?: return null
        var hour = match.groupValues[1].toIntOrNull() ?: return null
        val minute = match.groupValues[2].takeIf(String::isNotEmpty)?.toIntOrNull() ?: 0
        val meridiem = match.groupValues[3]
        if (minute !in 0..59) return null
        if (meridiem.isNotEmpty()) {
            if (hour !in 1..12) return null
            hour = when {
                meridiem == "am" && hour == 12 -> 0
                meridiem == "pm" && hour != 12 -> hour + 12
                else -> hour
            }
        } else if (hour !in 0..23) {
            return null
        }
        return hour to minute
    }

    private fun setTimer(text: String): Int? {
        val match = Regex(
            "^(?:set\\s+)?timer(?:\\s+for)?\\s+(\\d+)\\s*(seconds?|minutes?|hours?)$"
        ).find(text) ?: return null
        val amount = match.groupValues[1].toLongOrNull() ?: return null
        val unit = match.groupValues[2]
        val multiplier = when {
            unit.startsWith("hour") -> 3600L
            unit.startsWith("minute") -> 60L
            else -> 1L
        }
        val seconds = amount * multiplier
        return seconds.takeIf { it in 1..Int.MAX_VALUE }?.toInt()
    }

    private fun callNumber(text: String): String? {
        val candidate = Regex("^call\\s+([+\\d][\\d\\s().-]{4,})$").find(text)
            ?.groupValues?.get(1) ?: return null
        return candidate.filter { it.isDigit() || it == '+' }
            .takeIf { it.count(Char::isDigit) >= 5 }
    }

    private fun whatsappMessage(text: String): Pair<String, String>? {
        val match = Regex(
            "^(?:whatsapp|message\\s+on\\s+whatsapp)\\s+([+\\d][\\d\\s().-]{4,})\\s+(?:saying\\s+)?(.+)$"
        ).find(text) ?: return null
        val number = match.groupValues[1].filter(Char::isDigit)
        val message = match.groupValues[2].trim()
        if (number.length < 5 || message.isEmpty()) return null
        return number to message
    }
}
