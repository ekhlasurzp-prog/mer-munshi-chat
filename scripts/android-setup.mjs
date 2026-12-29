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
        <item name="android:windowBackground">@color/songjog_white</item>`)
}
fs.writeFileSync(stylesFile, styles)

// 3) The Songjog message tone
copy('sounds/message_tone.m4a', `${res}/raw/message_tone.m4a`)

// 4) Message notifications (Firebase)
if (fs.existsSync('google-services.json')) {
  copy('google-services.json', 'android/app/google-services.json')
  copy('public/icons/badge-96.png', `${res}/drawable-nodpi/ic_stat_songjog.png`)
  addMeta('com.google.firebase.messaging.default_notification_icon', 'android:resource="@drawable/ic_stat_songjog"')
  addMeta('com.google.firebase.messaging.default_notification_channel_id', 'android:value="messages_tone"')
} else if (fs.existsSync('node_modules/@capacitor/push-notifications')) {
  // Without this file the app would close by itself when it asks for notifications
  throw new Error('google-services.json is missing from the project root')
} else {
  console.log('Notifications are not set up yet (no google-services.json).')
}

// 5) The phone's Back button: go back inside the app instead of closing it
write('android/app/src/main/java/com/songjog/chat/MainActivity.java', String.raw`package com.songjog.chat;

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

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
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
