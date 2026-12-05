# Implementation Plan

## المرحلة 1 — التخطيط والتجهيز

- [x] تحليل SlideMate.
- [x] توثيق المتطلبات الأولية.
- [x] اقتراح stack مبسط.
- [ ] تأكيد المتطلبات الرسمية مع المشرف.
- [ ] إنشاء GitHub Projects وmilestones.

## المرحلة 2 — أساس التطبيق

- [ ] إنشاء client React/Vite.
- [ ] إنشاء server Express.
- [ ] إضافة صفحة Fahhem الأولى.
- [ ] إضافة health check للـ API.
- [ ] تشغيل build محلي.
- [ ] إضافة Dockerfile وGitHub Actions للـ build.

## المرحلة 3 — قارئ السلايدات

- [ ] رفع PDF والصور.
- [ ] التحقق من النوع والحجم.
- [ ] عرض الصفحة الحالية.
- [ ] Previous/Next وzoom.
- [ ] استخراج النص وOCR fallback.

## المرحلة 4 — الشرح

- [ ] ربط AI provider متعدد الوسائط.
- [ ] إرسال نص وصورة السلايد.
- [ ] عرض شرح عربي أردني.
- [ ] loading وretry وerror states.
- [ ] التحقق من JSON.

## المرحلة 5 — الكاش

- [ ] تصميم slide identity.
- [ ] حفظ واسترجاع الشرح.
- [ ] اختبار same-user وcross-user reuse.
- [ ] إضافة prompt version وTTL.

## المرحلة 6 — أدوات الدراسة

- [ ] Chat سياقي.
- [ ] MCQ وتصحيح الإجابات.
- [ ] Progress tracking.
- [ ] Text-to-speech.

## المرحلة 7 — الألعاب

- [ ] إضافة خمس ألعاب خفيفة.
- [ ] تشغيلها أثناء انتظار الطلب.
- [ ] إشعار عند جاهزية الشرح.

## المرحلة 8 — الاختبار والتسليم

- [ ] Unit/integration tests.
- [ ] Swagger/OpenAPI.
- [ ] Docker image.
- [ ] GitHub Actions كامل.
- [ ] فصل development وproduction.
- [ ] README وUser Guide وDeployment Guide.
- [ ] تجهيز العرض والتسجيل إن كان مطلوبًا.
