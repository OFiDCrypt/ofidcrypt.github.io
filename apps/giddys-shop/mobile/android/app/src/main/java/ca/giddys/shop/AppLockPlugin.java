package ca.giddys.shop;

import android.app.KeyguardManager;
import android.content.Context;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Fingerprint and face confirm (Madden, Jan 2, 2027: "Go with option 1", "Yes, build as 1.0.54").
 *
 * Shows the phone's own lock prompt: fingerprint or face where the phone has them, and the phone's PIN, pattern or password
 * always. The app never sees a fingerprint or a face; Android only answers "passed" or "not". Nothing is saved here, and
 * no key is tied to the fingerprints, so new fingerprints on the phone break nothing. The only library is Google's own
 * androidx.biometric (the one exception Madden allowed for this). Registered in MainActivity.
 *
 * Pages use it through native/app-lock.js (window.LiquidityAppLock), never directly, so it can be swapped or removed:
 *   Capacitor.Plugins.AppLock.status()               -> { available, biometric }
 *       available: the phone has a screen lock, so the prompt can show; biometric: a fingerprint or face is set up too
 *   Capacitor.Plugins.AppLock.verify({ title, subtitle }) -> { ok, reason? }   (ok false when cancelled or it can't show)
 *
 * WEAK | DEVICE_CREDENTIAL is the one pair Android takes on every version the app runs on (8 and up), and it counts most
 * face unlocks. This is a confirm step before a payment, not a key, so the stronger class isn't needed.
 */
@CapacitorPlugin(name = "AppLock")
public class AppLockPlugin extends Plugin {

    private static final int ALLOWED = BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    @PluginMethod
    public void status(PluginCall call) {
        Context ctx = getContext();
        BiometricManager bm = BiometricManager.from(ctx);
        KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
        boolean lock = km != null && km.isDeviceSecure();
        JSObject out = new JSObject();
        out.put("available", lock && bm.canAuthenticate(ALLOWED) == BiometricManager.BIOMETRIC_SUCCESS);
        out.put("biometric", bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) == BiometricManager.BIOMETRIC_SUCCESS);
        call.resolve(out);
    }

    @PluginMethod
    public void verify(PluginCall call) {
        if (!(getActivity() instanceof FragmentActivity)) { no(call, "no screen"); return; }
        FragmentActivity activity = (FragmentActivity) getActivity();
        String title = call.getString("title", "Confirm it's you");
        String subtitle = call.getString("subtitle", "");
        AtomicBoolean answered = new AtomicBoolean(false);   // Android can call back more than once; the page gets one answer
        activity.runOnUiThread(() -> {
            try {
                BiometricPrompt prompt = new BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        if (answered.compareAndSet(false, true)) {
                            JSObject out = new JSObject();
                            out.put("ok", true);
                            call.resolve(out);
                        }
                    }

                    @Override
                    public void onAuthenticationError(int code, CharSequence message) {
                        if (answered.compareAndSet(false, true)) no(call, String.valueOf(message));
                    }
                    // onAuthenticationFailed (a finger that didn't match) keeps the prompt open for another try: no answer yet
                });
                BiometricPrompt.PromptInfo.Builder info = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title)
                    .setAllowedAuthenticators(ALLOWED)
                    .setConfirmationRequired(false);
                if (!subtitle.isEmpty()) info.setSubtitle(subtitle);
                prompt.authenticate(info.build());
            } catch (RuntimeException cantShow) {
                if (answered.compareAndSet(false, true)) no(call, "can't show");
            }
        });
    }

    private static void no(PluginCall call, String reason) {
        JSObject out = new JSObject();
        out.put("ok", false);
        out.put("reason", reason);
        call.resolve(out);
    }
}
