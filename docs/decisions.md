# Decisions

## 2026-12-04 — اسم المشروع

اعتماد `Fahhem` كاسم المشروع واسم المجلد الحالي. الاسم النهائي للمنتج قد يحتاج فحص التوفر لاحقًا.

## 2026-12-04 — المشروع مستقل

سيتم إنشاء مشروع جديد مستقل، مع الاستفادة من SlideMate كمرجع وظيفي وتقني فقط.

## 2026-12-05 — الستاك المبسط المقترح

الستاك المبدئي لـ Fahhem هو React مع Vite للواجهة، Node.js مع Express للـ Web API، JavaScript بدل TypeScript لتقليل التعقيد، وFirebase للمصادقة والتخزين وقاعدة البيانات. سنستخدم PDF.js وTesseract.js لمعالجة السلايدات، وAI provider واحد متعدد الوسائط خلف `aiService.js`. Docker وGitHub Actions يضافان تدريجيًا بعد تشغيل الأساس المحلي.

الهدف هو إبقاء كل ملف مسؤولًا عن وظيفة واضحة، وتجنب microservices وRedis وطبقات abstraction غير الضرورية.

## 2026-12-26 — تثبيت الـ MVP قبل التوسع

- الإبقاء على JavaScript وReact/Vite وCSS وExpress، دون إضافة frameworks أو مكتبات تشغيل.
- توحيد اتصال Gemini وإعداد النموذج والتحقق من JSON في خدمة واحدة، مع الإبقاء على مسارات API العامة الحالية.
- تثبيت عقد البيانات المطلوب باستخدام response schema وفحص بنية الرد محليًا، دون عرض رد خام.
- استخدام صورة السلايد كمدخل أساسي، والنص أو OCR سياق مساعد. عند تعذر OCR يمكن متابعة الدراسة بالصورة.
- إلغاء الطلب عند إغلاق النافذة، وتجاهل الردود المتأخرة، وتقييد مهلة الطلب.
- تخزين مفتاح Gemini في البيئة المحلية فقط وعدم إدخاله في URL.
- الحفاظ على هوية وواجهة Fahhem المستقلة؛ تأجيل Firebase وDocker وCI/CD والحسابات والنشر.
- استبدال صورة فهمني بزر نصي كحلي بسيط داخل السلايد، دون إضافة عناصر زخرفية أو تغيير وظائفه.
- استبدال نافذة اختيار نوع الدراسة بقائمة صغيرة مثبتة عند زر فهمني، تُغلق خارجها أو بلوحة المفاتيح، مع الحفاظ على نوافذ الشرح والأسئلة الحالية.

## 2026-12-26 — أسلوب مدرس/زميل أردني

تعليمات الشرح والتغذية الراجعة للأسئلة تستخدم دليلًا موحدًا للهجة الأردنية اليومية، مستندًا إلى أسلوب صاحب المشروع وأمثلة تعليمية أصلية. الهدف شرح طبيعي لطالب جامعي من زميل فاهم المادة: لغة محكية مفهومة، أسباب وعلاقات وخطوات، ومصطلحات إنجليزية دقيقة؛ لا مبالغة باللهجة ولا تغيير عقد JSON أو لغة الأسئلة والخيارات.
مرجع لغوي: Zuraigat & Mahadin، بحث عن مؤشرات الخطاب في المحادثات الأردنية، مجلة الجمعية الأردنية للعلوم التربوية: https://www.jaesjo.com/index.php/jaes/article/download/1575/1324


## 2026-12-26 — كاش دائم لنتائج الدراسة

تخزين ملفات JSON محليًا دون قاعدة بيانات. يتكون المفتاح من صورة السلايد الفعلية ونوع الطلب وتعليمات التوليد ومخطط الرد؛ لا يعتمد على رقم الصفحة أو اسم الملف أو نموذج Gemini أو اختلاف النص المساعد. الصورة هي المصدر الأساسي، والهدف إعادة استخدام نفس النتيجة حتى عند اختلاف OCR. لا يعاد استخدام النتائج بعد تغيير التعليمات أو صورة السلايد. التحقق من البيانات المحفوظة قبل عرضها، الكتابة الذرية، عدم حفظ الأخطاء، مشاركة الطلبات المتزامنة، والاحتفاظ بأحدث 500 نتيجة حسب وقت الحفظ. لا يحفظ المصدر الأصلي أو API key، ومجلد الكاش مستبعد من Git. عند إضافة الحسابات والنشر يجب إعادة دراسة خصوصية الكاش وعزله.


