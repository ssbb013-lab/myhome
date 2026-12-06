import { json, bad, getFamily, putFamily, randomPassword, hashPassword } from "../../../_lib.js";
// איפוס סיסמה: הסיסמה החדשה מוצגת פעם אחת בלבד, וכל המכשירים של המשפחה יצטרכו להתחבר מחדש
export async function onRequestPost({ env, params }) {
  const f = await getFamily(env, params.slug);
  if (!f) return bad("לא נמצא", 404);
  const password = randomPassword();
  f.auth = { username: f.auth?.username || f.slug, ...(await hashPassword(password)) };
  await putFamily(env, f);
  return json({ password, username: f.auth.username });
}
