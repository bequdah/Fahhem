# SlideMate Reference Analysis

## معلومات الفحص

- المستودع: `https://github.com/bequdah/slidemate`
- النسخة المفحوصة: commit `e31cf5b955d9204a96cd4a524c914226eb202624`
- تمت مراجعة README وVISUAL_ARCHITECTURE وpackage.json وملفات `src` و`api` وFirebase وVercel.
- تم الفصل بين ما يصفه التوثيق وما ينفذه الكود فعلًا.
- لم يتم تشغيل الموقع المنشور أو ادعاء اختبار الموقع الحي.

## الخلاصة التنفيذية

SlideMate تطبيق React/Vite/TypeScript يستخدم Firebase للمصادقة وFirestore للتخزين، مع Vercel Serverless Functions للـ API. النواة الفعلية تشمل رفع PDF والصور، استخراج النص، شرح السلايد، توليد MCQs، محادثة سياقية، صوت، ألعاب انتظار، وذاكرة تخزين مؤقت عامة وخاصة.

أفضل ما نحتفظ به في Fahhem هو الفكرة وتجربة الدراسة الأساسية، خصوصًا ربط السلايد بالشرح، دعم الصور والـ OCR، الألعاب أثناء الانتظار، والتحقق من نتائج AI. أما المعمارية الحالية فمركزة أكثر من اللازم داخل ملفات كبيرة، وبعض integrations والـ cache والـ auth تحتاج إعادة تصميم.

## الجرد الفعلي للميزات

| الميزة | حالة الكود الفعلية | ملاحظات Fahhem |
|---|---|---|
| رفع PDF | موجود | `pdfjs-dist` يقرأ الصفحات ويرسم thumbnail لكل صفحة.
| رفع صورة | موجود | يدعم image input ويشغل OCR على الصورة.
| استخراج نص PDF | موجود | يستخدم PDF text extraction، وإذا كان أول سلايد قصيرًا يعتبر الملف scanned ويستخدم Tesseract.
| عرض السلايدات | موجود جزئيًا | يعرض thumbnails/cards، لكنه ليس viewer كاملًا مع zoom وتنقل مريح.
| اختيار سلايد للشرح | موجود | يفتح `ExplanationPane` للسلايد المحدد.
| شرح عربي أردني | موجود | prompts وpost-processing يفرضان أسلوبًا ولهجة وقواعد كلمات.
| شرح بصري | موجود جزئيًا | يوجد visual mode وvision model، لكن المسار يتغير حسب OCR وthumbnail.
| الرسومات والجداول والمعادلات | موجود جزئيًا | يوجد LaTeX وvision prompt، لكن الجودة تحتاج تقييمًا.
| MCQ | موجود | وضع exam يولد 1 إلى 8 أسئلة مع أربع خيارات والتحقق والإصلاح.
| تصحيح الاختبار | موجود جزئيًا | يعطي نتيجة السؤال وreasoning، لكن لا يوجد تدفق واضح لنتيجة نهائية شاملة.
| Chat سياقي | موجود | يرسل history وسياق السلايد والشرح السابق إلى `/api/chat`.
| Text-to-speech | موجود | توليد voice script ثم endpoint TTS غير رسمي.
| ألعاب الانتظار | موجود | خمسة مكونات ألعاب مستخدمة في الاختيار العشوائي.
| متابعة التقدم | غير موجودة بوضوح | لم يظهر mark as studied أو lecture progress محفوظ.
| Cache خاص | موجود | Firestore تحت `users/{uid}/analyses/{cacheKey}` مع TTL.
| Cache مشترك | موجود | Firestore collection باسم `global_analysis_cache`.
| Authentication | موجود | Firebase Auth وسياق tiers.
| Docker | غير موجود | لا يوجد Dockerfile أو docker-compose.
| CI/CD | غير موجود | لا يوجد `.github/workflows`.
| Tests | غير موجودة بوضوح | لا يوجد test script أو test directory ظاهر.
| API documentation | غير موجودة | لا يوجد Swagger/OpenAPI/Postman documentation.

## المعمارية الحالية

### Frontend

