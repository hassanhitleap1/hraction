# بناء تطبيق iOS على GitHub Actions

هذا الإعداد يبني نسخة **iOS Simulator** بدون Mac محلي وبدون توقيع Apple. ملف البناء الناتج مخصص للمحاكي، ولا يمكن تثبيته مباشرةً على iPhone حقيقي أو إرساله إلى TestFlight. توزيع التطبيق على أجهزة iPhone يحتاج توقيعًا بحساب Apple Developer.

## إعداد GitHub

1. ارفع المشروع إلى GitHub. تأكد أن `ios/` وملف `package-lock.json` موجودان في المستودع. لا ترفع `.env` أو ملف `GoogleService-Info.plist`.
2. افتح **Settings → Secrets and variables → Actions → Variables** في مستودع GitHub، وأضف المتغير `HR_APP_URL` بعنوان موقع HR الكامل، مثل `https://hr.example.com`.
3. من تبويب **Secrets** أضف `GOOGLE_SERVICE_INFO_PLIST_BASE64`. أنشئ قيمته من ملف Firebase iOS الصحيح على جهازك:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("ios/App/App/GoogleService-Info.plist")) | Set-Clipboard
   ```

   الصق الناتج كقيمة للـ secret. لا تضع محتوى الملف في المستودع.

## تشغيل البناء

1. افتح المستودع في GitHub واختر **Actions**.
2. اختر **Build iOS simulator app** ثم **Run workflow**.
3. بعد اكتمال المهمة، افتح **Artifacts** ونزّل `HRAction-iOS-Simulator.zip`.

هذا الملف يعمل مع iOS Simulator على Mac. للحصول على ملف قابل للتثبيت على iPhone أو إرساله إلى TestFlight، يلزم إعداد workflow موقّع وربط Apple Developer وApp Store Connect.
