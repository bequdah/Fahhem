# Fahhem

منصة دراسة جامعية تساعد الطالب على فهم سلايدات المحاضرات باللغة العربية الأردنية مع الحفاظ على المصطلحات الإنجليزية.

## الحالة الحالية

تتضمن المنصة قارئ PDF والصور، وشرح السلايدات وأسئلة المراجعة، والمساعد Faheem، والاختبارات، والشرح الصوتي، وحسابات Supabase ومكتبة المحاضرات وMistake Bank والكاش المحلي أو السحابي. النشر الحالي يستخدم Vercel للواجهة وRender للـ API. للتطوير المحلي، راجع إعدادات الحسابات والكاش في ملفات .env.example ودليل التشغيل؛ لا ترفع المفاتيح السرية إلى Git.

## التشغيل محليًا

استخدم Node.js 22.13+ (ويفضّل Node.js 24 LTS) وnpm، وافتح نافذتي PowerShell من مجلد المشروع.

### Backend

```powershell
cd server
npm ci
# فقط إذا لم يكن الملف موجودًا مسبقًا:
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

ضع مفتاح Gemini الخاص بك في ملف `server/.env` وحدد النموذج المتاح لحسابك باستخدام `GEMINI_MODEL`. لا ترفع هذا الملف إلى GitHub. لا تستبدل إعداداتك الموجودة إذا كان الاتصال يعمل.

يمكن تخصيص نموذج لكل وظيفة دون تغيير المفتاح أو الكود، بإضافة الإعدادات الاختيارية التالية إلى ملفك المحلي:

```dotenv
GEMINI_EXPLAIN_MODEL=gemini-3.5-flash
GEMINI_QUESTIONS_MODEL=gemini-3.1-flash-lite
GEMINI_ASK_MODEL=gemini-3.5-flash-lite
```

هذه أمثلة من النماذج المتاحة سابقًا بحساب صاحب المشروع؛ اختبرها فعليًا قبل الاستخدام. عند غياب إعداد معين أو تركه فارغًا يُستخدم `GEMINI_MODEL` السابق، وليس نموذجًا بديلًا تلقائيًا عند حدوث خطأ. النموذج المختار يظهر في سجل السيرفر. لا تتغير هوية كاش الشرح والأسئلة لمجرد تغيير النموذج.

```powershell
npm start
```

### Frontend

من مجلد المشروع في النافذة الثانية:

```powershell
cd client
npm ci
npm run dev
```

- Website: http://localhost:5173
- API health: http://localhost:3000/api/health

## اختبارات

- داخل `server`: `npm test` (اختبارات آلية بدون API key أو اتصال بـ Gemini).
- داخل `client`: `npm test` لاختبارات الواجهة و`npm run build` لبناء نسخة الإنتاج.
- داخل `server`: `node test-gemini.js` لاختبار النموذج المشترك، أو `node test-gemini.js explain` / `node test-gemini.js questions` / `node test-gemini.js ask` لاختبار النموذج المحدد لكل وظيفة باستخدام إعداداتك المحلية.
- ارفع PDF أو PNG/JPG؛ افتح فهمني، جرّب الشرح والأسئلة، أغلق النافذة أثناء التحميل، ثم افتح سلايدًا آخر.

## API

- GET /api/health
- POST /api/explain → `{ explanation }`
- POST /api/questions → `{ questions }`
- POST /api/ask → `{ answer, contextOffsets }`

طلبات الدراسة تستقبل `{ image, text }`؛ الصورة إلزامية بصيغة base64 data URL (JPEG أو PNG أو WebP)، والنص اختياري. وضع الشرح يقبل أيضًا `context: [{ offset, image, text }]` (حتى أربع صفحات من المحاضرة الحالية، بإزاحات -2، -1، +1، +2). السيرفر يتحقق من شكل JSON قبل إرساله للواجهة. نقاط الشرح السياقي قد تتضمن `contextOffsets` للإشارة إلى السلايدات التي ساعدت في شرحها.

ملاحظة: استخراج نص PDF محلي، وOCR قد يحتاج اتصالًا لتحميل ملفات اللغة والمحرك. عند فشله يستمر التحليل اعتمادًا على الصورة. يتم إرسال صورة السلايد المحدد والنص المساعد إلى Gemini عند طلب الأسئلة. عند طلب الشرح، يُستخدم السياق التدريجي الموضح أدناه، وليس المحاضرة كاملة.

## Ask Faheem — فهيم

بعد نجاح الشرح، يظهر حقل سؤال متابعة ثابت أسفل النافذة. يرسل سؤال الطالب (حتى 1000 حرف) مع صورة الهدف والسياق المرشح والشرح السابق وآخر ستة أزواج سؤال/إجابة. الصور هي المصدر الوحيد للمعلومات؛ الشرح والمحادثة مجرد سياق حواري غير موثوق. يبدأ Gemini بالسياق المباشر والجيران الذين استُخدموا سابقًا، ويتوسع مرة واحدة فقط إذا احتاج لأدلة إضافية. يعرض الإجابة باللهجة الأردنية والرموز الرياضية ومراجع السلايدات، ولا يجيب عن موضوع خارج المادة. عند إغلاق الشرح يُلغى الطلب الحالي وتُمسح المحادثة المؤقتة؛ الأسئلة الشخصية وإجابات المتابعة لا تحفظ في كاش السيرفر. كل سؤال جديد يحتاج طلب توليد مستقل (حتى طلبين إذا توسع السياق)، ولا يغيّر الشرح الأصلي أو أسئلة المراجعة.

## Mathematical notation

Gemini returns inline and display LaTeX math inside existing JSON text fields. The client lazily loads KaTeX when a formula is present and renders it left-to-right even inside Arabic. Indices, fractions, matrices and arrows should match the source image; ambiguous symbols are not guessed. Unsupported formulas fall back to safe text. Prompt changes invalidate the corresponding older cached answers automatically.

## Adaptive Slide Context

- يجهّز المتصفح صورة السلايد الأساسي وصورًا مضغوطة للأربع صفحات المحيطة الموجودة فقط، ويرسلها إلى السيرفر المحلي.
- على CACHE MISS يبدأ Gemini بالسلايد الأساسي والسابق واللاحق فقط. يجيب مباشرة إذا كان السياق كافيًا، أو يرجع قرار `needsMoreContext` إذا بقي نقص أساسي في المعلومات.
- عند الحاجة فقط، يعيد السيرفر الطلب مع حلقة السياق الثانية (حتى صفحتين قبل وبعد). الحد الأقصى طلبان إلى Gemini، بإجمالي مهلة 90 ثانية للسيرفر في وضع السياق (55 ثانية لكل طلب).
- لا يُشرح سياق السلايدات الأخرى بشكل مستقل، ولا تُضاف معرفة خارج تلك الصور. إذا بقي نقص في المعلومات يُذكر بدل التخمين. تظهر مراجع السلايدات المساعدة عند النقاط التي استندت إليها.
- الصورة الواحدة والأسئلة تبقى على المسار السابق. لا توجد مكتبات، Embeddings أو Vector DB إضافية حاليًا.
- عند توفر بيانات الاستخدام من Gemini، يعرض السيرفر مدة كل طلب وعدد Input/Output/Total Tokens في سجل `[gemini]`، ويطبع `[CONTEXT EXPAND]` فقط عند التوسع. الأرقام الفعلية تعتمد على النموذج والمحاضرة؛ لا تُحفظ الصور أو النصوص في السجل.

## Study Cache

أول طلب ناجح لشرح سلايد أو توليد أسئلته يحفظ JSON في `server/cache/` تلقائيًا. عند تكرار الطلب على نفس صورة السلايد ونفس السياق، يرجع السيرفر النتيجة المحفوظة دون الاتصال بـ Gemini، حتى بعد إعادة رفع نفس PDF أو إعادة تشغيل السيرفر.

- `[CACHE MISS]`: نتيجة جديدة تحتاج Gemini.
- `[CACHE HIT]`: نتيجة محفوظة؛ لا طلب خارجي.
- `[CACHE COALESCED]`: طلبان متزامنان لنفس المحتوى يشتركان في عملية توليد واحدة.
- الشرح والأسئلة لكل سلايد مستقلان؛ لا تحفظ الطلبات الفاشلة، ولا تحفظ صورة أو نص السلايد الأصلي أو المفتاح.
- هوية الكاش تعتمد على SHA-256 لصورة السلايد المرسلة ونوع الطلب وإصدار تعليمات التوليد ومخطط الرد. في الشرح السياقي تشمل الهوية أيضًا صور السياق المرشحة وإزاحاتها المرتبة، حتى لو لم تُرسل الحلقة الثانية إلى Gemini؛ تغيير أي منها ينتج هوية جديدة. تغيير الصورة أو التعليمات ينتج هوية جديدة، أما تغيير النموذج وحده فلا يلغي النتائج الصالحة. كاش الأسئلة والصورة الواحدة لا يتأثر.
- يتم الاحتفاظ بأحدث 500 نتيجة حسب وقت الحفظ دون مدة صلاحية زمنية. الصور المعاد تصويرها أو ضغطها بطريقة مختلفة قد تعد مختلفة.
- الكاش محلي ومضاف إلى .gitignore وليس مخصصًا حاليًا لمشاركة بيانات مستخدمين في نشر عام. يمكن مسحه بإغلاق السيرفر وحذف مجلد `server/cache/`.
- النتائج التي ولدت قبل إضافة الكاش غير موجودة فيه؛ أول طلب بعدها ينشئ نسخة محفوظة.

## التشغيل باستخدام Docker

يمكن بناء الواجهة والسيرفر وتشغيلهما معًا من جذر المشروع باستخدام Docker Desktop / Docker Compose v2:

```powershell
docker compose up -d --build --wait --wait-timeout 90
docker compose ps
```

افتح http://localhost:8080. هذا الوضع المحلي الافتراضي بدون مفاتيح يتيح فحص الواجهة والـ API فقط؛ لتشغيل تسجيل الدخول والذكاء الاصطناعي وكل ميزات الطالب، راجع [دليل Docker](docs/docker.md) لإعداد ملف `.env.docker` المحلي، وربط Supabase وGemini واختبار التشغيل. لا تغيّر إعدادات Vercel/Render الحالية.

```powershell
docker compose down
```

## CI/CD

يعمل [Fahhem CI](.github/workflows/main.yml) على Push وPull Request والتشغيل اليدوي، ويشغّل اختبارات السيرفر والواجهة والبناء على Node.js 24. يظهر Quality gate كفحص موحّد يشترط نجاح الاختبارات والبناء وفحص تشغيل Docker قبل اعتماد الإصدار، وتتوفر سجلات الاختبارات والبناء كـ Artifacts. لا تتطلب الاختبارات أي مفاتيح API حقيقية. راجع [دليل CI/CD](docs/ci-cd.md) لتشغيل الاختبارات وإعداد ربط النشر مع Render وVercel والتحقق منه.

## التوثيق

- [Overview](docs/project-overview.md)
- [Requirements](docs/requirements.md)
- [Architecture](docs/architecture.md)
- [Implementation plan](docs/implementation-plan.md)
- [Decisions](docs/decisions.md)
- [Progress](docs/progress.md)

## Engineering Explorer

Optional private owner workspace for request-flow demonstrations and an OpenAPI 3.0 JSON download. Configure the server-side `FAHHEM_ADMIN_USER_ID` with the verified Supabase account UUID. See [setup and security](docs/engineering-explorer.md). All simulations are illustrative and do not invoke Gemini.
