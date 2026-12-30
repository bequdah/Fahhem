# Progress

## مكتمل

- React/Vite client وNode.js/Express server.
- رفع PDF أو صورة وعرض صفحات المحاضرة عموديًا.
- واجهة بداية مبسطة بهوية Fahhem وشعار “Don’t just read. Understand.” مع اختيار الملف والسحب والإفلات؛ اختبرت على سطح المكتب والجوال.
- استخراج النص باستخدام PDF.js وOCR عند الحاجة.
- زر «فهمني» نصي بتصميم Minimal Button بدل الصورة، مع قائمة خيارات مختصرة تظهر بجانب الزر دون تعطيل تمرير السلايدات. اختبرت خيارات الشرح والأسئلة، الإغلاق والتنقل بلوحة المفاتيح، وموقع القائمة على الجوال.
- إرسال صورة السلايد والنص المساعد إلى Gemini.
- شرح منظم بالعربية الأردنية وأسئلة تفاعلية بالإنجليزية. تعليمات الشرح تقيّد المحتوى بالسلايد المطلوب وبالأدلة ذات الصلة من سياق المحاضرة، وتمنع أمثلة أو تفاصيل خارجية؛ يلزم تقييم الالتزام على ردود Gemini الحقيقية.
- شرح سياقي تدريجي: السابق واللاحق أولًا، والتوسع مرة واحدة إلى الحلقة الثانية فقط عند طلب Gemini. مراجع السلايدات المساعدة، كاش منفصل حسب السياق، وإحصاءات استهلاك الطلبات. نجحت 19 حالة اختبار آلية وProduction Build، واختبار PDF حقيقي في المتصفح والسيرفر مع Gemini محاكى.
- Ask Faheem (فهيم) داخل نافذة الشرح بهوية لونية متناسقة مع Fahhem: أسئلة متابعة مرتبطة بصور السلايدات والسياق، آخر ست إجابات في طلب المتابعة، دعم المعادلات والمراجع، الإلغاء وإعادة المحاولة. المحادثة مؤقتة ولا تحفظ في كاش السيرفر. نجحت 27 حالة اختبار آلية وProduction Build، واختبار المتصفح باستخدام ردود محاكية.
- Model Routing: تخصيص نموذج مستقل للشرح والأسئلة وفهيم عبر إعدادات البيئة مع الإبقاء على النموذج المشترك كخيار عند غياب الإعداد.
- تمييز المصطلحات الإنجليزية داخل الشرح العربي بالأزرق الهادئ مع الحفاظ على اتجاه قراءتها والنص الأصلي الأصفر. عرض المعادلات والرموز بواسطة KaTeX في الشرح والأسئلة، مع الحفاظ على ترتيبها LTR وتعليمات نسخ مواضع الرموز من السلايد. نجحت 21 حالة اختبار آلية وProduction Build. إخفاء مؤشرات التمرير تحت الرموز الصغيرة مع إبقاء المعادلات الطويلة قابلة للتمرير.
- كاش محلي دائم للشرح والأسئلة باستخدام SHA-256 وملفات JSON؛ تم اختبار HIT/MISS وإعادة تشغيل العملية والطلبات المتزامنة وإعادة رفع PDF في المتصفح.
- 2026-12-26: توحيد خدمة Gemini والتحقق من JSON والأسئلة، إلغاء الطلبات القديمة، حالة خطأ وإعادة محاولة، تحسين النافذة والجوال، رفع محاضرة جديدة، وتحميل PDF/OCR عند الحاجة.
- 2026-12-26: نجاح Production Build و7 اختبارات آلية للسيرفر. اختبار المتصفح باستخدام Gemini محاكى شمل عرض PDF متعدد الصفحات، الإغلاق أثناء التحميل، عدم وصول الرد القديم للواجهة، إعادة فتح النوافذ، تصحيح الأسئلة، إعادة المحاولة، إعادة الرفع، وعرض الهاتف.

- Exam Mode للمحاضرة أو نطاق محدد: 5–30 سؤالًا، أربعة مستويات، إجابات دون كشف الحل، تصحيح محلي، مراجعة الأخطاء ونتيجة لكل سلايد وروابط المصدر. كاش دائم منفصل، وتجميع طلبات Gemini على دفعات من خمسة أسئلة. نجحت 32 حالة اختبار آلية وProduction Build واختبار المتصفح على PDF من 24 سلايد باستخدام Gemini محاكى.

