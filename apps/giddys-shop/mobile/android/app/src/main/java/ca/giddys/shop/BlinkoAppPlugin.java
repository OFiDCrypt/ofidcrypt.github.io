package ca.giddys.shop;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens the Giddy's Blinko app (ca.giddys.blinko) when it is on this phone, for the shop's Play Blinko and Link Giddy's Blinko
 * (native/blinko-handoff.js; a tester, Dec 29: "wasn't it supposed to take me to the app?").
 *
 * Why the app needs this: the shop opens web links in a browser tab (@capacitor/browser), and a browser tab keeps
 * https://blinko.giddys.ca/ for itself, so the web game opened even with the Blinko app installed. Here the address goes to
 * the Blinko app by name (setPackage), so no other app can take it, and only blinko.giddys.ca addresses are sent. The Blinko app
 * reads the address's #signin= or #link= hand-off itself (its mobile/native/app-links.js).
 *
 * Android 11+ only lets an app see the packages it names: AndroidManifest.xml lists ca.giddys.blinko under <queries>.
 * Registered in MainActivity. Pages call:
 *   Capacitor.Plugins.BlinkoApp.isInstalled()  -> { installed }
 *   Capacitor.Plugins.BlinkoApp.open({ url })  -> { opened }   (rejects for any address that isn't https://blinko.giddys.ca/...)
 */
@CapacitorPlugin(name = "BlinkoApp")
public class BlinkoAppPlugin extends Plugin {

    static final String PACKAGE = "ca.giddys.blinko";
    static final String HOST = "blinko.giddys.ca";

    @PluginMethod
    public void isInstalled(PluginCall call) {
        JSObject out = new JSObject();
        out.put("installed", installed());
        call.resolve(out);
    }

    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url", "");
        Uri uri = Uri.parse(url == null ? "" : url);
        if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost())) {
            call.reject("only https://blinko.giddys.ca/ addresses");
            return;
        }
        if (!installed()) {
            call.reject("not installed");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
        intent.setPackage(PACKAGE);   // only the Blinko app, never a browser or another app that claims the address
        intent.addCategory(Intent.CATEGORY_BROWSABLE);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getActivity().startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException notThere) {
            call.reject("could not open the Blinko app");
            return;
        }
        JSObject out = new JSObject();
        out.put("opened", true);
        call.resolve(out);
    }

    private boolean installed() {
        try {
            getContext().getPackageManager().getPackageInfo(PACKAGE, 0);
            return true;
        } catch (PackageManager.NameNotFoundException none) {
            return false;
        }
    }
}
