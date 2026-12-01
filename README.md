# واجهة برمجة تطبيقات مخبز فتحى القسطاوى

خادم REST باستخدام Node.js وExpress وMongoDB عبر Mongoose. البيانات تحفظ في قاعدة MongoDB دائمة، ولا تُحذف عند إيقاف الخادم. لا يوجد تسجيل دخول في هذا الإصدار؛ لا تعرض الخادم للإنترنت قبل إضافة حماية مناسبة.

## تنظيم المشروع

```text
backend/
├── src/
│   ├── config/                 # إعداد الاتصال بقاعدة البيانات
│   ├── database/models/        # نماذج البنية التحتية مثل العداد
│   ├── middleware/             # معالجة الأخطاء
│   ├── modules/
│   │   ├── cards/              # model, service, controller, routes
│   │   └── disbursements/      # model, service, controller, routes
│   ├── utils/                  # أدوات مشتركة وأخطاء التطبيق
│   ├── app.js                  # إعداد Express وربط المسارات
│   ├── seed.js                 # إضافة بيانات الاختبار
│   └── server.js               # تشغيل الخادم وإغلاقه
├── .env.example
├── package.json
└── README.md
```

كل ميزة لها مجلد مستقل: `routes` لتعريف المسارات، `controller` لطلبات HTTP، `service` لقواعد العمل، و`model` لمخطط MongoDB.

## التشغيل