## 2026-12-26 — واجهة البداية

اعتماد واجهة بداية بسيطة مستقلة عن عارض السلايدات: شعار FAHHEM صغير، جملة “Don't just read. Understand.”، ومربع رفع واضح يدعم اختيار الملف والسحب والإفلات. حذف الوصف التسويقي الإضافي حسب طلب صاحب المشروع. الحفاظ على Dark Navy، والأزرق الهادئ، والماجنتا في العلامة. استخدام نفس مسار التحقق ومعالجة PDF والصور دون مكتبات جديدة أو تغييرات في الشرح والأسئلة والكاش.


## 2026-12-26 — شرح محصور بمحتوى السلايد

تقييد وضع Explain Slide بالمعلومات الظاهرة في صورة السلايد الحالي؛ النص المستخرج وسيلة مساعدة للقراءة فقط. يُحافظ على النقاط الإنجليزية الأصلية ويُشرح معناها باللهجة الأردنية مع السماح بالاستنتاج المباشر والخطوات الحسابية المدعومة بالمصدر، دون أمثلة أو تعريفات أو تفاصيل خارجية. عند نقص المعلومات أو عدم وضوحها يُذكر ذلك بدل التخمين. لا تغييرات في واجهة العرض أو عقد JSON أو تعليمات Build Questions. مفتاح كاش الشرح يتغير تلقائيًا مع التعليمات الجديدة؛ كاش الأسئلة يبقى صالحًا. التقييد عبر التعليمات والتحقق الذاتي للنموذج، وليس ضمانًا مستقلًا لصحة المعنى؛ يلزم تقييمه على سلايدات حقيقية.


## 2026-12-26 — Adaptive Slide Context

اعتماد سياق تدريجي بدل إرسال المحاضرة كاملة. يرسل المتصفح مرشحي السياق (حتى ±2) إلى السيرفر المحلي بصور أخف من صورة الهدف؛ يبدأ Gemini بـ ±1 فقط. قرار JSON داخلي `needsMoreContext` يسمح بطلب ثانٍ فقط إذا بقي نقص أساسي وفيه سياق إضافي متاح. في النهاية لا يُشرح إلا السلايد الهدف؛ الأدلة المساعدة تُذكر بإزاحات نسبية تتحول إلى أرقام صفحات في الواجهة. يمنع الشرح من خارج الصور المقدمة، ويجب الاعتراف بالمعلومات الناقصة. يتحقق السيرفر من الإزاحات ولا يخزن قرار التوسع أو الإجابة غير الصالحة. مفتاح SHA-256 يضم صور نافذة السياق المرشحة وإزاحاتها لمنع خلط نفس السلايد في محاضرتين مختلفتين؛ لا يتغير كاش الصورة المنفردة أو الأسئلة. مهلة السياق الإجمالية 90 ثانية، وكل طلب على حدة 55 ثانية؛ الواجهة تلغي الطلب عند الإغلاق وتمنح 100 ثانية للشرح متعدد السلايدات. سجلات الاستخدام تسمح بقياس استهلاك وزمن كل طلب دون تسجيل محتوى المحاضرة. اختيار السياق دلاليًا بعيدًا عن الجيران (Semantic Search/RAG) مؤجل حتى تقييم المرحلة الأولى ببيانات فعلية. التحقق من المراجع يثبت أنها ضمن السلايدات المقدمة، ولا يثبت صحة المعنى مستقلًا عن Gemini.


## 2026-12-26 — عرض الرموز والمعادلات رياضيًا

يُطلب من Gemini الحفاظ على موضع الرموز كما في المصدر، وكتابة المعادلات بصيغة LaTeX محاطة بمحددات inline أو display ضمن حقول JSON الحالية. لا تُحوّل الأسماء الغامضة مثل W_T_C إلى رموز بتخمين مواقع المؤشرات. السيرفر يتحقق من توازن المحددات؛ الواجهة تستخدم KaTeX (اعتمادية واحدة ذات غرض محدد، تُحمّل فقط عند وجود معادلات). يُعزل اتجاه المعادلة إلى LTR، وتظل المصطلحات الإنجليزية داخل الشرح العربي مميزة. تعطيل الثقة بأوامر LaTeX وتقييد التوسّع والحجم؛ عند تعذر التنسيق يظهر المصدر النصي بأمان بدل اختراع رمز. لا تغييرات في تدفق السياق التدريجي أو شكل JSON؛ مفاتيح الكاش تتغير تلقائيًا لتعليمات الشرح والأسئلة الجديدة. دقة قراءة الرموز نفسها تعتمد على Gemini واختبار الصور الفعلي.

