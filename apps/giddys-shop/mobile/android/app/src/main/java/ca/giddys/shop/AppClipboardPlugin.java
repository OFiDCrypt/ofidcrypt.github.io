package ca.giddys.shop;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Reads the phone's clipboard as text, for the wallet Send drawer's Paste button (liquidity/wallet/send-sheet.js).
 *
 * The app's web view can't read the clipboard (navigator.clipboard.readText is refused there, with no prompt), so Paste
 * only ever said "Press and hold in the box". Android lets the app itself read it while it is on screen. Reads only when
 * the page asks, never in the background, and keeps nothing. No library: Android's own ClipboardManager.
 * Registered in MainActivity. Pages call Capacitor.Plugins.AppClipboard.readText() -> { value }.
 */
@CapacitorPlugin(name = "AppClipboard")
public class AppClipboardPlugin extends Plugin {

    @PluginMethod
    public void readText(PluginCall call) {
        String text = "";
        try {
            ClipboardManager cm = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
            ClipData clip = cm == null ? null : cm.getPrimaryClip();
            if (clip != null && clip.getItemCount() > 0) {
                CharSequence t = clip.getItemAt(0).coerceToText(getContext());
                if (t != null) text = t.toString();
            }
        } catch (SecurityException notAllowed) {
            call.reject("clipboard not allowed");
            return;
        }
        JSObject out = new JSObject();
        out.put("value", text);
        call.resolve(out);
    }
}