- Waiting Arcade: ثلاث ألعاب اختيارية أثناء توليد الامتحان، مع استمرار طلب Gemini وإشعار الجاهزية دون إنهاء الجولة، وتحكم بالكيبورد واللمس وتصميم متناسق مع Fahhem. نجحت 8 اختبارات لمحركات الألعاب و32 اختبارًا للسيرفر وProduction Build. اختُبر الانتظار والجاهزية أثناء اللعب والتحكم واللمس وتبديل الألعاب وإعادة اختبار Exam Mode بالمتصفح باستخدام استجابة API محاكية.

- تحسين Waiting Arcade: تبدأ الألعاب الثلاث مباشرة عند اختيارها، وتنطلق الكرة الأولى تلقائيًا في Brick Breaker؛ نجح اختبار المتصفح و8 اختبارات المحركات وProduction Build.

- حسابات مستقلة ومكتبة محاضرات خاصة: Supabase Auth + PostgreSQL + Private Storage، حفظ اختياري للملف الأصلي، إعادة فتحه وحذفه، وتحقق السيرفر من هوية المستخدم وعزل الكاش. SQL وسياسات RLS ودليل ربط محلي ونشر لاحق في docs/accounts-setup.md. نجحت 35 حالة اختبار للسيرفر و8 لمحركات الألعاب وProduction Build، واختبارات المتصفح باستخدام Supabase محاكى، وفحص SQL على PostgreSQL محلي بجداول auth/storage مبسطة. الربط مع مشروع Supabase الحقيقي بانتظار إعداد صاحب المشروع.

- Google OAuth كخيار دخول رئيسي مع إبقاء البريد وكلمة المرور؛ PKCE وإمكانية اختيار حساب Google وإلغاء الطلب وإعادة المحاولة. التفعيل الحقيقي يحتاج إعداد مزوّد Google في Supabase واختبار حساب فعلي.

- استعادة صفحة Fahhem الأصلية بعد تسجيل الدخول مع قائمة الحساب والمكتبة الاختيارية، مع الحفاظ على عارض المحاضرات.

- Cloud Cache اختياري على Supabase لنتائج الشرح والأسئلة والامتحانات، مع عزل الحسابات وفحص البيانات وإبقاء الكاش المحلي للتطوير. يتطلب SQL وإعدادات Render واختبارًا حقيقيًا قبل الاعتماد عليه.

## الخطوة التالية

- ربط مشروع Supabase الفعلي واختبار حسابين حقيقيين ورفع/حفظ/فتح/حذف محاضرة قبل استخدامه خارج التطوير المحلي.
- تشغيل `node test-gemini.js` بإعدادات صاحب المشروع المحلية.
- قياس زمن وتكلفة الشرح السياقي الفعلي مقارنة بالسلايد المنفرد عبر سجلات Gemini، وفحص قرار التوسع ودقة المراجع.
- تجربة محاضرات جامعية حقيقية، خصوصًا السلايدات المصورة والجداول والرسومات، للتحقق من دقة الشرح والأسئلة وOCR.
- تحسين الـ prompts وفق نتائج فعلية، ثم تحديد المرحلة التالية مع صاحب المشروع.

## مؤجل

حفظ نتائج الامتحانات والشروحات والمحادثات وتقدم الدراسة على قاعدة البيانات، Adaptive Learning، البحث الدلالي، إدارة الاستهلاك وحصص التخزين، الصوت، Docker، CI/CD والنشر العام. لا تضاف قبل تحديد نطاق المرحلة.

## تحسين أسلوب الشرح

- 2026-12-26: إضافة دليل موحد للهجة الأردنية المحكية مع أمثلة شرح أصلية وتغذية راجعة للأسئلة، ومنع حشو التعبيرات أو تحويل المصطلحات الإنجليزية إلى تعريب غير مفيد. يلزم تقييم نبرة الرد الحقيقي على سلايدات متنوعة باستخدام Gemini.

- 2026-12-28: Lecture Mode added with English Charon narration, optional fallback TTS, estimated sentence synchronization, playback controls and private cloud audio cache (migration 003). Server mock tests and Vite production build passed; live playback and Supabase deployment still need to be verified by the owner.

- 2026-12-28: Refined the English lecture script prompt to avoid academic-summary style and preserve source qualifications. Existing audio cache keys automatically invalidate on the prompt change; no new database migration required.

- 2026-12-28: Separated Lecture Mode loading from written explanation, added bounded explanation-only model fallback and performance logs. Fifty server tests pass, including fallback, context expansion, cancellation, deadlines and unchanged cache; Vite build confirms the separate LectureAudio chunk. Real Render/Gemini latency and browser playback need verification after deployment.