- إصلاح مرئي: إخفاء شريط التمرير الأصلي داخل حاويات المعادلات (خصوصًا الرموز الصغيرة ذات المؤشرات)، دون تعطيل التمرير الأفقي للمعادلات الطويلة أو تعديل كاش النتائج.


## 2026-12-26 — Ask Fahhem داخل الشرح

إضافة POST /api/ask باستخدام نفس خدمة Gemini والصور المرشحة للسياق، دون تغيير عقد Explain Slide أو Build Questions ومفاتيح الكاش الخاصة بهما. حقل السؤال ثابت أسفل نافذة الشرح، والردود ضمن منطقة التمرير نفسها. السؤال محدود بـ1000 حرف، وسياق الحوار بآخر ستة أزواج ناجحة؛ الشرح السابق والحوار ليسا مصدر أدلة. يبدأ السياق بالجيران المباشرين والجيران الأبعد الذين استندت إليهم إجابات سابقة أو الشرح، مع إمكانية التوسع مرة واحدة فقط. المراجع النسبية تُتحقق من السلايدات المرسلة وتُعرض مع الإجابة. كل متابعة طلب توليد منفصل، دون حفظ محادثة الطالب في الكاش الدائم؛ إغلاق النافذة يلغي الطلب ويمسح الحوار من الذاكرة. لا مكتبات جديدة، ولا حسابات أو سجل محادثات بعد. الالتزام الفعلي بالمصدر يحتاج اختبار Gemini الحقيقي، والتحقق البرمجي لا يضمن صحة المعنى.


## 2026-12-26 — Model Routing وهوية فهيم

المنصة فَهِّم (Fahhem)، ومساعد الأسئلة فهيم (Faheem). تثبيت الاسم في واجهة المتابعة وتعليمات الهوية مع السماح بسؤال التعريف المباشر. توجيه المهام الثلاث إلى GEMINI_EXPLAIN_MODEL وGEMINI_QUESTIONS_MODEL وGEMINI_ASK_MODEL عند توفرها، وإلا GEMINI_MODEL ثم النموذج الافتراضي الحالي. لا تبديل تلقائي عند فشل نموذج أو بلوغ الحصة، ولا تغييرات في المفتاح أو سياسة الكاش. اختبار التوجيه آليًا؛ اختيار النماذج وسرعتها وحصتها الفعلية يعتمد على إعدادات حساب صاحب المشروع.

- عرض FAHEEM في واجهة المتابعة بالأحرف البيضاء وتدرج الماجنتا على حرفي HE في الوسط، بنفس أنماط شعار FAHHEM، مع إبقاء اسم المنصة مستقلًا.


## 2026-12-26 — Lecture Exam Mode

إضافة وضع امتحان مستقل من رأس عارض المحاضرة مع اختيار النطاق والصعوبة وعدد الأسئلة (5، 10، 15، 20، 30). العدد محدود بخمسة أسئلة لكل سلايد على مستوى النطاق؛ للمحاضرات الكبيرة يتم أخذ عينة موزعة بالتساوي عبر النطاق بحد أقصى 30 صورة ومرتين عدد الأسئلة، مع إظهار ذلك في الواجهة. لا يدّعي النظام اختبار كل سلايد لو أخذ عينة فقط. صور مضغوطة ونص مساعد محدود؛ POST /api/exam يتحقق من النطاق ومصادر الأسئلة ويولّد دفعات متتابعة من خمسة أسئلة باستخدام GEMINI_QUESTIONS_MODEL. يرفض الإجابات الناقصة أو غير الصالحة أو المتكررة حرفيًا ولا يخزّن الامتحان الناقص. الكاش SHA-256 منفصل حسب الصور المرسلة وأرقامها والنطاق والعدد والصعوبة وتعليمات التوليد. لا يُرسل التصحيح إلى Gemini: يحسب المتصفح النتيجة ويعرض الإجابة الصحيحة والخاطئة والشرح باللهجة الأردنية ونتائج حسب السلايد. الامتحان التدريبي ليس اختبارًا مؤمّنًا: الإجابات الصحيحة موجودة في استجابة API، لكنها مخفية في الواجهة حتى التسليم. تبقى المحاولة في الذاكرة أثناء الرجوع للسلايدات حتى رفع ملف جديد أو إعادة تحميل الصفحة؛ الامتحان المولّد نفسه مخزّن على السيرفر. لا اعتماديات جديدة، ولا حسابات أو قاعدة بيانات. صحة الأسئلة وملاءمة الصعوبة والمراجع تحتاج تقييمًا مع Gemini حقيقي؛ الاختبار البرمجي يتحقق من البنية ومراجع السلايدات المسموح بها وليس صحة المحتوى العلمي.

