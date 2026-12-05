# בית נוצץ למשפחות נוספות

כל משפחה מקבלת התקנה נפרדת ב-Cloudflare: אתר (Pages), מסד נתונים (D1), תמונות (R2) וסיסמה משלה.
הקוד אחד לכולם. פרטי המשפחה (שם וילדים) לא נמצאים בקוד - הם במשתנה `FAMILY_CONFIG` של כל התקנה.

## פעם אחת: סודות ב-GitHub

Settings ← Secrets and variables ← Actions:

| סוד | מה |
|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | מזהה החשבון ב-Cloudflare |
| `CLOUDFLARE_API_TOKEN` | טוקן עם הרשאות Account: Cloudflare Pages Edit, D1 Edit, Workers R2 Storage Edit. ולכתובות אוטומטיות: Zone helpsec.net - DNS Edit |

## הקמת משפחה חדשה

Actions ← **New family** ← Run workflow, וממלאים:

- **slug** - מזהה באנגלית, לדוגמה `cohen` (ישמש גם לכתובת `cohen.helpsec.net`)
- **family_name** - לדוגמה `משפחת כהן`
- **children** - `דני:8, נועה:5, יוסי:2`
- **username** - שם משתמש משפחתי

אחרי כ-2 דקות: בעמוד הריצה יש קובץ `family-cohen-login` עם הכתובת, שם המשתמש והסיסמה (נמחק אחרי יום - שמרו ושלחו למשפחה).

## עדכונים

כל שינוי שנכנס ל-main נפרס אוטומטית לכל המשפחות (`Deploy all families`).
האתר המקורי (myhome.helpsec.net) ממשיך להתעדכן כמו היום, דרך החיבור הקיים של Cloudflare Pages ל-GitHub.

## שינוי ילדים במשפחה קיימת

Cloudflare ← Workers & Pages ← `myhome-<slug>` ← Settings ← Variables and Secrets ← `FAMILY_CONFIG`, ואז פריסה מחדש (Deploy all families).

פורמט:

```json
{"name":"משפחת כהן","children":[{"id":"kid1","name":"דני","age":8,"emoji":"🙂"}]}
```

**לא לשנות `id` של ילד קיים** - כל הנקודות וההיסטוריה שלו קשורות אליו. ילד חדש = id חדש.
