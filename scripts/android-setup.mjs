import fs from 'node:fs'

const file = 'android/app/src/main/AndroidManifest.xml'
const res = 'android/app/src/main/res'
let x = fs.readFileSync(file, 'utf8')
const appId = process.env.ADMOB_APP_ID || 'ca-app-pub-3940256099942544~3347511713'

const addMeta = (name, attr) => {
  if (!x.includes(name)) x = x.replace('</application>', `    <meta-data android:name="${name}" ${attr}/>\n    </application>`)
}
const write = (path, text) => {
  fs.mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true })
  fs.writeFileSync(path, text)
}
const copy = (from, to) => {
  fs.mkdirSync(to.slice(0, to.lastIndexOf('/')), { recursive: true })
  fs.copyFileSync(from, to)
}

addMeta('com.google.android.gms.ads.APPLICATION_ID', `android:value="${appId}"`)
for (const perm of ['android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS', 'android.permission.POST_NOTIFICATIONS']) {
  if (!x.includes(perm)) x = x.replace('</manifest>', `    <uses-permission android:name="${perm}" />\n</manifest>`)
}

// 1) The Songjog logo as the app icon
for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
  for (const n of ['ic_launcher.png', 'ic_launcher_round.png']) copy('public/icons/icon-192.png', `${res}/mipmap-${d}/${n}`)
}
copy('public/icons/icon-512.png', `${res}/drawable-nodpi/songjog_logo.png`)
write(`${res}/drawable/songjog_foreground.xml`, `<?xml version="1.0" encoding="utf-8"?>
<inset xmlns:android="http://schemas.android.com/apk/res/android" android:drawable="@drawable/songjog_logo" android:inset="11%" />
`)
write(`${res}/values/songjog_colors.xml`, `<?xml version="1.0" encoding="utf-8"?>
<resources><color name="songjog_white">#FDFDFD</color></resources>
`)
for (const n of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
  write(`${res}/mipmap-anydpi-v26/${n}`, `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/songjog_white" />
    <foreground android:drawable="@drawable/songjog_foreground" />
</adaptive-icon>
`)
}

// 2) A plain white opening screen (same white as the intro video), without the Capacitor picture
for (const d of fs.readdirSync(res)) {
  if (d.startsWith('drawable') && fs.existsSync(`${res}/${d}/splash.png`)) fs.rmSync(`${res}/${d}/splash.png`)
}
write(`${res}/drawable/splash.xml`, `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"><solid android:color="#FDFDFD" /></shape>
`)
const stylesFile = `${res}/values/styles.xml`
let styles = fs.readFileSync(stylesFile, 'utf8')
if (!styles.includes('windowSplashScreenBackground')) {
  styles = styles.replace(/(<style name="AppTheme\.NoActionBarLaunch"[^>]*>)/, `$1
        <item name="windowSplashScreenBackground">@color/songjog_white</item>
        <item name="windowSplashScreenAnimatedIcon">@android:color/transparent</item>`)
}
// The screen shown while the app loads: white, also when the phone is in dark mode
if (!styles.includes('android:windowBackground')) {
  styles = styles.replace(/(<style name="AppTheme\.NoActionBar"[^>]*>)/, `$1
        <item name="android:windowBackground">@color/songjog_white</item>
        <item name="android:statusBarColor">@color/songjog_white</item>
        <item name="android:navigationBarColor">@color/songjog_white</item>
        <item name="android:windowLightStatusBar">true</item>
        <item name="android:windowLightNavigationBar">true</item>`)
}
fs.writeFileSync(stylesFile, styles)

// 3) The Songjog message tone
copy('sounds/message_tone.m4a', `${res}/raw/message_tone.m4a`)