## 2026-12-26 — Optional waiting arcade

إضافة ثلاثة ألعاب أصلية صغيرة (Snake وSpace Defender وBrick Breaker) باستخدام Canvas وJavaScript دون مكتبات أو ملفات فنية خارجية. تظهر فقط بعد ضغط زر «زهقان تستنى؟ اكبس علي» أثناء توليد الامتحان. الألعاب لا تملك أي اتصال بالسيرفر؛ طلب الامتحان يستمر مستقلاً. عند وصول النتيجة أثناء فتح الألعاب تبقى الجولة الحالية وتظهر إمكانية بدء الامتحان فورًا. الرجوع من الألعاب أو Escape أثناء اللعب يعيد شاشة الانتظار دون إلغاء التوليد؛ زر إغلاق نافذة الامتحان يلغي الطلب المعلق كالسابق. عند الجاهزية، الانتقال إلى الامتحان ينهي الجولة. لكل لعبة تحكم بالكيبورد وأزرار لمس، وإيقاف مؤقت وإعادة بدء؛ لا تُحفظ النتائج بين الجولات أو خارج الذاكرة. تتوقف حلقة الرسم عند الإيقاف أو إخفاء التبويب أو مغادرة اللعبة. لا تغييرات في Gemini أو الكاش أو مسارات السيرفر.

- تحسين بدء الجولة: لا توجد شاشة Play إضافية بعد اختيار اللعبة؛ تبدأ اللعبة والكرة الأولى مباشرة، مع الإبقاء على Pause/Resume وRestart وإطلاق الكرة بعد خسارة حياة.


## 2026-12-26 — الحسابات ومكتبة المحاضرات الخاصة

اعتماد Supabase Auth بالبريد وكلمة المرور مع تأكيد البريد واستعادة كلمة المرور؛ استخدام PostgreSQL لبيانات المحاضرة وStorage خاص للملفات الأصلية (حد 25 MiB، PDF/PNG/JPG). الطالب يختار Save lecture بنفسه بعد نجاح قراءة الملف. لا بيانات خاصة في مفاتيح الواجهة؛ المفتاح publishable/anon فقط. جدول lectures يحمل user_id من auth.uid() ومسار object مولد من هوية الطالب والـ UUID؛ RLS وصلاحيات الأعمدة تمنع القراءة والتعديل والحذف لغير المالك. لا حسابات وهمية أو كلمات مرور مخزنة عندنا. SDK رسمي في الواجهة فقط، Express يتحقق من JWT عبر Supabase Auth قبل طلب Gemini. عزل الكاش المحلي حسب هوية موثقة من السيرفر دون تغيير كاش الضيف السابق. إعداد رابط API عبر البيئة وCORS لأصول الواجهة؛ بيئة production للسيرفر ترفض الإعدادات الناقصة، وعلى المضيف ضبط VITE_REQUIRE_ACCOUNTS=true. بدون إعداد Supabase تبقى تجربة الضيف المحلية متاحة. إعادة فتح الملف تعيد معالجة PDF/OCR، وحفظ سجل الشروحات والامتحانات والتقدم في قاعدة البيانات مرحلة لاحقة. فصل الملف والبيانات يستوجب التعامل مع رفع غير مكتمل وحذف جزئي؛ الحذف التلقائي للبقايا وحدود حصة التخزين والاستهلاك مطلوبة قبل النشر. لم يُنشأ مشروع Supabase فعلي ولم يُنشر الموقع.

## 2026-12-26 — Google OAuth

