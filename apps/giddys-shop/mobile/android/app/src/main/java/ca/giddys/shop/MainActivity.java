package ca.giddys.shop;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // The app's own plugin: Google and Apple sign-in pages open in a browser tab (SignInTabPlugin.java)
        registerPlugin(SignInTabPlugin.class);
        // The wallet Send drawer's Paste button: the web view can't read the clipboard, the app can (AppClipboardPlugin.java)
        registerPlugin(AppClipboardPlugin.class);
        // Play Blinko and Link Giddy's Blinko open the Blinko app when it is on the phone (BlinkoAppPlugin.java)
        registerPlugin(BlinkoAppPlugin.class);
        // Fingerprint and face confirm before a send, a swap, a payment or the wallet, when Settings turns it on (AppLockPlugin.java)
        registerPlugin(AppLockPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
