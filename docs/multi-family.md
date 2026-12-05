# בית נוצץ למשפחות נוספות

כל משפחה מקבלת התקנה נפרדת ב-Cloudflare: אתר (Pages), מסד נתונים (D1) ותמונות (R2).
הקוד אחד לכולם. **מרכז הניהול** (`admin/`) מנהל את כל המשפחות: שם וילדים, פיצ'רים, מגבלות, סיסמה, השהיה וטמפלייט.

## מה לא משתנה באתר המקורי (myhome.helpsec.net)

האתר המקורי לא מחובר למרכז הניהול. הוא ממשיך לעבוד כמו היום, עם תוספת אחת:
**לפני מיזוג ל-main** מוסיפים לו את המשתנה `FAMILY_CONFIG` (שם המשפחה והילדים, עם המזהים הקיימים).
כל הפיצ'רים בו נשארים דלוקים, הכניסה והנתונים כמו קודם.

## איך זה בנוי

| רכיב | איפה |
|---|---|
| הגדרות כל המשפחות | Cloudflare KV בשם `myhome-registry` (חיבור `REGISTRY`) |
| מרכז הניהול | פרויקט Pages `myhome-admin`, מוגן ב-Cloudflare Access |
| משפחה | פרויקט Pages `myhome-<slug>` + D1 `myhome-<slug>` + R2 `myhome-<slug>-images` |
| הקמה | GitHub Actions `New family` (מופעל אוטומטית ממרכז הניהול) |
| עדכון קוד | `Deploy all families` (כל שינוי ב-main), `Deploy admin center` (שינוי ב-admin/) |

כל משפחה קוראת את ההגדרות שלה מ-KV לפי `FAMILY_SLUG`. שינוי במרכז הניהול מגיע אליה תוך כחצי דקה, בלי פריסה.
פיצ'ר כבוי מוסתר במסכים **ונחסם בשרת**. הסיסמה נשמרת מגובבת בלבד (PBKDF2), ואיפוס סיסמה מנתק את כל המכשירים.

## הקמה חד-פעמית

1. **KV:** ב-Cloudflare ← Storage & Databases ← KV ← Create, בשם `myhome-registry`. מעתיקים את ה-ID.
2. **סודות ב-GitHub** (Settings ← Secrets and variables ← Actions):

   | סוד | מה |
   |---|---|
   | `CLOUDFLARE_ACCOUNT_ID` | מזהה החשבון |
   | `CLOUDFLARE_API_TOKEN` | הרשאות Account: Cloudflare Pages Edit, D1 Edit, Workers R2 Storage Edit, Workers KV Storage Edit. וגם Zone helpsec.net: DNS Edit |
   | `REGISTRY_KV_ID` | ה-ID מסעיף 1 |

3. **מרכז הניהול:** Actions ← `Deploy admin center` ← Run workflow. נוצר הפרויקט `myhome-admin`.
4. **כתובת והגנה:** מוסיפים לפרויקט `myhome-admin` את הכתובת `admin.myhome.helpsec.net`, ובונים ב-Cloudflare Zero Trust ← Access ← Applications אפליקציה מסוג Self-hosted לכתובת הזו **ולכתובת myhome-admin.pages.dev**, עם מדיניות Allow למייל שלך. מעתיקים את ה-Application Audience (AUD).
5. **סודות של מרכז הניהול** (בפרויקט `myhome-admin` ← Settings ← Variables and Secrets, כולם מסוג Secret):

   | שם | מה |
   |---|---|
   | `ACCESS_TEAM_DOMAIN` | למשל `helpsec.cloudflareaccess.com` |
   | `ACCESS_AUD` | ה-AUD מסעיף 4 |
   | `ADMIN_EMAILS` | המיילים המורשים, מופרדים בפסיק |
   | `GITHUB_TOKEN` | Fine-grained token לריפו `myhome` בלבד, הרשאת Actions: Read and write |
   | `CF_API_TOKEN`, `CF_ACCOUNT_ID` | לקריאת הטמפלייט מהמשפחה המקורית: טוקן עם D1 Read בלבד |
   | `SOURCE_D1_ID` | (לא חובה) מזהה ה-D1 של האתר המקורי, ממולא מראש במסך הטמפלייט |

   ואז שוב `Deploy admin center`, כדי שהסודות ייכנסו לתוקף.

## עבודה שוטפת

- **משפחה חדשה:** מרכז הניהול ← משפחה חדשה. מקבלים מיד סיסמה וקוד QR, וההקמה מסתיימת תוך כ-3 דקות.
- **פיצ'רים, ילדים, השהיה:** עמוד המשפחה ← שמירה.
- **טמפלייט:** מסך הטמפלייט ← "קריאת ההגדרות" מהמשפחה המקורית ← מסמנים מה נכנס ← שמירה. נתונים אישיים והיסטוריה מסומנים מראש להשארה בחוץ, ושיוך לילדים מתאפס.

**לא לשנות מזהה של ילד קיים** - כל הנקודות וההיסטוריה שלו קשורות אליו. מרכז הניהול שומר על המזהים לבד.
