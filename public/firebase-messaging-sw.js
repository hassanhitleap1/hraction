// Shows push notifications in the browser while the site is closed or in the background.
// Registered by app/utils/webPush.ts, which passes the Firebase web config in the address (?apiKey=…&appId=…).
// Keep the version the same as the "firebase" package in package.json.
importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging-compat.js')

firebase.initializeApp(Object.fromEntries(new URL(self.location.href).searchParams))
// Messages carrying a "notification" are shown automatically; a click opens fcmOptions.link
firebase.messaging()