- 2026-12-28: Added the original Double H opening signature to the study modal; the centered wordmark disappears after 2.5 seconds and the fixed logo and slide label stay visible. Production build checked; browser appearance still to verify on deployment.

- 2026-12-28: Slowed the Double H intro to 3.5 seconds based on live feedback; no effect on explanation latency or API usage.

- 2026-12-28: Relaxed Ask Faheem's source policy to allow helpful general academic explanations and examples with explicit outside-lecture labeling. No changes to written slide explanation, audio, quiz or exam rules; no web lookup or extra model calls.

- 2026-12-28: Added private Mistake Bank from account menu, lecture toolbar and exam results. Captures completed quiz answers and final exam attempts, supports review/corrected filters, source-slide navigation and question-only practice. Migration 004 must be applied before deploying the new client because lecture metadata now includes a file fingerprint. Seven client logic tests, 52 server tests and production build pass. Live Supabase RLS/RPC, cross-device sync and browser UI still require verification.

- 2026-12-28: Replaced the Mistake Bank browser confirmation with a centered, styled in-app delete dialog. Client logic tests and production build pass; verify the visual result and Cancel/Delete interactions after deployment. No migration or API change.

- 2026-12-28: Added Fahhem CI at .github/workflows/main.yml with independent Node 24 backend/frontend jobs, lockfile installs, test/build evidence artifacts, and a strict Quality gate. Added a real-process API health/unauthenticated-request smoke test. 53 backend tests and 15 frontend tests plus the production build pass locally; YAML, shell syntax and success/failure/skipped/cancelled gate behavior were checked. Fresh offline npm ci could not complete because the sandbox npm cache lacks package tarballs; first GitHub-hosted run must verify clean online installs. Provider-side CI-gated deployment settings remain to be configured/verified. Docker is a separate next step.

- 2026-12-28: Added separate Node 24 and unprivileged Nginx Docker images, restrictive build contexts, loopback-only Compose stack, local cache volume, synthetic authenticated Docker smoke job, and local/full demo run guide. Existing hosted CI checks passed and the owner configured Render/Vercel gates; actual Docker build/run and the next gated deployment await verification on GitHub Actions or Docker Desktop. No production settings or API secrets changed. Local checks: all 53 backend and 15 frontend tests passed; Vite production build passed (existing large-chunk warning); Compose YAML, workflow/smoke shell syntax, public-only build arguments, Git ignore rules and all 64 Quality gate result combinations validated. No Docker daemon/CLI available in this workspace; no container build or runtime result claimed.

- 2026-12-28: Hosted CI run #2 passed all four jobs at 08647e4 (Docker build/smoke 43 s, overall 1m 1s). Owner confirmed both local containers healthy, preview UI loads, cloud config reports supabase, and local redirect was added without changing production URL. PDF upload revealed the Nginx base image lacks .mjs MIME mapping. Added an assets-only JavaScript MIME rule and a runtime PDF.js worker HTTP check to Docker smoke CI. Actual PDF opening and other authenticated acceptance remain to be retested on the rebuilt image.

- 2026-12-28: Owner reported Docker authenticated PDF viewing, explanation, audio and mistake features working after the MIME fix and browser cache refresh. Added a separate owner-only Engineering Explorer with nine simulated request flows, HIT/MISS selection, playback/step controls, and downloadable OpenAPI documentation. Added protected server endpoints and tests; enable via FAHHEM_ADMIN_USER_ID in Render and Docker (no frontend admin configuration or SQL migration). Live owner/student acceptance and deploy still need verification.

  Local implementation checks: 56 backend and 17 frontend tests (73 total) and Vite production build passed. Headless Chromium could not launch in this workspace because the executable is missing; the actual visual layout and browser interaction are not yet verified.

- 2026-12-29: Security evaluation: owner reported production 401 on all five study endpoints and both owner endpoints, 401 on two invalid-token requests, 403 and hidden Engineering Explorer for a second account, no cross-account lecture/mistake UI leakage, four RLS-enabled tables, and zero foreign lecture/mistake/storage rows under simulated authenticated database role. Owner reported both storage buckets private and no guest/student cache read grant; npm audit returned zero known vulnerabilities in both projects; targeted tracked-file and Git-history secret checks returned no matches. These are scoped checks, not a full penetration test or a guarantee of security. Added per-account rolling request and new-generation limits, cache-hit/coalescing exemption and localized countdown UI; updated Engineering Explorer and the API contract. Live deployment verification pending.

