package com.sathvik.timely

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.Process
import android.provider.Settings
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * The entire native surface of Timely.
 *
 * Android's official usage API only exposes raw events, a few days at a time.
 * All interpretation (sessions, gaps, summaries) happens in TypeScript, so this
 * plugin deliberately does no thinking: it returns events and app metadata.
 */
@CapacitorPlugin(name = "Usage")
class UsagePlugin : Plugin() {

    // Numeric UsageEvents.Event constants, used instead of the named constants
    // so the module compiles against old minSdk levels without API guards.
    private companion object {
        const val EVENT_ACTIVITY_RESUMED = 1
        const val EVENT_ACTIVITY_PAUSED = 2
        const val EVENT_SCREEN_INTERACTIVE = 15
        const val EVENT_SCREEN_NON_INTERACTIVE = 16
        const val EVENT_KEYGUARD_SHOWN = 17
        const val EVENT_KEYGUARD_HIDDEN = 18
        const val EVENT_ACTIVITY_STOPPED = 23
        const val EVENT_DEVICE_SHUTDOWN = 26
        const val EVENT_DEVICE_STARTUP = 27
        const val EVENT_CONFIGURATION_CHANGE = 5
    }

    private fun hasUsageAccess(): Boolean {
        return try {
            val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            val mode: Int = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                )
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                )
            }
            mode == AppOpsManager.MODE_ALLOWED
        } catch (e: Exception) {
            false
        }
    }

    @PluginMethod
    fun hasPermission(call: PluginCall) {
        val ret = JSObject()
        ret.put("granted", hasUsageAccess())
        call.resolve(ret)
    }

    @PluginMethod
    fun openPermissionSettings(call: PluginCall) {
        try {
            val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            call.resolve()
        } catch (e: Exception) {
            call.reject("Could not open usage access settings", e)
        }
    }

    @PluginMethod
    fun getEvents(call: PluginCall) {
        val since = call.getLong("since") ?: 0L
        val until = call.getLong("until") ?: System.currentTimeMillis()

        try {
            val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
            val events = usm.queryEvents(since, until)
            val out = JSArray()
            val event = UsageEvents.Event()
            var firstAvailable: Long? = null
            var count = 0

            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                val type = event.eventType
                if (type == UsageEvents.Event.NONE) continue

                val obj = JSObject()
                obj.put("packageName", event.packageName ?: "")
                obj.put("eventType", eventTypeName(type))
                obj.put("timestamp", event.timeStamp)
                obj.put("className", event.className ?: "")
                out.put(obj)

                if (firstAvailable == null || event.timeStamp < firstAvailable) {
                    firstAvailable = event.timeStamp
                }
                count++
                if (count >= 100_000) break // defensive cap
            }

            val ret = JSObject()
            ret.put("events", out)
            ret.put("firstAvailable", firstAvailable ?: 0L)
            call.resolve(ret)
        } catch (e: Exception) {
            call.reject("Could not read usage events: ${e.message}", e)
        }
    }

    @PluginMethod
    fun getAppInfo(call: PluginCall) {
        val packages = call.getArray("packages") ?: JSArray()
        val pm = context.packageManager
        val out = JSArray()

        for (i in 0 until packages.length()) {
            val pkg = packages.getString(i) ?: continue
            val obj = JSObject()
            obj.put("packageName", pkg)
            try {
                @Suppress("DEPRECATION")
                val info = pm.getApplicationInfo(pkg, 0)
                obj.put("label", pm.getApplicationLabel(info).toString())
                val system = (info.flags and (
                    ApplicationInfo.FLAG_SYSTEM or ApplicationInfo.FLAG_UPDATED_SYSTEM_APP
                )) != 0
                obj.put("isSystem", system)
            } catch (e: PackageManager.NameNotFoundException) {
                obj.put("label", pkg)
                obj.put("isSystem", false)
            }
            out.put(obj)
        }

        val ret = JSObject()
        ret.put("apps", out)
        call.resolve(ret)
    }

    private fun eventTypeName(type: Int): String = when (type) {
        EVENT_ACTIVITY_RESUMED -> "ACTIVITY_RESUMED"
        EVENT_ACTIVITY_PAUSED -> "ACTIVITY_PAUSED"
        EVENT_ACTIVITY_STOPPED -> "ACTIVITY_STOPPED"
        EVENT_SCREEN_INTERACTIVE -> "SCREEN_INTERACTIVE"
        EVENT_SCREEN_NON_INTERACTIVE -> "SCREEN_NON_INTERACTIVE"
        EVENT_KEYGUARD_SHOWN -> "KEYGUARD_SHOWN"
        EVENT_KEYGUARD_HIDDEN -> "KEYGUARD_HIDDEN"
        EVENT_DEVICE_SHUTDOWN -> "DEVICE_SHUTDOWN"
        EVENT_DEVICE_STARTUP -> "DEVICE_STARTUP"
        EVENT_CONFIGURATION_CHANGE -> "CONFIGURATION_CHANGE"
        else -> "UNKNOWN_$type"
    }
}