Google هو خيار الدخول الأساسي مع إبقاء البريد وكلمة المرور بديلًا. استخدام Supabase Auth OAuth عبر Authorization Code + PKCE، دون تخزين Google Client Secret في الكود أو ملفات البيئة أو إضافة مكتبات. تعود المصادقة إلى أصل واجهة Fahhem، وتُدار الجلسة من Supabase كما في الحسابات السابقة؛ لا تغيير في SQL أو عزل الملفات أو تحقق السيرفر. روابط البريد الجديدة وتدفق OAuth يجب إكمالها في المتصفح نفسه الذي بدأ الطلب بسبب PKCE. يلزم تفعيل Google provider وإعداد Google Cloud OAuth قبل الاستخدام الحقيقي؛ لا نشر للموقع في هذه المرحلة.

## 2026-12-26 — Restore the original signed-in homepage

Students land on the existing upload-first Fahhem homepage after authentication, not the lecture library. The original headline, colors, upload control, and reader are retained. A compact account popover shows the user's name, email, Google profile image (or initial), library navigation, and sign-out. The private library is opened on demand and has a return-to-home control. No changes to authentication, storage policies, AI endpoints, or saved lecture format.


## 2026-12-26 — Persistent cloud study cache

Optional Supabase-backed cache for verified signed-in users. Reuses the existing per-account keys and validated explanation/question/exam results. Explicit opt-in via FAHHEM_CACHE_BACKEND=supabase; a dedicated server-only sb_secret_ credential accesses a table with no browser-role access. Both read filters and write rows carry the verified user ID and scoped hash. Local mode remains default; cloud failures are logged and do not discard complete AI responses. No storage of new input images, no chat or exam attempt history, no cross-account sharing, no migration of old ephemeral cache, and no automated expiry. Concurrent requests coalesce within one server process, not across multiple instances. A real deployment test is still required.

## 2026-12-28 — Lecture Mode

Optional English audio tab in the existing explanation modal, preserving the written explanation and Faheem conversation. The script is generated once from the validated explanation using GEMINI_ASK_MODEL; no slide image is uploaded again. One complete WAV is generated through Gemini Interactions (gemini-3.8-flash-tts, voice Charon by default); fall back to gemini-3.8-flash-lite-tts only for explicit rate-limit or transient upstream HTTP errors, never after a timeout. Script is concise (up to 200 words, 12 sentences), and valid 24 kHz mono 16-bit PCM WAV is capped at 120 seconds. No additional TTS calls for transcript timing: sentence starts are estimated from speaking-length weights and nearby quiet intervals, explicitly labeled approximate. Playback uses native audio with play/pause, seek, rewind and speed, pauses on tab switch, and releases the object URL on modal close. Cloud mode persists one JSON object (WAV base64 and transcript/times together) in the private fahhem-audio-cache bucket under the authenticated owner's scoped hash; local development uses a separate bounded audio cache directory (30 entries). No browser-role access or new secret; existing server-only cache key is reused. No automated cloud eviction/account deletion cleanup yet. No live Gemini/Supabase or actual browser playback verified in this environment.

- Refine Lecture Mode script prompt after reviewing a robot-definition slide: conversational teaching, plain-language technical terms, logical transitions, and explicit preservation of uncertainty and source grounding. Keep the same schema, length limits, models and request count. The prompt participates in the audio cache key, so old recordings are not reused by the new version.

## 2026-12-28 — Isolate audio and bound explanation retries

Production logs showed an explanation cache miss followed by Gemini 3.5 Flash HTTP 503 after roughly 50 seconds, with no new audio request. Split the audio UI into its own dynamically imported chunk, scheduled only after the written explanation mounts; mount its player only after the student first clicks Listen. The audio-specific server module is also dynamically imported only by /api/audio. No background script generation, no extra cache/model call, no change to presentation or existing cache identity.

Explanation-only resilience: when the primary is gemini-3.5-flash, default fallback to gemini-3.5-flash-lite (configurable via GEMINI_EXPLAIN_FALLBACK_MODEL; off disables). With fallback enabled, each attempt is bounded by 30 seconds, within 60 seconds of provider time for a standalone slide or 85 seconds for contextual explanation. Switch at most once on explicit 429/500/502/503/504 or an attempt timeout, only if at least 5 seconds remain; do not switch on cancellation, invalid output, or configuration errors. If expansion is required after a switch, keep the fallback and the original deadline. Without a configured fallback for other models, the per-attempt limit remains 55 seconds within the shared deadline. Fallback output must pass the same schema/grounding validation and uses the existing cache key. The browser allows 85/115 seconds including preparation and API/cache/auth overhead; the cold start/network may still exhaust that budget. Transient outages can affect both models and a cancelled upstream attempt may still count toward quota. No changes to Ask, questions, exam, TTS voice, or SQL.