- 2026-12-30: Live browser performance samples (owner-shared DevTools/Render screenshots). Slide 11 explanation 35.67 s (HTTP 200), with primary Gemini 3.5 Flash Lite HTTP 503 after 7.087 s, fallback 3.5 Flash success after 24.447 s, route 33.640 s, cached result saved. Slide 12 new/repeated response 6.16/1.70 s (HIT confirmed by owner), slide 20 MISS/HIT 16.82/1.31 s (HIT confirmed by logs). Across those two pairs, mean 11.49/1.505 s, 86.9% reduction in mean latency; small illustrative sample, not representative statistical benchmarking. Quiz slide 20 failed with 502 (14.86 s, provider 503) and 504 (56.67 s, provider timeout) on gemini-3.1-flash-lite, then 504 (56.76 s) when owner changed the questions model to gemini-3.5-flash. Do not report these quiz requests as successful or exclude them from reliability evaluation. Added bounded question/Exam fallback, one switch per logical generation and one shared deadline, same cache identity and quota accounting; live retest required.

  Local verification for the Quiz/Exam fallback: 66 backend and 18 frontend tests passed, and the Vite production build succeeded. Docker runtime and deployed provider behavior still require verification after applying the patch.

- 2026-12-30: Live Exam retest after the earlier Quiz/Exam fallback: Quiz MISS/HIT 17.43/2.28 s (both HTTP 200). Full-range exam (30 slides, 10 questions) failed on 3.5 Flash (20 s timeout), then 3.5 Flash Lite succeeded for batch 1 and returned 503 for batch 2. Shared model changed by owner to 3.6 Flash; full-range attempt 504 after 58.16 s, 14-slide range/5 questions new/repeated 28.39/1.73 s and 20-slide range/10 questions about 66/2.25 s. Render sequential batches 35.755 + 23.582 s with route MISS 60.381 s and HIT 0.779 s. Two concurrent full-range tests later failed: first batch 2 returned 503 on 3.6 Flash and 3.5 Flash Lite, cancelling batch 1 (route 502 at 5.495 s); second batch 2 succeeded in 26.425 s while batch 1 hit 55 s timeout and its fallback returned 503 (route 502 at 59.170 s). Concurrency was observed but successful speedup was not measured. The observed errors do not establish concurrency as the cause. Reverted the parallel optimization and, with owner approval, extended only the sequential exam's model attempt limit to 120 seconds. 67 backend and 18 frontend tests plus Vite build passed locally using mocked provider; real production reliability and Docker runtime need retest.

- 2026-12-30: After sequential timeout increase, full-range 3.6 Flash exam timed out at 120.001 s (route 504 at 121.229 s). A smaller exam on 3.6 Flash returned 503 after 3.844 s; 3.8 Flash also returned 503 after 4.146 s. Owner's direct text-only Gemini calls on 3.8 Flash and Helium returned 503, and a later direct Helium call succeeded (OK, modelVersion gemini-helium). In Fahhem an initial Helium-configured exam was a cache HIT, not a new generation. A subsequent uncached exam made two Helium calls (19.853 and 19.805 s); first had 13,256 input/1,291 output/17,295 total tokens, second had 13,676 input/unknown output/17,772 total tokens. Route failed 502 at 40.407 s without a logged HTTP 503 or timeout. The second call's total-minus-input equals the configured 4,096 output limit; token exhaustion is a strong hypothesis, not proven absent finishReason. Owner approved raising exam output budget to 8,192 and setting Helium exam thinking level LOW; added non-content diagnostics for finish reason and thought-token count. Shared model config, sequential batching, 120 s timeout, other study modes, validation and cache identity unchanged. 69 backend and 18 frontend tests and Vite build passed locally; production behavior and question quality must be retested.

- 2026-12-30: Helium with LOW thinking and 8,192 output tokens returned upstream 503 after 15.255 s on a full-range exam (route 502 at 16.412 s). Owner then observed a five-question success (browser 200 at 9.18 s) and a ten-question success over slides 1–10 (browser 200 at 17.09 s); the latter was configured as two batches with five source slides each, although corresponding provider logs were not supplied. A 429 was also visible in the browser trace; its source was not verified. This is suggestive of a payload-size effect, not a controlled reliability comparison. Owner approved capping each exam batch to five source images and five questions while preserving the same sampled sources and requested question total. Keep sequential execution and existing shared primary/fallback environment settings; recommended live settings: gemini-3.5-flash-lite primary and gemini-helium fallback. Updated client deadline and batch-count logs. 70 backend tests, 18 frontend tests and production build passed; mocked tests cover every question-count option, short ranges, exact source coverage, quota and cache reuse. Live reliability and question quality remain to be evaluated.
