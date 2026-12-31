package ca.giddys.blinko;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Dec 30 (family version, Google Play's Families policy): no Bluetooth plug-in. Card swaps nearby go by QR codes and the Wi-Fi link.
        // The CabinBle plug-in waits in ../../android-extras/CabinBlePlugin.java for a version that pairs through Companion Device Manager.
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