Diagnostics: browser logs local preparation and end-to-end durations, reports bounded preparation milliseconds as client-provided telemetry; server logs authentication, route start/end, cache read/write, model start/end, fallback and timeouts, plus TTS generation wall time separately from recording duration. No lecture text, credentials or account IDs in new diagnostics.

## 2026-12-28 — One-shot Double H header signature

The slide-study modal keeps its original compact header with the small static FAHHEM mark and close control. A centered decorative wordmark animates the two H fills and fades out within 2.5 seconds of opening, independently of API completion; the unchanged DOM node prevents replay during loading/result changes or Explanation/Listen switches. Absolute positioning and pointer-events:none prevent layout shifts or blocked controls. Reduced-motion and very narrow layouts skip the animation. Visible label is simplified to Slide N while the accessible dialog label retains the study mode. No network, server, or cache changes.

- Extend the Double H intro from 2.5 to 3.5 seconds after live user feedback, slowing both H fills and underline proportionally; the transition remains decorative and independent of explanation rendering.

## 2026-12-28 — Flexible Faheem tutoring

Only Ask Faheem may now use general academic model knowledge beyond supplied slides to answer learning questions, clarify prerequisites, provide hypothetical examples and work through reasoning. Lecture attribution is still grounded in actual visual evidence; mark outside material naturally in prose and return a validated usesOutsideKnowledge boolean, shown as a discreet note in the chat and preserved in recent history. Do not fabricate citations or imply live web lookup; no web-search service is added, no new API call or model switch is required. Context expansion remains available for essential lecture dependencies, not merely for examples. The other study prompts, audio, cache and exam remain unchanged. Quality and source labeling still depend on model behavior and need real evaluation.

## 2026-12-28 — Private Mistake Bank

Store question snapshots and answer attempts in Supabase under the signed-in student's ID; no extra Gemini requests or server secrets. Migration 004 adds a SHA-256 file fingerprint to saved lecture metadata, private mistake rows, and user-scoped event receipts. A security-invoker RPC checks the calling account and applies a batch atomically under RLS, with idempotency receipts to avoid counting a network retry twice. The bank deduplicates normalized identical wording and choice sets (including correct answer text, preserving case-sensitive technical notation) within the exact same file and source slide. Paraphrased questions remain separate; reordering choices does not create another entry. Wrong attempts and final-submission unanswered questions count as misses, with unanswered shown explicitly. Correct answers to previously missed questions mark them corrected; subsequent misses reopen the entry and increment its count. Correct answers to new questions do not create bank rows. Receipts retain only account/event IDs, including after a question is deleted, and cascade on account deletion.

Capture answers in practice questions immediately, and exam attempts only after confirmed final submission. A per-account in-memory queue serializes writes, retains event IDs on retry, shows unsynced status and warns before reload/sign-out; unsynced attempts can be lost if the tab is forcibly closed. No additional model calls; practice reuses original stored options and hides answers until selection. Filters are by exact lecture fingerprint and review status; practicing the filtered set includes corrected questions if the filter includes them. Saved files from prior versions are fingerprinted when opened, and newly saved lectures include the fingerprint. Review opens the exact current/saved file, or asks the student to select the original unchanged file when not available. Deleting a lecture intentionally leaves its mistake snapshots intact; deleting a mistake requires confirmation. No cross-account sharing, no scores/exam history, no scheduling or new dependencies. Seven client logic tests and 52 server tests pass; Vite build succeeds. No live database/browser test in this environment.

Deployment: apply supabase/004_mistake_bank.sql in Supabase SQL Editor before pushing/deploying. No new environment variables. Smoke test: create one incorrect quiz answer, submit an exam including an unanswered question, open the bank and retry, verify corrected state and miss counts after refresh, review a saved source, try a different file for an unsaved source (must reject), delete a mistake, and verify a second account cannot see the first account's rows.

## 2026-12-28 — Mistake Bank delete confirmation

Use a native HTML dialog with custom Fahhem styling (not window.confirm), a dimmed backdrop, the selected question and source, explicit Cancel and Delete mistake controls, and Escape cancellation. Focus starts on Cancel, background content is modal/inert, and duplicate submissions and cancellation are blocked during deletion. Keep failed deletes in the dialog with a retryable error; on success remove the card and focus the bank heading. Existing Supabase delete and data scope remain unchanged. Browser visual verification is still pending; seven client logic tests and the client production build passed.

