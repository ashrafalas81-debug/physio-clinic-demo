# عيادة العلاج الطبيعي — المرحلة الأولى (الحسابات والصلاحيات)

تطبيق ويب عربي (RTL) لإدارة عيادة علاج طبيعي في مصر. تغطي **المرحلة الأولى** الحسابات والأدوار والصلاحيات فقط:

- React 18 + Vite + TypeScript (strict)
- Tailwind CSS فقط (بدون أي مكتبة مكونات أو UI kit)
- React Router v6
- Supabase (Postgres + Auth + Row Level Security + Edge Function)
- النشر كملفات ثابتة على **Cloudflare Pages**

---

## 1. الإعداد المحلي (Local Setup)

### المتطلبات
- Node.js 20+ و npm
- مشروع Supabase (حساب مجاني أو مدفوع)
- [Supabase CLI](https://supabase.com/docs/guides/cli) لتشغيل الـ migrations ونشر الـ Edge Function

### تثبيت الحزم
```bash
npm install
```

### متغيرات البيئة (`.env.local`)
انسخ `.env.example` إلى `.env.local` وأضف بيانات مشروع Supabase:

```bash
cp .env.example .env.local
```

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

> **تنبيه أمني:** ملف `.env.local` مضاف إلى `.gitignore`. لا ترفع أي مفاتيح إلى Git، ولا تضع `SUPABASE_SERVICE_ROLE_KEY` في الواجهة الأمامية أبداً.

### تشغيل خادم التطوير
```bash
npm run dev
```

### البناء للإنتاج
```bash
npm run build
```

---

## 2. قاعدة البيانات والـ Migrations

جميع تغييرات قاعدة البيانات موجودة في `supabase/migrations/` بترقيم تسلسلي:
- `supabase/migrations/0001_profiles_and_rls.sql`: جدول `public.profiles`، دالة `public.current_role()`، تريجر إنشاء الملف، تريجر منع تعديل الدور الشخصي، وسياسات RLS.
- `supabase/migrations/0002_patients_appointments_sessions.sql`: إصلاح `handle_new_user()` لقراءة الدور من `raw_app_meta_data` فقط، وإنشاء جداول `patients` و `appointments` (مع قيد GiST لمنع تضارب المواعيد) و `sessions` (تُنشأ جلسة واحدة تلقائياً عند إتمام الموعد) مع سياسات RLS ودالة `list_therapists()`.
- `supabase/migrations/0003_packages_payments_money.sql`: جداول `packages` و `payments` (بدون حذف مع إمكانية الإلغاء للمالك/المدير فقط)، ربط `sessions.package_id` تلقائياً عند إتمام الموعد، حساب الجلسات المتبقية في SQL، ودوال الإجماليات المالية (`security definer` للمالك والمدير فقط).
- `supabase/migrations/0004_fixes.sql`: احتساب الجلسات المتبقية لكل باقة بها رصيد حتى عند إيقاف تفعيلها (`is_active = false`)، وإضافة جدول `payment_corrections` ودالة `correct_payment_amount()` للمالك والمدير فقط.
- `supabase/migrations/0005_files_reports_share.sql`: حاوية التخزين الخاصة `patient-files`، جدول `patient_files`، جدول `report_links`، ودالة `get_shared_report(token)` العامة للعرض فقط.

### تشغيل الـ Migrations عبر Supabase CLI
```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

*(يمكن أيضاً تشغيل ملف `supabase/migrations/0001_profiles_and_rls.sql` مباشرة من SQL Editor في لوحة تحكم Supabase.)*

### تعطيل التسجيل الذاتي (Self-Signup)
في لوحة تحكم Supabase:
1. افتح **Authentication → Providers → Email**.
2. فعّل **Email** وعطّل **Allow new users to sign up** (أو أبقِ التسجيل محصوراً عبر الـ Admin API) لأن الحسابات تُنشأ فقط عبر المالك/مدير النظام.

### إنشاء أول حساب مالك (Owner)
بما أنه لا يوجد تسجيل ذاتي، أنشئ أول حساب مالك من لوحة Supabase:
1. افتح **Authentication → Users → Add user → Create new user** وأدخل البريد الإلكتروني وكلمة المرور مع تفعيل **Auto Confirm User**.
2. نفّذ الاستعلام التالي في **SQL Editor** لترقية هذا المستخدم إلى `owner`:

```sql
update public.profiles
set full_name = 'اسم المالك',
    role = 'owner'
where id = (
  select id from auth.users where email = 'owner@clinic.com'
);
```

---

## 3. نشر الدالة السحابية (`admin-create-user`)

تتحقق الدالة `supabase/functions/admin-create-user/index.ts` من JWT المتصل وتتأكد أن دوره في `public.profiles` هو `owner` أو `admin` ونشط، ثم تستخدم `SUPABASE_SERVICE_ROLE_KEY` (المتاح تلقائياً داخل بيئة Supabase Edge Functions) لإنشاء المستخدم في Auth (`email_confirm: true`) وإدراج/تأكيد صف `profiles` بالدور المختار.

```bash
supabase functions deploy admin-create-user --no-verify-jwt
```

> **ملاحظة:** يتم التحقق من التوكن (JWT) يدوياً وبصرامة داخل الدالة عبر `supabaseAdmin.auth.getUser(token)` حتى تعمل طلبات CORS preflight (`OPTIONS`) دون حظر.

---

## 4. النشر على Cloudflare Pages

1. ارفع المشروع إلى مستودع Git (GitHub أو GitLab).
2. في لوحة **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. اختر المستودع واضبط إعدادات البناء:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. أضف متغيرات البيئة في **Settings → Environment variables** (للـ Production والـ Preview):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. انشر الموقع. الملف `public/_redirects` (`/* /index.html 200`) مُضمّن بالفعل لضمان عمل مسارات React Router (`/login`، `/team`، `/me`) عند إعادة تحميل الصفحة.

### أو النشر المباشر عبر Wrangler CLI
```bash
npm run build
npx wrangler pages deploy dist --project-name physio-clinic
```

---

## 5. المسارات والصلاحيات في المرحلة الأولى

| المسار | الوصف | الصلاحية |
| --- | --- | --- |
| `/login` | تسجيل الدخول بالبريد وكلمة المرور (بدون تسجيل ذاتي) | عام |
| `/` | لوحة تحكم مبدئية بحالة فارغة مناسبة للدور (بدون أرقام وهمية) | جميع المستخدمين النشطين |
| `/team` | إدارة فريق العمل (عرض، إضافة، تعديل الدور، إيقاف/إعادة تفعيل) | `owner` و `admin` فقط (غير ذلك يظهر 403) |
| `/me` | عرض الاسم والدور وتعديل الاسم ورقم الهاتف وتسجيل الخروج | جميع المستخدمين النشطين |