// Message notifications: the text, the Songjog leaves (moving in from both sides),
// and one notification for each person
function messageNotifications() {
  const LEFT = 'M97,392C95,388 95,350 97,240C104,168 158,114 224,114C292,114 345,170 345,238C345,322 238,388 97,392Z'
  const RIGHT = 'M437,400C322,398 217,346 215,270C213,218 262,177 324,178C386,180 434,236 437,300Z'
  // one picture of the leaves, each pushed "gap" away from its own side
  const leaves = (gap, left, right, size) => `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${size}dp" android:height="${size}dp" android:viewportWidth="360" android:viewportHeight="360">
    <group android:translateX="${-86 - gap}" android:translateY="-77">
        <path android:fillColor="${left}" android:pathData="${LEFT}" />
    </group>
    <group android:translateX="${-86 + gap}" android:translateY="-77">
        <path android:fillColor="${right}" android:pathData="${RIGHT}" />
    </group>
</vector>
`
  const gaps = [200, 145, 98, 60, 30, 10, 0]
  // The phone's top bar uses only white; the panel picture uses the logo colours
  gaps.forEach((g, i) => {
    write(`${res}/drawable/songjog_stat_${i}.xml`, leaves(g, '#99FFFFFF', '#FFFFFFFF', 24))
    write(`${res}/drawable/songjog_leaf_${i}.xml`, leaves(g, '#FFA9C3F7', '#D94A82DE', 40))
  })
  write(`${res}/drawable/songjog_stat.xml`, leaves(0, '#99FFFFFF', '#FFFFFFFF', 24))
  // The joined logo comes first: a phone that does not animate shows this first picture
  const order = [6, 6, 6, 6, 6, 6, 6, 6, 6, 6, ...gaps.keys()]
  write(`${res}/drawable/songjog_stat_anim.xml`, `<?xml version="1.0" encoding="utf-8"?>
<animation-list xmlns:android="http://schemas.android.com/apk/res/android" android:oneshot="false">
${order.map((i) => `    <item android:drawable="@drawable/songjog_stat_${i}" android:duration="110" />`).join('\n')}
</animation-list>
`)

  const layout = (lines) => `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent" android:layout_height="wrap_content"
    android:orientation="horizontal" android:gravity="center_vertical">
    <ViewFlipper android:layout_width="40dp" android:layout_height="40dp" android:layout_marginEnd="12dp"
        android:autoStart="true" android:flipInterval="110">
${order.map((i) => `        <ImageView android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/songjog_leaf_${i}" />`).join('\n')}
    </ViewFlipper>
    <LinearLayout android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:orientation="vertical">
        <TextView android:id="@+id/note_title" android:layout_width="match_parent" android:layout_height="wrap_content"
            android:maxLines="1" android:ellipsize="end" android:textAppearance="@style/TextAppearance.Compat.Notification.Title" />
        <TextView android:id="@+id/note_text" android:layout_width="match_parent" android:layout_height="wrap_content"
            android:maxLines="${lines}" android:ellipsize="end" android:textAppearance="@style/TextAppearance.Compat.Notification" />
    </LinearLayout>
</LinearLayout>
`
  write(`${res}/layout/songjog_note.xml`, layout(1))
  write(`${res}/layout/songjog_note_big.xml`, layout(8))

  const java = 'android/app/src/main/java/com/songjog/chat'
  write(`${java}/SongjogMessagingService.java`, String.raw`package com.songjog.chat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.widget.RemoteViews;
import androidx.core.app.NotificationCompat;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;
import org.json.JSONArray;

public class SongjogMessagingService extends MessagingService {
    static final String STORE = "songjog_notes";
    private static final String CHANNEL = "messages_tone";
    private static final int KEEP = 6;

    @Override
    public void onMessageReceived(RemoteMessage message) {
        super.onMessageReceived(message);
        Map<String, String> data = message.getData();
        String sender = data.get("sender");
        String body = data.get("body");
        if (sender == null || body == null || MainActivity.visible) return;
        show(sender, data.get("title"), body);
    }

    private void show(String sender, String title, String body) {
        if (title == null) title = "Songjog";
        SharedPreferences store = getSharedPreferences(STORE, Context.MODE_PRIVATE);
        JSONArray lines;
        try {
            lines = new JSONArray(store.getString(sender, "[]"));
        } catch (Exception e) {
            lines = new JSONArray();
        }
        lines.put(body);
        int count = store.getInt("n:" + sender, 0) + 1;
        while (lines.length() > KEEP) lines.remove(0);
        store.edit().putString(sender, lines.toString()).putInt("n:" + sender, count).apply();

        StringBuilder all = new StringBuilder();
        for (int i = 0; i < lines.length(); i++) {
            if (i > 0) all.append('\n');
            all.append(lines.optString(i));
        }
        String heading = count > 1 ? title + "  (" + count + ")" : title;

        RemoteViews small = new RemoteViews(getPackageName(), R.layout.songjog_note);
        small.setTextViewText(R.id.note_title, heading);
        small.setTextViewText(R.id.note_text, body);
        RemoteViews big = new RemoteViews(getPackageName(), R.layout.songjog_note_big);
        big.setTextViewText(R.id.note_title, heading);
        big.setTextViewText(R.id.note_text, all.toString());

        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        Uri tone = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.message_tone);
        if (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Messages", NotificationManager.IMPORTANCE_HIGH);
            channel.setSound(tone, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
            channel.enableVibration(true);
            manager.createNotificationChannel(channel);
        }

        int id = sender.hashCode();
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra("songjog_open", true);
        PendingIntent tap = PendingIntent.getActivity(this, id, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent gone = new Intent(this, SongjogDismiss.class);
        gone.putExtra("sender", sender);
        PendingIntent swipe = PendingIntent.getBroadcast(this, id, gone,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        // Shown on a locked phone that is set to hide private text
        Notification hidden = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.songjog_stat)
                .setContentTitle(title)
                .setContentText("New message")
                .build();

        Notification note = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.songjog_stat_anim)
                .setColor(0xFF4A82DE)
                .setContentTitle(heading)
                .setContentText(body)
                .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
                .setCustomContentView(small)
                .setCustomBigContentView(big)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setSound(tone)
                .setGroup("songjog:" + sender)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setPublicVersion(hidden)
                .setContentIntent(tap)
                .setDeleteIntent(swipe)
                .setAutoCancel(true)
                .build();
        manager.notify(id, note);
    }
}
`)
  // Swiping a notification away starts that person's list again
  write(`${java}/SongjogDismiss.java`, String.raw`package com.songjog.chat;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class SongjogDismiss extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String sender = intent.getStringExtra("sender");
        if (sender == null) return;
        context.getSharedPreferences(SongjogMessagingService.STORE, Context.MODE_PRIVATE)
                .edit().remove(sender).remove("n:" + sender).apply();
    }
}
`)

  // Lets the browser return to the app after Google sign-in
  if (!x.includes('android:scheme="com.songjog.chat"')) {
    x = x.replace('</activity>', `    <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="com.songjog.chat" android:host="auth" />
            </intent-filter>
        </activity>`)
    if (!x.includes('android:scheme="com.songjog.chat"')) throw new Error('Could not add the sign-in link to AndroidManifest.xml')
  }

  // Our service takes the place of the plugin's one
  if (!x.includes('SongjogMessagingService')) {
    if (!x.includes('xmlns:tools')) x = x.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ')
    x = x.replace('</application>', `    <service android:name="com.capacitorjs.plugins.pushnotifications.MessagingService" tools:node="remove" />
        <service android:name=".SongjogMessagingService" android:exported="false">
            <intent-filter><action android:name="com.google.firebase.MESSAGING_EVENT" /></intent-filter>
        </service>
        <receiver android:name=".SongjogDismiss" android:exported="false" />
    </application>`)
  }
  const gradleFile = 'android/app/build.gradle'
  let gradle = fs.readFileSync(gradleFile, 'utf8')
  if (!gradle.includes('firebase-messaging')) {
    gradle = gradle.replace(/^dependencies \{/m, `dependencies {
    implementation "com.google.firebase:firebase-messaging:\${rootProject.ext.has('firebaseMessagingVersion') ? rootProject.ext.firebaseMessagingVersion : '24.1.0'}"`)
    if (!gradle.includes('firebase-messaging')) throw new Error('Could not add Firebase to app/build.gradle')
    fs.writeFileSync(gradleFile, gradle)
  }
}

// 4) Message notifications (Firebase)
if (fs.existsSync('google-services.json')) {
  copy('google-services.json', 'android/app/google-services.json')
  messageNotifications()
  addMeta('com.google.firebase.messaging.default_notification_icon', 'android:resource="@drawable/songjog_stat"')
  addMeta('com.google.firebase.messaging.default_notification_channel_id', 'android:value="messages_tone"')
} else if (fs.existsSync('node_modules/@capacitor/push-notifications')) {
  // Without this file the app would close by itself when it asks for notifications
  throw new Error('google-services.json is missing from the project root')
} else {
  console.log('Notifications are not set up yet (no google-services.json).')
}

// 5) The phone's Back button: go back inside the app instead of closing it
write('android/app/src/main/java/com/songjog/chat/MainActivity.java', String.raw`package com.songjog.chat;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    // Answers true when the app itself could go back one step
    private static final String STEP_BACK =
        "(function(){"
        + "var v=document.querySelector('[class*=bg-black] > button[aria-label=Close]');"
        + "if(v){v.click();return true}"
        + "if(history.state&&history.state.mmc){history.back();return true}"
        + "if(['','#/','#/chat','#/login','#/onboarding'].indexOf(location.hash)<0){history.back();return true}"
        + "return false})()";

    private long lastBack = 0;
    static volatile boolean visible = false;

    @Override
    public void onResume() {
        super.onResume();
        visible = true;
        // The person is reading now: remove the message notifications
        ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).cancelAll();
        getSharedPreferences("songjog_notes", Context.MODE_PRIVATE).edit().clear().apply();
    }

    @Override
    public void onPause() {
        visible = false;
        super.onPause();
    }

    private void finishSignIn(Intent intent, long delay) {
        if (intent == null || intent.getData() == null) return;
        if (!"com.songjog.chat".equals(intent.getData().getScheme())) return;
        String code = intent.getData().getQueryParameter("code");
        // Only plain characters may go into the page
        final String safe = code != null && code.matches("[A-Za-z0-9._-]{1,200}") ? code : null;
        final String target = safe != null ? "/auth?code=" + safe : "/login";
        getBridge().getWebView().postDelayed(() ->
                getBridge().getWebView().evaluateJavascript("location.hash='" + target + "'", null), delay);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        finishSignIn(intent, 0);
        if (intent.getBooleanExtra("songjog_open", false)) {
            getBridge().getWebView().evaluateJavascript("location.hash='/chat'", null);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // The app was closed while the person was in the browser: wait for the page, then finish
        if (savedInstanceState == null) finishSignIn(getIntent(), 2500);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = getBridge().getWebView();
                web.evaluateJavascript(STEP_BACK, done -> {
                    if ("true".equals(done)) return;
                    // Already on the first screen: a second press within 2 seconds leaves
                    long now = System.currentTimeMillis();
                    if (now - lastBack < 2000) {
                        moveTaskToBack(true); // the app stays running, so it opens again at once
                    } else {
                        lastBack = now;
                        Toast.makeText(MainActivity.this, "Press back again to exit", Toast.LENGTH_SHORT).show();
                    }
                });
            }
        });
    }
}
`)

fs.writeFileSync(file, x)
console.log('Android project updated. AdMob app id:', appId)
