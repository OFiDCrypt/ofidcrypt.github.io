package ca.giddys.blinko;

/*
 * CabinBle: Bluetooth Low Energy for the shared cabin-link code (cabin-link shared/link.js, window.CabinLink.ble), so two phones running
 * Blinko find each other and pass card swap codes with no signal, no hotspot and no Wi-Fi (Madden, Dec 30: "1 with wifi fall back and
 * consider the iPhone build as that will come next"). The iPhone app gets a plug-in with the same name, calls and events.
 *
 * Every phone is both:
 *   - a PERIPHERAL: it advertises the Cabin Link service and runs a small GATT server with two characteristics,
 *       RX (the other phone writes here) and TX (this phone notifies here);
 *   - a CENTRAL: it scans for that service and, when the player picks a phone, connects, subscribes to its TX and writes to its RX.
 * The scan response carries 8 token characters and up to 12 characters of the player's name (manufacturer data 0xFFFF, the id for tests
 * and unregistered use), so the list can name the phone before anyone connects.
 *
 * Calls (JS):  isAvailable() · start({ service, token, name }) · stop() · connect({ id }) · disconnect({ id }) · send({ id, data })
 * Events (JS): found { id, token, name, rssi } · connected { id, role } · data { id, data } · disconnected { id }
 * data is base64; writes are queued per phone and sent one at a time (Android allows one GATT operation in flight per connection).
 *
 * Nothing here reads or keeps anything but the messages the game sends; nothing is saved. Permissions: BLUETOOTH_SCAN (never for
 * location), BLUETOOTH_ADVERTISE and BLUETOOTH_CONNECT on Android 12+, the older Bluetooth and location ones on Android 8 to 11
 * (AndroidManifest.xml). They are asked for the first time a player taps FIND NEARBY.
 */

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattServer;
import android.bluetooth.BluetoothGattServerCallback;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.le.AdvertiseCallback;
import android.bluetooth.le.AdvertiseData;
import android.bluetooth.le.AdvertiseSettings;
import android.bluetooth.le.BluetoothLeAdvertiser;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanRecord;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.os.Build;
import android.os.ParcelUuid;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@CapacitorPlugin(
    name = "CabinBle",
    permissions = {
        @Permission(alias = "ble12", strings = { Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT }),
        @Permission(alias = "bleOld", strings = { Manifest.permission.ACCESS_FINE_LOCATION })
    }
)
public class CabinBlePlugin extends Plugin {

    // The two characteristics inside the Cabin Link service (the service id comes from link.js through start()).
    private static final UUID RX = UUID.fromString("6a1f0c9e-2b7d-4c3a-9e51-0c1d5ab1e7a1");   // other phone writes here
    private static final UUID TX = UUID.fromString("6a1f0c9e-2b7d-4c3a-9e51-0c1d5ab1e7a2");   // this phone notifies here
    private static final UUID CCC = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");   // the standard "notifications on" descriptor
    private static final int MAKER = 0xFFFF;                                                    // manufacturer id in the scan response
    private static final int MTU = 247;

    private BluetoothManager manager;
    private BluetoothAdapter adapter;
    private BluetoothGattServer server;
    private BluetoothGattCharacteristic txChar;
    private BluetoothLeAdvertiser advertiser;
    private BluetoothLeScanner scanner;
    private UUID service;
    private boolean running = false;

    private final Map<String, BluetoothGatt> centrals = Collections.synchronizedMap(new HashMap<>());     // phones this one connected to
    private final Map<String, BluetoothDevice> subscribers = Collections.synchronizedMap(new HashMap<>()); // phones connected to this one
    private final Map<String, ArrayDeque<byte[]>> queues = Collections.synchronizedMap(new HashMap<>());
    private final Map<String, Boolean> busy = Collections.synchronizedMap(new HashMap<>());
    private final Map<String, PluginCall> connecting = Collections.synchronizedMap(new HashMap<>());

    @Override
    public void load() {
        manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        adapter = manager != null ? manager.getAdapter() : null;
    }

    // ---------------- permissions ----------------

