import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },

  modules: ['nuxt-auth-utils', '@nuxtjs/i18n'],

  css: ['~/assets/css/main.css'],

  vite: {
    plugins: [tailwindcss()],
  },

  app: {
    head: {
      title: 'HR Action',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#0f172a' },
        { name: 'description', content: 'بوابة Action Group للموظفين لإدارة طلبات الإجازات والمغادرات والسلف والرواتب.' },
      ],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap',
        },
      ],
    },
  },

  i18n: {
    strategy: 'no_prefix',
    defaultLocale: 'ar',
    locales: [
      { code: 'ar', language: 'ar-JO', dir: 'rtl', name: 'العربية', file: 'ar.json' },
      { code: 'en', language: 'en-US', dir: 'ltr', name: 'English', file: 'en.json' },
    ],
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'hr_locale',
      redirectOn: 'root',
      fallbackLocale: 'ar',
    },
  },

  runtimeConfig: {
    openAiApiKey: process.env.OPENAI_API_KEY || '',
    openAiModel: 'gpt-4o-mini',
    openRouterApiKey: process.env.OPENROUTER_API_KEY || '',
    openRouterModel: 'openai/gpt-4o-mini',
    // Local Chatterbox TTS server (tts-server/server.py). Override with NUXT_LOCAL_TTS_URL.
    localTtsUrl: 'http://127.0.0.1:8020',
    // Folder where uploaded profile photos are stored (outside the build output)
    uploadDir: './uploads',
    session: {
      maxAge: 60 * 60 * 24 * 30, // 30 days
      // "Secure" cookies are dropped on plain http (other than localhost), which breaks logging in
      // from a phone at http://<PC IP>:3000 during development. Production (https) keeps them secure.
      cookie: { secure: process.env.NODE_ENV === 'production' },
    },
    public: {
      // Firebase web app (push notifications in browsers). Set with NUXT_PUBLIC_FIREBASE_API_KEY, …_APP_ID,
      // …_PROJECT_ID, …_MESSAGING_SENDER_ID and optionally …_VAPID_KEY. These are public, not secrets.
      firebase: {
        apiKey: '',
        appId: '',
        projectId: '',
        messagingSenderId: '',
        vapidKey: '',
      },
    },
  },
})
