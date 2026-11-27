package com.sathvik.timely

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // Must happen before super.onCreate() so Capacitor sees the plugin.
        registerPlugin(UsagePlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
