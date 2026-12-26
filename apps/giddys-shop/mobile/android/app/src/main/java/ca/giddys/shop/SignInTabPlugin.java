package ca.giddys.shop;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.browser.customtabs.CustomTabsIntent;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Set;

/**
 * Opens Google's (and Apple's) sign-in page in a browser tab instead of the app's web view.
 *
 * Google refuses to sign in inside an app's own web view ("disallowed_useragent"). When the Privy sign-in on the wallet page
 * sends the web view to one of these sign-in pages, Capacitor asks its plugins first (Bridge.launchIntent ->
 * shouldOverrideLoad); this one opens the page in a Custom Tab, where Google allows it. The way back is the App Link
 * https://shop.giddys.ca/app-signin (AndroidManifest.xml), which native/sign-in-return.js finishes.
 *
 * Every other address keeps Capacitor's own rule (the app's pages in the web view, other sites in the phone's browser).
 * Registered in MainActivity. Has no methods for the pages to call.
 */
@CapacitorPlugin(name = "SignInTab")
public class SignInTabPlugin extends Plugin {

    /** The sign-in pages Privy sends people to. Privy's own wallet frame (auth.privy.io) stays in the web view. */
    static final Set<String> SIGN_IN_HOSTS = Set.of("accounts.google.com", "appleid.apple.com");

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (url == null || !"https".equals(url.getScheme()) || !SIGN_IN_HOSTS.contains(url.getHost())) {
            return null; // not a sign-in page: Capacitor decides
        }
        try {
            new CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(getActivity(), url);
        } catch (ActivityNotFoundException noTabs) {
            // No browser with Custom Tabs: the phone's browser, which Google also allows
            try {
                getActivity().startActivity(new Intent(Intent.ACTION_VIEW, url));
            } catch (ActivityNotFoundException noBrowser) {
                // No browser at all: nothing can sign in with Google on this phone
            }
        }
        return true; // never load a sign-in page inside the web view
    }
}