## 2026-12-28 — GP2 GitHub Actions CI/CD

Use a single workflow triggered by push, pull request and manual dispatch. Separate backend and frontend Ubuntu jobs with Node 24 install exactly the lockfile dependencies, run all tests in their respective tests folders, and verify Vite build output. No Gemini/Supabase production secrets in tests; the real-process backend smoke test uses synthetic production auth configuration, checks health and unauthenticated access without a provider call, and binds an OS-selected ephemeral port. Log the actual bound API port. Keep 30-day build/test log artifacts and a stable aggregate Quality gate that fails on every non-success result; the workflow has read-only repository permissions and cancels superseded runs for the same event/ref. Test the gate locally and do not claim a hosted run until observed. Local tests 53 + 15 and Vite build succeeded; clean offline installation could not be verified due to missing cached registry packages.

Continuous delivery should use the existing Render and Vercel Git integrations and their passing-CI deployment/promotion controls, where available, rather than duplicate deploy hooks and credentials. The workflow does not itself call deployment APIs or alter hosting settings. Configure Render After CI Checks Pass and Vercel GitHub Deployment Checks (if available, otherwise manually deploy a verified commit) after a green CI run, then verify the deployed commit in both dashboards. Document instructions in docs/ci-cd.md. Existing public URLs, account settings, cloud cache and secrets remain unchanged. Container builds are deferred to the Docker phase.

## 2026-12-28 — GP2 Docker packaging

Use two Dockerfiles with service-scoped allowlist build contexts and locked npm installs. Build Vite statically and serve with unprivileged Nginx; forward same-origin /api requests to Express on the Compose network. Run Node as non-root, publish only loopback port 8080 by default, use health checks and preserve local study cache in a named volume. Default key-free preview is local development mode; the full demo uses production account checks and explicitly configured public Supabase build variables, server-only runtime credentials, and the existing external Supabase/Gemini services. No change to app logic, migrations, or hosted deployment. Add a Docker build/runtime smoke job to the existing CI Quality gate with synthetic authenticated config and no external provider calls. Do not claim a working container until actual Docker-capable CI/local execution passes. The official GP2 guide allows Dockerfiles with reproducible run instructions and does not require Docker Hub.

