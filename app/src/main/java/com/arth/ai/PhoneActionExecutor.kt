package com.arth.ai

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.AlarmClock
import android.provider.MediaStore
import java.util.Locale

internal object PhoneActionExecutor {
    fun execute(context: Context, action: PhoneAction): String {
        val intent = when (action) {
            is PhoneAction.OpenApp -> appIntent(context, action.name)
                ?: return "I could not find an installed app named “${action.name}”."
            is PhoneAction.Search -> {
                val base = if (action.youtube) "https://www.youtube.com/results?search_query="
                    else "https://www.google.com/search?q="
                Intent(Intent.ACTION_VIEW, Uri.parse(base + Uri.encode(action.query)))
            }
            is PhoneAction.SetAlarm -> Intent(AlarmClock.ACTION_SET_ALARM)
                .putExtra(AlarmClock.EXTRA_HOUR, action.hour)
                .putExtra(AlarmClock.EXTRA_MINUTES, action.minute)
                .putExtra(AlarmClock.EXTRA_SKIP_UI, false)
            is PhoneAction.SetTimer -> Intent(AlarmClock.ACTION_SET_TIMER)
                .putExtra(AlarmClock.EXTRA_LENGTH, action.seconds)
                .putExtra(AlarmClock.EXTRA_SKIP_UI, false)
            is PhoneAction.Call -> Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", action.number, null))
            is PhoneAction.WhatsApp -> Intent(
                Intent.ACTION_VIEW,
                Uri.parse("https://wa.me/${action.number}?text=${Uri.encode(action.message)}")
            )
            PhoneAction.Camera -> Intent(MediaStore.ACTION_IMAGE_CAPTURE)
            PhoneAction.Gallery -> Intent(Intent.ACTION_PICK).setType("image/*")
            is PhoneAction.AddTask, is PhoneAction.SaveNote ->
                return "This action is saved locally in ARTH AI."
        }
        return try {
            context.startActivity(intent)
            when (action) {
                is PhoneAction.Call -> "Dialer opened. Review the number and tap Call yourself."
                is PhoneAction.WhatsApp -> "Message prepared. Review the recipient and tap Send yourself."
                else -> "Opened the requested phone workflow. Review it in the app."
            }
        } catch (_: ActivityNotFoundException) {
            "This phone has no app that can handle that action."
        } catch (_: SecurityException) {
            "Android denied this action. Review the required permission in system settings."
        }
    }

    private fun appIntent(context: Context, name: String): Intent? {
        val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val activities = if (android.os.Build.VERSION.SDK_INT >= 33) {
            context.packageManager.queryIntentActivities(launcher, PackageManager.ResolveInfoFlags.of(0))
        } else {
            @Suppress("DEPRECATION")
            context.packageManager.queryIntentActivities(launcher, 0)
        }
        val target = name.lowercase(Locale.ROOT)
        val app = activities.firstOrNull {
            val label = it.loadLabel(context.packageManager).toString().lowercase(Locale.ROOT)
            label.contains(target) || (target == "gallery" && label.contains("photo"))
        } ?: return null
        return context.packageManager.getLaunchIntentForPackage(app.activityInfo.packageName)
    }
}
