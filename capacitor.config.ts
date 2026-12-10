/// <reference types="@capacitor-firebase/messaging" />
// Android / iOS app: opens the hosted HR site inside a native app. See docs/mobile.md.
import 'dotenv/config'
import { writeFileSync } from 'node:fs'
import type { CapacitorConfig } from '@capacitor/cli'

const url = process.env.HR_APP_URL?.trim().replace(/\/+$/, '')
if (!url || !/^https?:\/\/[^/]+$/.test(url)) {
  throw new Error('Set HR_APP_URL to the address of the HR site (for example https://hr.example.com) in .env — see docs/mobile.md')
}

// The offline page lives inside the app, so it needs to be told where to go back to
writeFileSync('mobile/www/server.js', `window.HR_APP_URL = ${JSON.stringify(url)}\n`)

const config: CapacitorConfig = {
  appId: 'com.actiongroup.hr', // permanent once the app is published
  appName: 'HR Action',
  webDir: 'mobile/www',
  // Lets the server and pages know they are inside the app (shared/business/native.ts)
  appendUserAgent: 'HRActionApp',
  server: {
    url,
    errorPath: 'offline.html',
    cleartext: url.startsWith('http://'), // local testing only
  },
  plugins: {
    FirebaseMessaging: {
      presentationOptions: ['alert', 'badge', 'sound'],
    },
    SystemBars: {
      initialViewportFitValueHint: 'cover',
    },
  },
  experimental: {
    ios: {
      spm: {
        // Avoids a Swift Package name collision with Firebase (see the plugin's README). Needed only where the
        // iOS app is built (macOS); Windows can't create the link without Developer Mode, so it is skipped there.
        packageOptions: { '@capacitor-firebase/messaging': { symlink: process.platform !== 'win32' } },
      },
    },
  },
}

export default config
