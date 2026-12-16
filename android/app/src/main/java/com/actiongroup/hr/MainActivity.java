package com.actiongroup.hr;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    // Must match server/utils/push.ts and AndroidManifest.xml. Android never changes the sound of an existing
    // channel: to use a new sound, give the channel a new id in all three places.
    private static final String PUSH_CHANNEL_ID = "hr_notify";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own plugins (must be registered before the bridge starts)
        registerPlugin(HrLocationPlugin.class);
        registerPlugin(HrSpeechPlugin.class);
        super.onCreate(savedInstanceState);
        createPushChannel();
    }

    /** The notification channel with the soft tone (res/raw/notification.wav), made here so it exists from the first launch. */
    private void createPushChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;
        manager.deleteNotificationChannel("hr_alerts"); // old channels
        manager.deleteNotificationChannel("hr_alarm");

        NotificationChannel channel = new NotificationChannel(PUSH_CHANNEL_ID, "HR notifications", NotificationManager.IMPORTANCE_HIGH);
        Uri sound = Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + getPackageName() + "/" + R.raw.notification);
        AudioAttributes attributes = new AudioAttributes.Builder()
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .build();
        channel.setSound(sound, attributes);
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] { 0, 250, 120, 250 });
        channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }
}
