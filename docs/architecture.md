# Architecture

## المعمارية المبدئية

سنستخدم تطبيقًا واحدًا واضحًا يحتوي على واجهة وWeb API منفصلين داخل نفس المستودع:

```text
Fahhem/
├── client/                  # React + Vite
│   └── src/
│       ├── components/
│       ├── pages/
│       └── services/
├── server/                  # Node.js + Express
│   ├── routes/
│   ├── services/
│   └── server.js
├── docs/
├── Dockerfile
├── .dockerignore
└── package.json
```

## اختيارات التقنية

- JavaScript بدل TypeScript في البداية لتقليل التعقيد.
- Firebase للمصادقة وFirestore والتخزين عند الحاجة.
- PDF.js لعرض صفحات PDF واستخراج النص.
- Tesseract.js كـ OCR fallback للسلايدات المصورة.
- AI provider واحد متعدد الوسائط خلف `server/services/aiService.js`.
- Docker وGitHub Actions بعد تشغيل الـ MVP المحلي.

لن نضيف microservices أو Redis أو مجلدات مشتركة عامة إلا إذا ظهرت حاجة حقيقية لها.
