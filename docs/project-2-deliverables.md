# Project 2 Deliverables Reference

هذا الملف يجمع متطلبات وتسليمات مشروع التخرج التي يجب الرجوع إليها أثناء بناء Fahhem.

> ملاحظة: بعض المعلومات هنا من تعليمات قديمة تخص Graduation Project 1، لذلك لا نعتبرها متطلبات نهائية لمشروع Project 2 إلا بعد تأكيدها من المساق أو المشرف.

## سياق المشروع

- المسار المختار: Application Track.
- المشروع الحالي: Fahhem.
- المشروع فردي ومستقل عن فريق Project 1.
- الهدف الأساسي هو بناء تطبيق عملي قابل للتشغيل والعرض.

## أساسيات تقنية نخطط لتجهيزها

- Dockerfile لتشغيل التطبيق داخل Docker.
- `.dockerignore`.
- Docker Compose إذا احتجنا أكثر من خدمة.
- GitHub repository.
- GitHub Actions للبناء والاختبارات تلقائيًا.
- Workflow لإنشاء Docker image.
- Docker Hub لحفظ الصورة إذا كان ذلك مطلوبًا.
- تجربة pull للصورة وتشغيلها محليًا.
- توثيق أوامر البناء والتشغيل والنتائج في README.

## متطلبات CI/CD المنقولة من Project 1

هذه النقاط تحتاج تأكيدًا قبل اعتبارها إلزامية في Project 2:

- GitHub account and repository.
- Docker Hub account.
- GitHub Actions داخل المستودع.
- Workflow فعّال للبناء والاختبارات.
- Workflow آخر لبناء Docker image أو نشرها.
- إثبات نجاح بناء المشروع وإنشاء Docker image.
- سحب الصورة من Docker Hub وتشغيل التطبيق داخل container.

لا نضيف Workflow غير فعّال بشكل مصطنع إلا إذا طلبت التعليمات الرسمية عرضه صراحة.

## متطلبات تسجيل الفيديو المحتملة

إذا تم اعتماد نفس نمط التعليمات السابقة، فقد نحتاج إلى تسجيل لا يتجاوز 10 دقائق يوضح:

- وجه وصوت الطالب.
- فتح eLearning لإثبات الهوية والحساب.
- إعداد GitHub وDocker Hub وGitHub Actions.
- اختيار وشرح الـ workflows.
- نتائج GitHub Actions.
- بناء Docker image وسحبها وتشغيلها محليًا.
- رابط الفيديو فقط عند التسليم.
- ملف نصي يحتوي الأسماء، أرقام الطلاب، واسم المشرف.

هذه النقاط غير معتمدة لمشروع Fahhem حتى يتم تأكيدها من المشرف أو تعليمات Project 2 الرسمية.

## خطة الاستعداد

### الآن

- توثيق القرارات والمتطلبات.
- اختيار stack التطبيق.
- بناء نسخة أولية تعمل محليًا.

### أثناء بناء التطبيق

- إضافة Dockerfile بعد تثبيت طريقة تشغيل التطبيق.
- إضافة GitHub Actions بعد وجود build أو test قابل للتنفيذ.
- حفظ أوامر ونتائج التشغيل.
- عدم وضع secrets أو API keys داخل المستودع.

### قبل التسليم

- تأكيد المتطلبات الرسمية مع المشرف.
- اختبار Docker وGitHub Actions.
- تجهيز تسجيل تجريبي ثم التسجيل النهائي.
- مراجعة رابط الفيديو وصلاحيات المشاهدة.

## معلومات تحتاج تأكيدًا

- هل Dockerfile إلزامي؟
- هل Docker Hub إلزامي؟
- هل مطلوب Workflow فعّال وآخر غير فعّال؟
- هل يوجد فيديو CI/CD مستقل؟
- هل يوجد حد زمني محدد للتسجيل؟
- هل مطلوب عرض eLearning والوجه والصوت؟
- ما قالب ملف الأسماء وأرقام الطلاب والمشرف؟
- ما مواعيد التسليم الرسمية؟

## Findings from Graduation Project Requirements and Tools Guide

تمت مراجعة الملف:
`Graduation_Project_Requirements_and_Tools_Guide.docx`

### متطلبات تبدو أساسية للمشروع

- بناء MVP فعلي يثبت الفكرة الأساسية.
- وجود Web API خلفي وظيفي.
- استخدام GitHub لإدارة الكود والإصدارات.
- استخدام GitHub Actions للـ CI/CD.
- استخدام Docker لتغليف التطبيق وتشغيله.
- توثيق المشروع، طريقة التشغيل، الـ API، وقرارات اختيار التقنية.
- فصل بيئة التطوير أو pre-production عن بيئة production قدر الإمكان.
- إضافة اختبارات وظيفية واختبارات غير وظيفية، مثل الأداء أو جودة الكود أو الأمان.
- إضافة API documentation باستخدام Swagger أو OpenAPI أو Postman.
- استخدام GitHub Projects أو Jira لإدارة المهام والمراحل.

### متطلبات مذكورة كاختيارية أو غير محسومة

- Identity Management مثل Azure Entra ID.
- Cloud-native function مثل Azure Functions أو AWS Lambda.
- النشر السحابي على Azure أو AWS.

الملف يصف Identity Management وCloud-Native Services كاختيارية في أكثر من موضع، لكنه يذكر في شرح الـ MVP أن النظام قد يتضمن authentication ومكوّنًا serverless. لذلك لا نعتمدها نهائيًا قبل سؤال المشرف أو مراجعة rubric المساق.

### تأثير ذلك على Fahhem

المعمارية المقترحة يجب أن تحتوي على Backend API واضح حتى لو كان التطبيق في البداية بسيطًا. مثال ذلك endpoints للملفات، السلايدات، الشرح، المحادثة، الاختبارات، والتقدم.

سنجهز المشروع من البداية بحيث يمكن إضافة authentication أو serverless function لاحقًا بدون إعادة بناء التطبيق كاملًا، لكن لن نضيف خدمة سحابية أو تكلفة مدفوعة قبل التأكد من ضرورتها.

### أدلة يجب تجهيزها لاحقًا

- رابط GitHub منظم مع README وcommits واضحة.
- GitHub Actions workflow للـ build والاختبارات.
- اختبار وظيفي واحد على الأقل.
- اختبار غير وظيفي واحد على الأقل.
- Dockerfile وتشغيل محلي داخل container.
- Docker image أو تعليمات deployment حسب المطلوب.
- API documentation.
- User guide وdeployment guide.
- GitHub Projects أو Jira مع milestones وtasks.
- README badges لحالة build/test إذا طلبها التقييم.
- Demo للفكرة والـ MVP والـ workflow الكامل.

## Confirmed GP2 2026/2027 — CI/CD status

The latest Application Track guide confirms GitHub, Actions and Docker are mandatory. The CI workflow is implemented at .github/workflows/main.yml; see [CI/CD guide](ci-cd.md) for local verification, first-run evidence, and provider-side delivery configuration. Initial hosted CI passed; provider-side gate settings were configured by the owner, but the next deployment still needs verification. Dockerfiles, Compose, a Docker CI job and reproducible run instructions are now implemented; see [Docker guide](docker.md). Actual container execution and live authenticated acceptance still need verification. Prior notes about possible GP1 deliverables (such as Docker Hub and a separate failing workflow) are not confirmed GP2 requirements.