- React 19 مع TypeScript وVite.
- `App.tsx` يدير upload والـ slides والـ selected slide والـ modals.
- `ExplanationPane.tsx` يجمع explanation وquiz وvoice وchat وwaiting games في ملف كبير.
- Tailwind مع CSS مخصص وتصميم dark glassmorphism.
- `pdfjs-dist` للرسم والاستخراج.
- `tesseract.js` للـ OCR العربي والإنجليزي.
- `react-markdown` وKaTeX لعرض النص والمعادلات.

### Backend

- Vercel Functions داخل `api/`.
- `/api/analyze` للتحليل والـ cache والـ usage.
- `/api/chat` للمحادثة.
- `/api/generateVoice` لتوليد النص الصوتي.
- `/api/tts` لتحويل النص إلى audio.
- Firebase Admin للتحقق من Firebase ID token والوصول إلى Firestore.

### التخزين والمصادقة

- Firebase Auth في الواجهة.
- Firestore للمستخدمين والتحليلات والكاش.
- الكود الخلفي يستخدم UID في `users/{uid}`.
- قواعد Firestore الظاهرة تتحقق من البريد الإلكتروني في مسار `users/{userEmail}`، وهذا لا يطابق استخدام UID في الـ API ويحتاج مراجعة.

### النشر

- `vercel.json` يوجه `/api` إلى Serverless Functions ويدعم Vite SPA.
- `firebase.json` يحتوي Firebase Hosting وFirestore rules.
- README يذكر Cloudflare Pages، لكن لا يوجد CI/CD أو Docker يثبت مسار نشر موحد.

## تدفق التحليل الفعلي

1. المستخدم يرفع PDF أو صورة.
2. الواجهة تحول صفحات PDF إلى canvases وthumbnails وتستخرج النص native أو OCR.
3. عند اختيار Explain، يرسل رقم السلايد والنص وthumbnail وmode إلى `/api/analyze`.
4. الخادم يتحقق من Firebase token.
5. يحسب cache key من version ورقم السلايد والنص وthumbnail عند غياب النص وmode.
6. يبحث في private cache ثم global cache.
7. عند cache miss يستخدم Gemini، مع Tesseract أو vision حسب المسار.
8. يحاول parse JSON ويتحقق من schema.
9. في exam mode يصلح quiz JSON إذا كان correct answer غير صالح.
10. يصلح بعض أخطاء LaTeX والكلمات الأردنية.
11. يحفظ النتيجة في global وprivate cache ويرجعها للواجهة.

## أنماط مفيدة نعيد استخدامها مفاهيميًا

- إبقاء السلايد مرئيًا بجانب الشرح.
- فصل أوضاع الشرح عن وضع الاختبار.
- إرسال سياق السلايد الحالي للمحادثة بدل chatbot عام.
- schema validation قبل عرض نتيجة AI.
- fallback من native PDF text إلى OCR.
- التعامل مع الصور والرسومات كمدخلات حقيقية.
- تشغيل لعبة الانتظار منفصلًا عن طلب التحليل.
- cache identity مع prompt/cache version.
- retry محدود ورسائل خطأ واضحة.
- rendering للمعادلات وMarkdown.

## ما يجب تبسيطه أو إعادة بنائه

### إدارة الحالة والبيانات

`App.tsx` و`ExplanationPane.tsx` يحملان مسؤوليات كثيرة. في Fahhem نفصل document session وslide viewer وanalysis وchat وquiz وaudio إلى وحدات أصغر مع types مشتركة. نبتعد عن `analysis?: any` ونستخدم schemas واضحة وruntime validation.

### cache identity

الـ cache الحالي يعتمد على النص إذا وجد ويتجاهل الصورة. هذا يوحد الأجهزة، لكنه قد يعطي false match إذا كان نفس النص مع رسم مختلف. في Fahhem نستخدم hash لمحتوى الصفحة أو الملف، hash للنص عند توفره، نوع المصدر، mode، اللغة، وprompt version. نضيف أيضًا حماية من duplicate generation المتزامن قدر الإمكان.

### auth وFirestore rules

