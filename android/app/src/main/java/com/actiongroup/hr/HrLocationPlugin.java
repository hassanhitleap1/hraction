package com.actiongroup.hr;

import android.Manifest;
import android.content.Context;
import android.location.Location;
import android.location.LocationManager;
import android.os.Build;
import android.os.CancellationSignal;

import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.location.CurrentLocationRequest;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import com.google.android.gms.tasks.CancellationTokenSource;

/**
 * The phone's current location for check in / check out, and whether it comes from a
 * mock-location app (fake GPS). Used by app/utils/nativeLocation.ts.
 *
 * Errors (call.reject code): PERMISSION_DENIED, LOCATION_DISABLED, NO_LOCATION
 */
@CapacitorPlugin(
    name = "HrLocation",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION })
    }
)
public class HrLocationPlugin extends Plugin {

    private static final long TIMEOUT_MS = 20_000;

    @PluginMethod
    public void getCurrentPosition(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "onPermission");
            return;
        }
        fetch(call);
    }

    @PermissionCallback
    private void onPermission(PluginCall call) {
        // Precise location is needed: "approximate" alone is kilometres off
        if (getPermissionState("location") == PermissionState.GRANTED) fetch(call);
        else call.reject("Precise location permission denied", "PERMISSION_DENIED");
    }

    private void fetch(PluginCall call) {
        Context context = getContext();
        LocationManager manager = (LocationManager) context.getSystemService(Context.LOCATION_SERVICE);
        if (manager == null || !LocationManagerCompat.isLocationEnabled(manager)) {
            call.reject("Location is turned off", "LOCATION_DISABLED");
            return;
        }

        boolean hasPlayServices = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context) == ConnectionResult.SUCCESS;
        if (hasPlayServices) fetchFused(call);
        else fetchPlatform(call, manager);
    }

    /** Google Play services: fast and works indoors (GPS + Wi-Fi + cell). */
    @SuppressWarnings("MissingPermission")
    private void fetchFused(PluginCall call) {
        CurrentLocationRequest request = new CurrentLocationRequest.Builder()
            .setPriority(Priority.PRIORITY_HIGH_ACCURACY)
            .setMaxUpdateAgeMillis(0) // a fresh reading, not a cached one
            .setDurationMillis(TIMEOUT_MS)
            .build();
        LocationServices.getFusedLocationProviderClient(getContext())
            .getCurrentLocation(request, new CancellationTokenSource().getToken())
            .addOnSuccessListener(location -> resolve(call, location))
            .addOnFailureListener(e -> call.reject("Could not get the location", "NO_LOCATION", e));
    }

    /** Phones without Google Play services (e.g. Huawei): ask Android directly. */
    @SuppressWarnings("MissingPermission")
    private void fetchPlatform(PluginCall call, LocationManager manager) {
        String provider;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && manager.isProviderEnabled(LocationManager.FUSED_PROVIDER)) {
            provider = LocationManager.FUSED_PROVIDER;
        } else if (manager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
            provider = LocationManager.GPS_PROVIDER;
        } else {
            provider = LocationManager.NETWORK_PROVIDER;
        }
        LocationManagerCompat.getCurrentLocation(
            manager,
            provider,
            new CancellationSignal(),
            ContextCompat.getMainExecutor(getContext()),
            location -> resolve(call, location)
        );
    }

    private void resolve(PluginCall call, Location location) {
        if (location == null) {
            call.reject("Could not get the location", "NO_LOCATION");
            return;
        }
        JSObject result = new JSObject();
        result.put("latitude", location.getLatitude());
        result.put("longitude", location.getLongitude());
        result.put("accuracy", location.hasAccuracy() ? (double) location.getAccuracy() : null);
        result.put("isMock", isMock(location));
        call.resolve(result);
    }

    @SuppressWarnings("deprecation")
    private static boolean isMock(Location location) {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? location.isMock() : location.isFromMockProvider();
    }
}
