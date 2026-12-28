import fs from 'node:fs'

const file = 'android/app/src/main/AndroidManifest.xml'
let x = fs.readFileSync(file, 'utf8')
const appId = process.env.ADMOB_APP_ID || 'ca-app-pub-3940256099942544~3347511713'
if (!x.includes('com.google.android.gms.ads.APPLICATION_ID')) {
  x = x.replace('</application>', `    <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${appId}"/>\n    </application>`)
}
for (const perm of ['android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS']) {
  if (!x.includes(perm)) x = x.replace('</manifest>', `    <uses-permission android:name="${perm}" />\n</manifest>`)
}
fs.writeFileSync(file, x)
console.log('Android manifest updated. AdMob app id:', appId)