نوحد استخدام UID في كل المسارات والقواعد، ولا نستخدم البريد كـ document ID. نراجع أيضًا ما هو private وما هو مسموح مشاركته عبر global cache.

### AI providers

README وVISUAL_ARCHITECTURE والكود لا تستخدم دائمًا أسماء نماذج متطابقة. نختار provider وmodel بعد التحقق من التوفر، ونضعه في إعدادات server-side قابلة للتغيير.

### TTS

`/api/tts` يستخدم Google Translate TTS public/unofficial endpoint. لا نعيد استخدامه كما هو؛ نختار خدمة موثقة أو Web Speech API كـ fallback، ونوضح حدود جودة العربية الأردنية.

### tiers والإعلانات والدفع

Premium وAdSense وadmin ليست جوهر مشروع التخرج. نؤجلها أو نحذفها من MVP حتى لا تضيف تعقيدًا وبيانات حساسة.

## مشاكل ومخاطر يجب تجنبها

- الاعتماد على README بدل اختبار الكود الفعلي.
- أسماء models قديمة أو غير متطابقة.
- endpoint TTS غير موثق.
- CORS واسع باستخدام `*` مع credentials.
- عدم وجود validation واضح لحجم الملف ونوعه في الخادم.
- احتمال مشاركة محتوى خاص عبر global cache.
- عدم وجود locking أو idempotency يمنع duplicate AI calls.
- استخدام `any` وملفات ضخمة.
- إرسال الصور كـ base64 مما يرفع حجم الطلب والذاكرة.
- قواعد Firestore لا تطابق document IDs المستخدمة في API.
- admin email hard-coded.
- لا يوجد test suite أو build pipeline موثق.
- progress tracking غير مكتمل.
- استخدام `Math.random()` لمعرفات السلايدات ليس identity ثابتًا.

## مقارنة مع نطاق Fahhem

### نحتفظ به

- رفع PDF وصورة.
- استخراج native text وOCR.
- شرح السلايد المحدد.
- chat سياقي.
- quiz من محتوى السلايد.
- voice كميزة منفصلة.
- waiting-room games.
- shared explanation cache.

### نعيد تصميمه

- study page بدل قائمة cards طويلة فقط.
- viewer مع zoom وتنقل previous/next.
- cache service مستقل ومختبر.
- schemas وAPI contracts واضحة.
- progress tracking حقيقي.
- auth وقواعد تخزين موحدة.
- TTS موثق وقابل للاستبدال.
- backend modules أصغر.

### نؤجله أو نستبعده من MVP

- الاشتراكات والدفع.
- الإعلانات.
- admin dashboard.
- tiers المعقدة.
- مزج عدة providers قبل الحاجة.

## توصية تقنية أولية لـ Fahhem

نبدأ بتطبيق web واحد منظم، وليس microservices:

- React + Vite للواجهة.
- TypeScript بشكل بسيط مع types واضحة.
- Backend API داخل نفس المستودع باستخدام Node/TypeScript.
- PDF.js للعرض والاستخراج، وOCR فقط عند الحاجة.
- قاعدة بيانات واحدة مناسبة للـ auth والـ cache والتقدم بعد مقارنة Firebase وSupabase.
- AI provider واحد أساسي مع adapter يسمح بالتغيير.
- Dockerfile وGitHub Actions بعد جاهزية build الأساسي.

القرار النهائي يوثق في `docs/decisions.md` بعد مقارنة stack.

## أول milestone مقترح

بناء **Slide Reading MVP بدون AI**:

1. اختيار stack النهائي.
2. تشغيل الواجهة والـ API محليًا.
3. رفع PDF وصورة مع validation للحجم والنوع.
4. عرض الصفحة الحالية بحجم مريح.
5. التنقل previous/next.
6. استخراج النص أو إظهار حالة OCR المطلوبة.
7. إضافة اختبار لـ file validation وslide identity.
8. إضافة Dockerfile وGitHub Actions للـ build الأساسي.

بعد نجاح هذه المرحلة نضيف explanation service، لأن أساس قراءة السلايدات يجب أن يعمل قبل ربط الذكاء الاصطناعي.