    private String alias() { return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? "ble12" : "bleOld"; }
    private boolean allowed() { return getPermissionState(alias()) == PermissionState.GRANTED; }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        if (adapter == null) { answer(call, false, "no_bluetooth"); return; }
        if (!allowed()) { requestPermissionForAlias(alias(), call, "afterPermission"); return; }
        answer(call, adapter.isEnabled(), adapter.isEnabled() ? null : "off");
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (!allowed()) { answer(call, false, "not_allowed"); return; }
        answer(call, adapter != null && adapter.isEnabled(), adapter != null && adapter.isEnabled() ? null : "off");
    }

    private void answer(PluginCall call, boolean ok, String reason) {
        JSObject r = new JSObject();
        r.put("available", ok);
        if (reason != null) r.put("reason", reason);
        call.resolve(r);
    }

    // ---------------- start / stop: advertise, serve and scan ----------------

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void start(PluginCall call) {
        if (adapter == null || !adapter.isEnabled() || !allowed()) { call.reject("Bluetooth is off or not allowed", "unavailable"); return; }
        stopAll();
        try { service = UUID.fromString(call.getString("service", "")); } catch (IllegalArgumentException e) { call.reject("bad service id"); return; }
        String token = call.getString("token", "");
        String name = call.getString("name", "");

        // The GATT server: RX takes writes, TX sends notifications once the other phone turns them on.
        server = manager.openGattServer(getContext(), serverCallback);
        if (server == null) { call.reject("could not start Bluetooth", "unavailable"); return; }
        BluetoothGattService svc = new BluetoothGattService(service, BluetoothGattService.SERVICE_TYPE_PRIMARY);
        BluetoothGattCharacteristic rx = new BluetoothGattCharacteristic(RX,
            BluetoothGattCharacteristic.PROPERTY_WRITE | BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE, BluetoothGattCharacteristic.PERMISSION_WRITE);
        txChar = new BluetoothGattCharacteristic(TX, BluetoothGattCharacteristic.PROPERTY_NOTIFY, BluetoothGattCharacteristic.PERMISSION_READ);
        txChar.addDescriptor(new BluetoothGattDescriptor(CCC, BluetoothGattDescriptor.PERMISSION_READ | BluetoothGattDescriptor.PERMISSION_WRITE));
        svc.addCharacteristic(rx);
        svc.addCharacteristic(txChar);
        server.addService(svc);

        // Advertise the service; the scan response carries the token and the name (8 + up to 12 bytes).
        advertiser = adapter.getBluetoothLeAdvertiser();
        if (advertiser != null) {
            byte[] t = pad(token, 8), n = name.getBytes(StandardCharsets.UTF_8);
            byte[] who = Arrays.copyOf(t, 8 + Math.min(12, n.length));
            System.arraycopy(n, 0, who, 8, Math.min(12, n.length));
            AdvertiseSettings settings = new AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
                .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM).setConnectable(true).build();
            AdvertiseData data = new AdvertiseData.Builder().addServiceUuid(new ParcelUuid(service)).setIncludeDeviceName(false).build();
            AdvertiseData scanResponse = new AdvertiseData.Builder().addManufacturerData(MAKER, who).setIncludeDeviceName(false).build();
            advertiser.startAdvertising(settings, data, scanResponse, advertiseCallback);
        }

        // Scan for other phones with the same service.
        scanner = adapter.getBluetoothLeScanner();
        if (scanner != null) {
            ScanFilter filter = new ScanFilter.Builder().setServiceUuid(new ParcelUuid(service)).build();
            ScanSettings ss = new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build();
            scanner.startScan(Collections.singletonList(filter), ss, scanCallback);
        }
        running = true;
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) { stopAll(); call.resolve(); }

    @SuppressLint("MissingPermission")
    private void stopAll() {
        try { if (advertiser != null) advertiser.stopAdvertising(advertiseCallback); } catch (Exception e) { /* already off */ }
        try { if (scanner != null) scanner.stopScan(scanCallback); } catch (Exception e) { /* already off */ }
        synchronized (centrals) { for (BluetoothGatt g : centrals.values()) { try { g.disconnect(); g.close(); } catch (Exception e) { /* gone */ } } centrals.clear(); }
        try { if (server != null) server.close(); } catch (Exception e) { /* gone */ }
        server = null; subscribers.clear(); queues.clear(); busy.clear();
        running = false;
    }

    @Override
    protected void handleOnDestroy() { stopAll(); }

    private final AdvertiseCallback advertiseCallback = new AdvertiseCallback() {};

    private final ScanCallback scanCallback = new ScanCallback() {
        @Override
        public void onScanResult(int type, ScanResult result) {
            ScanRecord rec = result.getScanRecord();
            byte[] who = rec != null ? rec.getManufacturerSpecificData(MAKER) : null;
            if (who == null || who.length < 8) return;   // the scan response hasn't come yet: the next result has it
            JSObject e = new JSObject();
            e.put("id", result.getDevice().getAddress());
            e.put("token", new String(who, 0, 8, StandardCharsets.UTF_8).trim());
            e.put("name", new String(who, 8, who.length - 8, StandardCharsets.UTF_8));
            e.put("rssi", result.getRssi());
            notifyListeners("found", e);
        }
    };

    // ---------------- this phone as the central ----------------

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void connect(PluginCall call) {
        String id = call.getString("id", "");
        if (!running || adapter == null || !BluetoothAdapter.checkBluetoothAddress(id)) { call.reject("not started or bad id"); return; }
        call.setKeepAlive(true);
        connecting.put(id, call);
        BluetoothDevice d = adapter.getRemoteDevice(id);
        BluetoothGatt g = d.connectGatt(getContext(), false, centralCallback, BluetoothDevice.TRANSPORT_LE);
        centrals.put(id, g);
    }

    private final BluetoothGattCallback centralCallback = new BluetoothGattCallback() {
        @SuppressLint("MissingPermission")
        @Override
        public void onConnectionStateChange(BluetoothGatt g, int status, int state) {
            String id = g.getDevice().getAddress();
            if (state == BluetoothProfile.STATE_CONNECTED) g.requestMtu(MTU);
            else if (state == BluetoothProfile.STATE_DISCONNECTED) { centrals.remove(id); g.close(); fail(id, "disconnected"); gone(id); }
        }
        @SuppressLint("MissingPermission")
        @Override
        public void onMtuChanged(BluetoothGatt g, int mtu, int status) { g.discoverServices(); }
        @SuppressLint("MissingPermission")
        @Override
        public void onServicesDiscovered(BluetoothGatt g, int status) {
            BluetoothGattService s = g.getService(service);
            BluetoothGattCharacteristic tx = s != null ? s.getCharacteristic(TX) : null;
            if (tx == null) { fail(g.getDevice().getAddress(), "not a Cabin Link phone"); g.disconnect(); return; }
            g.setCharacteristicNotification(tx, true);
            BluetoothGattDescriptor ccc = tx.getDescriptor(CCC);
            if (Build.VERSION.SDK_INT >= 33) g.writeDescriptor(ccc, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
            else { ccc.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE); g.writeDescriptor(ccc); }
        }
        @Override
        public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor d, int status) {
            String id = g.getDevice().getAddress();
            PluginCall c = connecting.remove(id);
            if (status != BluetoothGatt.GATT_SUCCESS) { if (c != null) { c.reject("could not link"); c.release(getBridge()); } return; }
            connected(id, "central");
            if (c != null) { c.resolve(); c.release(getBridge()); }
        }
        @Override
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic ch, byte[] value) { data(g.getDevice().getAddress(), value); }
        @SuppressWarnings("deprecation")
        @Override
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic ch) { if (Build.VERSION.SDK_INT < 33) data(g.getDevice().getAddress(), ch.getValue()); }
        @Override
        public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic ch, int status) { next(g.getDevice().getAddress()); }
    };

    private void fail(String id, String why) { PluginCall c = connecting.remove(id); if (c != null) { c.reject(why); c.release(getBridge()); } }

    // ---------------- this phone as the peripheral ----------------

    private final BluetoothGattServerCallback serverCallback = new BluetoothGattServerCallback() {
        @Override
        public void onConnectionStateChange(BluetoothDevice d, int status, int state) {
            if (state == BluetoothProfile.STATE_DISCONNECTED && subscribers.remove(d.getAddress()) != null) gone(d.getAddress());
        }
        @SuppressLint("MissingPermission")
        @Override
        public void onDescriptorWriteRequest(BluetoothDevice d, int reqId, BluetoothGattDescriptor desc, boolean prepared, boolean needsAnswer, int offset, byte[] value) {
            if (needsAnswer && server != null) server.sendResponse(d, reqId, BluetoothGatt.GATT_SUCCESS, 0, null);
            if (CCC.equals(desc.getUuid()) && Arrays.equals(value, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)) {
                subscribers.put(d.getAddress(), d);
                connected(d.getAddress(), "peripheral");   // the other phone is listening: the link is open
            }
        }
        @SuppressLint("MissingPermission")
        @Override
        public void onCharacteristicWriteRequest(BluetoothDevice d, int reqId, BluetoothGattCharacteristic ch, boolean prepared, boolean needsAnswer, int offset, byte[] value) {
            if (needsAnswer && server != null) server.sendResponse(d, reqId, BluetoothGatt.GATT_SUCCESS, 0, null);
            if (RX.equals(ch.getUuid())) data(d.getAddress(), value);
        }
        @Override
        public void onNotificationSent(BluetoothDevice d, int status) { next(d.getAddress()); }
    };

    // ---------------- sending, one write at a time per phone ----------------

    @PluginMethod
    public void send(PluginCall call) {
        String id = call.getString("id", "");
        byte[] bytes;
        try { bytes = Base64.decode(call.getString("data", ""), Base64.DEFAULT); } catch (IllegalArgumentException e) { call.reject("bad data"); return; }
        if (!centrals.containsKey(id) && !subscribers.containsKey(id)) { call.reject("not linked", "not_linked"); return; }
        ArrayDeque<byte[]> q;
        synchronized (queues) { q = queues.get(id); if (q == null) { q = new ArrayDeque<>(); queues.put(id, q); } q.add(bytes); }
        if (!Boolean.TRUE.equals(busy.get(id))) next(id);
        call.resolve();
    }

    @SuppressLint("MissingPermission")
    @SuppressWarnings("deprecation")
    private void next(String id) {
        byte[] bytes;
        synchronized (queues) { ArrayDeque<byte[]> q = queues.get(id); bytes = q != null ? q.poll() : null; }
        if (bytes == null) { busy.put(id, false); return; }
        busy.put(id, true);
        BluetoothGatt g = centrals.get(id);
        if (g != null) {
            BluetoothGattService s = g.getService(service);
            BluetoothGattCharacteristic rx = s != null ? s.getCharacteristic(RX) : null;
            if (rx == null) { busy.put(id, false); return; }
            if (Build.VERSION.SDK_INT >= 33) g.writeCharacteristic(rx, bytes, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT);
            else { rx.setWriteType(BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT); rx.setValue(bytes); g.writeCharacteristic(rx); }
            return;
        }
        BluetoothDevice d = subscribers.get(id);
        if (d != null && server != null && txChar != null) {
            if (Build.VERSION.SDK_INT >= 33) server.notifyCharacteristicChanged(d, txChar, false, bytes);
            else { txChar.setValue(bytes); server.notifyCharacteristicChanged(d, txChar, false); }
            return;
        }
        busy.put(id, false);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void disconnect(PluginCall call) {
        String id = call.getString("id", "");
        BluetoothGatt g = centrals.remove(id);
        if (g != null) { try { g.disconnect(); g.close(); } catch (Exception e) { /* gone */ } }
        BluetoothDevice d = subscribers.remove(id);
        if (d != null && server != null) { try { server.cancelConnection(d); } catch (Exception e) { /* gone */ } }
        if (g != null || d != null) gone(id);
        call.resolve();
    }

    // ---------------- events ----------------

    private void connected(String id, String role) { JSObject e = new JSObject(); e.put("id", id); e.put("role", role); notifyListeners("connected", e); }
    private void data(String id, byte[] value) { JSObject e = new JSObject(); e.put("id", id); e.put("data", Base64.encodeToString(value, Base64.NO_WRAP)); notifyListeners("data", e); }
    private void gone(String id) { queues.remove(id); busy.remove(id); JSObject e = new JSObject(); e.put("id", id); notifyListeners("disconnected", e); }

    private static byte[] pad(String s, int n) { byte[] b = Arrays.copyOf(s.getBytes(StandardCharsets.UTF_8), n); for (int i = 0; i < n; i++) if (b[i] == 0) b[i] = ' '; return b; }
}
