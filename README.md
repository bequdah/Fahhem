# Fahhem

منصة دراسة جامعية تساعد الطالب على فهم سلايدات المحاضرات باللغة العربية الأردنية مع الحفاظ على المصطلحات الإنجليزية.

## الحالة الحالية

يعمل قارئ PDF والصور، واستخراج النص، وتحليل صورة السلايد، والشرح المنظم وأسئلة الاختيار من متعدد. هذه نسخة تطوير محلية؛ لا توجد حسابات أو قاعدة بيانات أو نشر عام بعد.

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
- داخل `client`: `npm run build`.
- داخل `server`: `node test-gemini.js` لاختبار Gemini الحقيقي باستخدام إعداداتك المحلية.
- ارفع PDF أو PNG/JPG؛ افتح فهمني، جرّب الشرح والأسئلة، أغلق النافذة أثناء التحميل، ثم افتح سلايدًا آخر.

## API

- GET /api/health
- POST /api/explain → `{ explanation }`
- POST /api/questions → `{ questions }`

طلبات الدراسة تستقبل `{ image, text }`؛ الصورة إلزامية بصيغة base64 data URL (JPEG أو PNG أو WebP)، والنص اختياري. السيرفر يتحقق من شكل JSON قبل إرساله للواجهة.

ملاحظة: استخراج نص PDF محلي، وOCR قد يحتاج اتصالًا لتحميل ملفات اللغة والمحرك. عند فشله يستمر التحليل اعتمادًا على الصورة. يتم إرسال صورة السلايد المحدد والنص المساعد إلى Gemini عند طلب الشرح أو الأسئلة، وليس المحاضرة كاملة.

## التوثيق

- [Overview](docs/project-overview.md)
- [Requirements](docs/requirements.md)
- [Architecture](docs/architecture.md)
- [Implementation plan](docs/implementation-plan.md)
- [Decisions](docs/decisions.md)
- [Progress](docs/progress.md)