- Docker PDF.js compatibility: explicitly serve hashed /assets/*.mjs as application/javascript while retaining 404 and immutable-cache behavior. The upstream Nginx mime.types on the owner's image only covered .js; the browser refused the ES module PDF worker. CI now downloads the real bundled worker and validates its body and HTTP Content-Type rather than asserting HTML/JS availability alone. No change to the application, API or provider credentials.

## 2026-12-28 — Owner-only Engineering Explorer

Use a server-side optional Supabase UUID allowlist for one owner instead of a client-side email flag or introducing privileged database roles. The existing verified bearer middleware precedes both admin routes; missing/invalid owner config fails closed. Menu access is checked only when opened; documentation is fetched only when entering the lazily loaded workspace. Protected API responses are private/no-store. Nine illustrative flows are sourced from server documentation, not live telemetry; no external AI requests, student data or production secrets. The OpenAPI 3.0.3 document covers real Express study, health and admin endpoints; direct Supabase operations are labeled separately. Docker passes the UUID only at runtime to the backend. No schema changes.

## 2026-12-29 — Per-account study rate limiting

A verified account is subject to an aggregate 60 study requests per rolling minute before parsing, then separate new-generation quotas after validation/cache lookup: explain 25, quiz 10, Ask 20 per minute; exam 3 and lecture audio 5 per five minutes. Cache hits and coalesced joiners do not consume generation quota. One logical generation counts once regardless of retries/batches; failures/cancellations are not refunded. A bounded process-local limiter avoids additional infrastructure; counters reset on restart and are not distributed. Return 429 with Retry-After and a machine-readable code, show a calm countdown (no auto-retry); retain provider errors separately. No schema changes or dependencies. Configurable via runtime environment, see docs/rate-limiting.md. These defaults are preliminary and require live validation/tuning; no global concurrency or provider-wide budget is asserted.

## 2026-12-30 — Bounded Quiz and Exam fallback

Quiz and exam now share an optional GEMINI_QUESTIONS_FALLBACK_MODEL. Defaults for the configured 3.5-flash/3.5-flash-lite pair select the other model; 3.1-flash-lite defaults to 3.5-flash-lite. Custom model names require an explicit fallback; off or a duplicate primary disables switching. With fallback enabled, the primary attempt is capped at 20 s and the fallback attempt at 35 s. A quiz uses a 55 s shared provider deadline; an exam uses 20 s + 35 s per planned batch (up to 230 s for six batches). With no fallback, retain up to 55 s per batch within a shared deadline. One switch per logical generation, on explicit transient provider 429/500/502/503/504 or timeout; no switch on configuration failures, invalid response content or cancellation. After switch, subsequent exam batches stay on the fallback and previously validated batches remain in memory within the same request. If a later batch fails, return an error without saving a partial exam. The unchanged validated final response uses the existing cache identity and one generation reservation. Extend the Docker same-origin proxy read timeout to 360 s, matching the existing Exam Mode client timeout, so the local proxy does not prematurely cut off a long batch sequence. Ask Faheem, explanation and audio behavior remain unchanged. Transient issues may affect both models, so this is a resilience measure rather than a guarantee; real performance has not been measured after this change.

## 2026-12-30 — Exam timeout increase after parallel rollback

Return to the last sequential exam implementation. Keep the existing shared GEMINI_QUESTIONS_MODEL and GEMINI_QUESTIONS_FALLBACK_MODEL and the existing default fallback mapping; do not alter Quiz, Explain, Ask or audio budgets. Give every exam model attempt (primary or configured fallback) up to 120 s under a single deadline of 120 s per batch plus one extra attempt if fallback is enabled (maximum 840 s for 30 questions). Keep the one-switch policy, source sampling, validation, cancellation, cache identity and rate-limit reservation unchanged. The Exam Mode client budget scales by batch count to allow one possible retry and 60 s of preparation/network overhead (maximum 900 s); raise Docker's shared proxy read ceiling to 900 s, leaving non-exam application deadlines unchanged. Longer waits may resolve application-owned timeouts, not an upstream 503, and hosting/provider limits may still cut a request short. The final actual run must be verified on the deployed stack. No new environment variables or dependencies.

## 2026-12-30 — Exam output budget and Helium thinking

Use maxOutputTokens=8192 for exam requests while retaining 4096 for quiz/Ask/audio-script and 8192 for explain. Only exam calls with the explicitly known model gemini-helium send generationConfig.thinkingConfig.thinkingLevel=LOW; other models and modes retain their defaults. The official Gemini generateContent API defines the LOW enum (https://aistudio.google.com/api-reference/generate-content), and Helium supports it; the default is high (https://aistudio.google.com/docs/thinking). This is a targeted test for likely output-budget exhaustion observed in production, not a proven root cause; lower reasoning may trade off difficult-question quality. Log exam attempt config, provider finishReason and numeric thoughtsTokenCount without storing generated text or actual thought content. Reject non-STOP or invalid output as before, no partial cache writes/retry changes. Keep shared environment variables, model selection, deadlines, sequential batches, cache identity and quota unchanged. A new uncached exam and manual answer/source validation are needed after deployment.

## 2026-12-30 — Smaller sequential exam source batches

Keep the existing source sampling count min(range length, count × 2, 30), cache key, prompts' academic grounding, validation, question totals and one logical generation reservation. Set batch count to max(ceil(question count / 5), ceil(sampled source count / 5)), balancing the existing ordered source groups and question assignments so each batch has 1–5 images and 1–5 questions. Thus 30-range/10-question exams use four sequential batches with five images each rather than two with ten, and 30-range/15-question exams use six batches. No selected images are discarded, but not every source is guaranteed an individual question; a smaller group may still contain insufficient usable academic content. Client budget uses the same formula, one possible fallback plus 60 seconds overhead; the maximum remains 900 seconds with six batches. Keep 120 s per provider attempt, existing 8,192 output cap and Helium LOW exam-specific thinking. Existing shared GEMINI_QUESTIONS_MODEL and GEMINI_QUESTIONS_FALLBACK_MODEL variables remain unchanged structurally: owner may set 3.5 Flash Lite and Helium respectively, which also selects the same models for Quiz while preserving its existing execution and timeout logic. The one-switch rule means later batches use the fallback after a retryable primary failure. More batches may consume more provider requests despite lower per-request payload. Do not promise better reliability until measured on Gemini; both models have shown intermittent 503. Neither partial nor invalid exams are cached.
