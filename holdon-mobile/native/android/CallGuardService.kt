package com.holdon.shield

import android.telecom.Call
import android.telecom.CallScreeningService

/** Active after the user selects HoldOn as the call screening app. Rejects calls from numbers on the blocklist. */
class CallGuardService : CallScreeningService() {
    override fun onScreenCall(details: Call.Details) {
        val digits = details.handle?.schemeSpecificPart.orEmpty().filter { it.isDigit() }
        val incoming = details.callDirection == Call.Details.DIRECTION_INCOMING
        Blocklist.load(this)
        val block = incoming && Blocklist.isNumberBlocked(digits, Prefs.of(this).getBoolean("blockWangiri", true))
        val r = CallResponse.Builder()
        if (block) {
            r.setDisallowCall(true).setRejectCall(true).setSkipNotification(false)
            Notif.post(this, digits.hashCode(), "HoldOn blocked a call", "A number on your blocklist or a known one-ring scam range tried to call.")
        }
        respondToCall(details, r.build())
    }
}