1. ثبّت Node.js 20 أو أحدث وMongoDB Community Server على Windows، واختر أثناء التثبيت تشغيل MongoDB كـ Windows Service. يمكن تنزيله من [صفحة MongoDB Community Server](https://www.mongodb.com/try/download/community).
2. انسخ `.env.example` إلى `.env`. القيمة الافتراضية تتصل بخدمة MongoDB المحلية على `127.0.0.1:27017` وتستخدم قاعدة `forn_bakery`. أو ضع رابط MongoDB Atlas الخاص بك في `.env`.
3. نفّذ `npm install` ثم `npm start` للتشغيل، أو `npm run dev` للتطوير.
4. افحص الاتصال على `GET http://localhost:3000/api/health`، ثم استخدم `npm run seed` لإضافة سجلات اختبار دائمة (اختياري ويمكن تشغيله أكثر من مرة دون تكرارها).

لترقية قاعدة تحتوي بطاقات قديمة إلى الحقول والشجرة الشهرية الجديدة نفذ:

```bash
npm run migrate:ration-card
```

التشغيل آمن ويُعاد تشغيله بأمان؛ لا يحذف بيانات البطاقة أو سجل الصرف الحالي،
ويضيف الحقول المفقودة ويعالج سجلات الصرف القديمة في الجداول الشهرية.

لا ترفع ملف `.env` إلى Git. إذا كانت الواجهة على عنوان مختلف، ضع عنوانها في `CORS_ORIGIN`، ويمكن إدراج أكثر من عنوان مفصولاً بفواصل. تعمل قاعدة البيانات كخدمة Windows وتحفظ بياناتها على القرص؛ إيقاف خدمة MongoDB لا يحذف البيانات.

## إعداد الواجهة الأمامية (Front-end)

اجعل رابط الخادم متغيراً بيئيًا في مشروع الفرونت ولا تكتب عنوان الخادم داخل كل صفحة.
في React/Vite استخدم:

```env
VITE_API_BASE_URL=http://127.0.0.1:3000
```

مثال إعداد Axios:

```js
import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});
```

مثال React أو JavaScript بدون Axios:

```js
const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL || "http://127.0.0.1:3000";

const response = await fetch(`${API_BASE_URL}/api/cards`);
const cards = await response.json();
```

إذا كان مشروع الفرونت يعمل مع خادم تطوير على عنوان آخر، أضفه في ملف `.env`
للخادم الخلفي:

```env
CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173
```

للواجهة المنشورة على دومين محدد استخدم:

```env
CORS_ORIGIN=https://your-front-end-domain.example
```

مثال Next.js يعمل بخادم Node عنده متغيرات عامة للواجهة:

```env
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:3000
```

```js
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
```

عند النشر على دومينين منفصلين، أضف دومين الواجهة بالكامل إلى `CORS_ORIGIN`
دون مسار ونهايات `/`. متغيرات `VITE_*` أو `NEXT_PUBLIC_*` تُعرض في الكود؛
لا تضع فيها كلمة مرور MongoDB أو أي سر.

### إعداد تطبيق Android

لا يرسل Android Native عادةً هيدر `Origin` ولا تتأثر طلباته بـ إعدادات `CORS`،
لذلك لا يلزم إضافة عنوان التطبيق إلى `CORS_ORIGIN`.

في Android Emulator استخدم عنوان المضيف الخاص بالكمبيوتر:

```text
http://10.0.2.2:3000
```

على جهاز Android حقيقي استخدم عنوان IP المحلي للكمبيوتر، مثال:

```text
http://192.168.1.10:3000
```

اعرف عنوان الكمبيوتر من PowerShell:

```powershell
ipconfig
```

اجعل عنوان الجهاز والكمبيوتر في نفس شبكة Wi-Fi، وافتح منفذ `3000`
في جدار حماية Windows. وللتشغيل المحلي احتفظ بـ:

```text
HOST=127.0.0.1
PORT=3000
```

قد لا يستطيع جهاز حقيقي الاتصال بـ `127.0.0.1`؛ اجعل الخادم يستمع على الشبكة:

```text
HOST=0.0.0.0
PORT=3000
```

حصر HTTP يسمح للتطبيق بالتواصل مع عنوان IP المحلي في ملف Manifest:

```xml
<application
    android:usesCleartextTraffic="true"
    ...>
```

يفضل لاحقاً استخدام HTTPS، خصوصاً عند إرسال الرقم السري، وعدم اعتماد HTTP
الواضح في بيئة إنتاج أو عبر الإنترنت.

مثال Retrofit/Kotlin:

```kotlin
object ApiConfig {
    const val BASE_URL = "http://10.0.2.2:3000/"
}

object RetrofitClient {
    val api: ApiService = Retrofit.Builder()
        .baseUrl(ApiConfig.BASE_URL)
        .addConverterFactory(GsonConverterFactory.create())
        .build()
        .create(ApiService::class.java)
}

interface ApiService {
    @GET("api/cards")
    suspend fun getCards(): List<CardDto>

    @POST("api/cards/{id}/dispense")
    suspend fun dispense(
        @Path("id") cardId: Int,
        @Body request: DispenseRequest
    ): DispenseResponse
}
```

## النشر على Vercel

المشروع جاهز كتطبيق Express على Vercel؛ يتعرف Vercel على التطبيق من `src/app.js`، ويتصل التطبيق بقاعدة MongoDB عند وصول الطلب، لذلك لا يحتاج `app.listen()` داخل دالة Vercel.

1. ارفع المستودع إلى GitHub ثم استورده من Vercel. اجعل **Root Directory** مجلد الباك إند الذي يحتوي `package.json`؛ إذا كان هذا المستودع نفسه خاصاً بالباك إند، اتركه `./`.
2. اترك **Build Command** الافتراضي/بدون أمر، و**Output Directory** فارغاً. اترك **Install Command** على الافتراضي (`npm install`). لا تدخل بيانات الاتصال في Build Command.
3. من **Project Settings → Environment Variables** أضف:

| Key           | Value                                                  | Environments                                 |
| ------------- | ------------------------------------------------------ | -------------------------------------------- |
| `MONGODB_URI` | رابط MongoDB Atlas الخاص بقاعدة البيانات `forn_bakery` | Production وPreview، وDevelopment إذا احتجته |
| `CORS_ORIGIN` | أصل الواجهة مثل `https://اسم-الموقع.vercel.app`        | عند استضافة الواجهة على دومين منفصل فقط      |

أضف `MONGODB_URI` من حقلي **Key / Value** في Vercel، ولا تستخدم **Import .env** لهذا المشروع. استخدم رابط Atlas جديداً بعد تدوير كلمة المرور التي كانت محفوظة في سجل Git، واحفظ الرابط كـ Environment Variable فقط؛ لا تضفه إلى Git أو README. لا تستخدم `mongodb://127.0.0.1...` على Vercel؛ هذا العنوان يشير إلى نفس حاوية الـ Function، وليس جهاز MongoDB عندك.

4. في MongoDB Atlas أنشئ Database User محدود الصلاحيات لقاعدة التطبيق، واضبط Network Access للسماح باتصال Vercel. استخدم كلمة مرور قوية، ودوّرها إذا سبق أن وُضعت في ملف أو مستودع. نطاق IP مفتوح مثل `0.0.0.0/0` يزيد التعرض؛ استخدمه فقط إذا كان ضرورياً لخطة الاستضافة، مع بيانات دخول قوية ومحدودة.
5. اضغط **Deploy**. بعد نجاح النشر اختبر `https://<اسم-المشروع>.vercel.app/api/health`، ثم `.../api/cards` و`.../api/disbursements`.

إذا أضفت أو عدّلت Environment Variable بعد النشر، أعد **Redeploy** ليتم تطبيقه. نقاط الـ API حالياً بلا تسجيل دخول؛ CORS ليس حماية للمسارات، فلا تستخدم قاعدة إنتاج ببيانات حقيقية أو تتيح الرابط للعامة قبل إضافة المصادقة والصلاحيات.

## رابط الاختبار المحلي

بعد تشغيل MongoDB الدائمة والخادم، افتح `http://localhost:3000/api/health`. لاختبار البيانات استخدم `http://localhost:3000/api/cards` أو `http://localhost:3000/api/disbursements` من المتصفح أو Postman. هذه روابط محلية تعمل على جهازك فقط وليست رابطاً عاماً منشوراً على الإنترنت.

## المسارات

كل المسارات التالية تحت `/api`، ولا تتطلب تسجيل دخول في الإعداد الحالي:

| الطريقة | المسار                      | الغرض                                              |
| ------- | --------------------------- | -------------------------------------------------- |
| GET     | `/health`                   | فحص الخادم واتصال MongoDB، لا يتطلب دخولاً         |
| GET     | `/data`                      | جلب البطاقات الفعالة وسجل العمليات وحالة الدفع الشهري |
| GET     | `/cards`                    | جلب البطاقات مرتبة بالرقم                          |
| GET     | `/cards?includeArchived=true` | جلب البطاقات المؤرشفة أيضاً                        |
| POST    | `/cards`                    | إنشاء بطاقة؛ الرقم يتولّد من الخادم                |
| POST    | `/cards/reconcile`          | مطابقة البطاقات وأرشفة الغائب منها بعد فترة السماح |
| POST    | `/cards/:id/restore`        | استعادة بطاقة مؤرشفة                               |
| PUT     | `/cards/:id`                | تعديل بطاقة                                        |
| DELETE  | `/cards/:id`                | أرشفة البطاقة مع الاحتفاظ بسجلها                    |
| POST    | `/cards/:id/wallet/topup`   | شحن رصيد محفظة العيش المقدم                       |
| PATCH   | `/cards/:id/wallet`         | تشغيل/إيقاف الدفع المقدم أو ضبط الرصيد              |
| POST    | `/cards/:id/dispense`       | صرف الأرغفة وتحديث السجل اليومي والشهري والمحفظة   |
| GET     | `/cards/:id/ledger?month=YYYY-MM` | جلب تفصيل الأيام ورصيد الشهر                   |
| GET     | `/cards/:id/dispense-history?month=YYYY-MM` | جلب سجل صرف البطاقة للشهر                  |
| GET     | `/disbursements`            | جلب سجل الصرف والإيصالات، الأحدث أولاً             |
| POST    | `/disbursements`            | إنشاء سجل واحد أو إرسال مصفوفة سجلات للصرف الجماعي |
| POST    | `/disbursements/batch`      | مسار صريح لإنشاء مجموعة سجلات صرف                  |
| DELETE  | `/disbursements/:receiptId` | حذف سجل/إيصال                                      |

### روابط محلية

| الاستخدام                  | الرابط                                    |
| -------------------------- | ----------------------------------------- |
| فحص الخادم وقاعدة البيانات | `http://localhost:3000/api/health`        |
| كل البطاقات                | `http://localhost:3000/api/cards`         |
| سجل الصرف                  | `http://localhost:3000/api/disbursements` |

### بيانات البطاقة

`name` و`trader` مطلوبان. الرقم `id` يخصصه الخادم تلقائياً عند الإنشاء. باقي الحقول:

| الحقل       | النوع                   | مثال            |
| ----------- | ----------------------- | --------------- |
| `name`      | نص، مطلوب               | `"عميل تجريبي"` |
| `group`     | نص                      | `"عائلة النور"` |
| `station`   | نص                      | `"السبروت"`     |
| `loafCount` | رقم من 1 إلى 500، مطلوب | `10`            |
| `trader`    | نص، مطلوب               | `"فاطمه"`       |
| `isPrepaid` | Boolean                 | `false`         |
| `notes`     | نص                      | `"ملاحظة"`      |

الحذف لا يمسح البطاقة نهائياً. `DELETE /cards/:id` يؤرشفها، ويمكن استعادتها
عبر `POST /cards/:id/restore`. البطاقات المؤرشفة لا تظهر في القائمة العادية ولا
تقبل عمليات صرف جديدة. لمطابقة البيانات أرسل أرقام البطاقات الموجودة؛ يبدأ
الخادم مهلة افتراضية قدرها 30 يوماً للبطاقات الغائبة، ويمكن تغييرها عبر `graceDays`.

إعادة تسجيل بطاقة مؤرشفة عبر `POST /api/cards` تستعيد السجل نفسه بدل إنشاء رقم
جديد، بشرط تطابق الاسم أو الرقم القومي أو الرقم الذكي. تبقى المحفظة والسجلات
والإيصالات التاريخية محفوظة.
بعد انتهاء المهلة تُؤرشف البطاقة تلقائياً عند إجراء مطابقة لاحقة. مثال:

```json
{
  "presentCardIds": [1, 2, 5],
  "graceDays": 30
}
```

الاستجابة تتضمن `pendingIds` للبطاقات التي بدأت فترة غيابها، و`archivedIds`
للبطاقات التي انتهت مهلتها، و`restoredIds` للبطاقات الغائبة التي ظهرت مجدداً.

### بيانات الصرف والإيصال

`cardId` و`amount` مطلوبة. يمكن إرسال `cardName` و`trader`؛ إذا غابا يستمدهما
الخادم من البطاقة. يولّد الخادم `receiptId` تلقائياً إذا لم ترسله. يقبل كذلك
أسماء الحقول القديمة من Supabase للتوافق: `group_name`, `loaf_count`,
`is_prepaid`, `card_id`, `card_name`, `date_time`.

| الحقل      | النوع                   | مثال                               |
| ---------- | ----------------------- | ---------------------------------- |
| `cardId`   | رقم البطاقة             | `1`                                |
| `cardName` | اسم البطاقة             | `"عميل تجريبي"`                    |
| `trader`   | نص                      | `"فاطمه"` أو `"فاطمه [سداد مالي]"` |
| `kind`     | `dispense` أو `payment`  | `"dispense"`                        |
| `amount`   | عدد الأرغفة، رقم موجب   | `10`                               |
| `dateTime` | تاريخ ISO 8601، اختياري | `"2026-11-27T10:00:00.000Z"`       |

يدعم `POST /disbursements` استقبال سجل واحد أو مصفوفة للصرف الجماعي. تقبل
العمليات `kind: "payment"` لتسجيل الأرغفة المسددة شهرياً؛ وتظهر في الاستجابة
كحالة دفع منفصلة. الصرف المتكرر للبطاقة في اليوم نفسه مسموح، لكن يسجل الخادم
`alreadyDispensedToday` و`isAdvance` على العملية لتوضيح أنها سحب مقدم من حصة
الشهر. يعيد `GET /data` لكل بطاقة الحقلين `isMonthlyPaid` و`monthlyPaidMonth`.

## أمثلة لكل Endpoint

### فحص الاتصال — `GET /api/health`

افتح `http://localhost:3000/api/health`. عند نجاح الاتصال تكون الاستجابة `200`:

```json
{ "status": "ok", "database": "connected" }
```

### جلب البطاقات — `GET /api/cards`

لا يحتاج Body. يعيد مصفوفة البطاقات مرتبة حسب رقم البطاقة.

### إضافة بطاقة — `POST /api/cards`

في Postman اختر **Body → raw → JSON** وأرسل:

```json
{
  "name": "بطاقة اختبار Postman",
  "group": "عائلة الاختبار",
  "station": "الموقف التجريبي",
  "loafCount": 10,
  "trader": "تاجر الاختبار",
  "isPrepaid": false,
  "notes": "بيانات تجريبية"
}
```

ينشئ بطاقة ويعيدها مع `id` جديد وحالة `201 Created`.

### تعديل بطاقة — `PUT /api/cards/:id`

استبدل `:id` برقم البطاقة، وأرسل بيانات البطاقة في JSON كما في مثال الإضافة. يعيد البطاقة المعدلة وحالة `200 OK`.

### تعديل بيانات البطاقة الجديدة

يرسل التحديث الحقول الاختيارية التالية مع الاسم كلياً أو جزئياً:

```json
{
  "name": "الاسم الجديد",
  "nationalId": "29801012345678",
  "smartCardNumber": "123456789",
  "pinCode": "1234",
  "membersCount": 4
}
```

يُحفظ `pinCode` مشفراً ولا تُرجعه واجهات القراءة كقيمة واضحة.

### شحن محفظة العيش المقدم

```http
POST /api/cards/1/wallet/topup
Content-Type: application/json
```

```json
{
  "amount": 60,
  "isPrepaid": true,
  "note": "شحن شهري"
}
```

يشحن الرصيد ولا يصرف أرغفة. تكلفة الرغيف ثابتة عند `0.20` جنيه.

### صرف العيش

```http
POST /api/cards/1/dispense
Content-Type: application/json
```

```json
{
  "quantity": 25,
  "dateTime": "2026-12-01T10:30:00.000Z"
}
```

الاستجابة تتضمن أيضاً `alreadyDispensedToday` للتحقق من وجود صرف سابق في
نفس اليوم، و`previousDispensesToday` لسجلات الصرف السابقة، و`todayTotalWithdrawn`
و`dailyLedger` وملخص الشهر. الصرف مسموح أكثر من مرة في اليوم ولا يُمنع تلقائياً.

### تفصيل الشهر وتاريخ صرف البطاقة

```http
GET /api/cards/1/ledger?month=2026-12
GET /api/cards/1/dispense-history?month=2026-12
```

### حذف بطاقة — `DELETE /api/cards/:id`

استبدل `:id` برقم البطاقة. مثال الاستجابة: `{ "deleted": true, "id": 1 }`.

### عرض سجل الصرف — `GET /api/disbursements`

لا يحتاج Body. يعيد مصفوفة الإيصالات مرتبة من الأحدث للأقدم.

### تسجيل صرف واحد — `POST /api/disbursements`

```json
{
  "cardId": 1,
  "cardName": "بطاقة اختبار Postman",
  "trader": "تاجر الاختبار",
  "amount": 10,
  "dateTime": "2026-11-27T10:00:00.000Z"
}
```

`dateTime` اختياري. يعيد الإيصال مع رقم `receiptId` وحالة `201 Created`.

### صرف جماعي — `POST /api/disbursements/batch`

أرسل مصفوفة من سجل واحد إلى 500 سجل. يولّد الخادم أرقام إيصالات للسجلات التي لا تتضمن `receiptId`:

```json
[
  {
    "cardId": 1,
    "cardName": "بطاقة اختبار 1",
    "trader": "تاجر الاختبار",
    "amount": 10
  },
  {
    "cardId": 2,
    "cardName": "بطاقة اختبار 2",
    "trader": "تاجر الاختبار",
    "amount": 20
  }
]
```

### حذف إيصال — `DELETE /api/disbursements/:receiptId`

استبدل `:receiptId` برقم الإيصال. مثال الاستجابة: `{ "deleted": true, "receiptId": 1 }`.

## اختبار كامل بـ Postman

1. في Postman اختر **Import → File** واستورد مجموعة [Forn-API.postman_collection.json](postman/Forn-API.postman_collection.json).
2. افحص أن متغير المجموعة `baseUrl` يساوي `http://localhost:3000`، وشغّل الخادم وقاعدة MongoDB.
3. شغّل الطلبات بالترتيب من **01** إلى **11**. مجموعة Postman تحفظ `cardId` و`receiptId` تلقائياً وتستخدمها في الطلبات التالية.
4. الطلب الأخير يحذف بطاقة الاختبار؛ طلبات حذف الإيصالات تنظف سجلات الاختبار التي أُنشئت في الجولة.

يمكنك أيضاً تشغيل طلب `GET /api/health` وطلبات القراءة مباشرة من المتصفح. اختبارات `POST`, `PUT`, و`DELETE` تحتاج Postman أو أداة HTTP مشابهة.

### أمثلة للطلبات

إنشاء بطاقة:

```json
{
  "name": "اسم المواطن",
  "group": "اسم العائلة",
  "station": "الموقف",
  "loafCount": 10,
  "trader": "اسم التاجر",
  "isPrepaid": false,
  "notes": ""
}
```

الصرف الجماعي: أرسل `POST /api/disbursements/batch` مع مصفوفة من السجلات. `receiptId` اختياري؛ إذا لم يُرسل، ينشئ الخادم أرقاماً متتابعة فريدة.

## ملاحظة أمنية

نقاط API مفتوحة بلا تسجيل دخول حسب الإعداد الحالي. استخدمها على جهاز موثوق أو شبكة داخلية فقط. لا تضع بيانات دخول MongoDB في ملفات المصدر أو ترفعها إلى Git؛ احتفظ بها في `.env`.

## ملاحظة الواجهة

واجهة الويب موجودة في المجلد الأب، لكنها منفصلة عن هذا الخادم ولا تتصل به تلقائياً؛ يلزم توجيه طلباتها إلى `/api` وضبط `CORS_ORIGIN` بعنوان الواجهة.

# FornBackend
