import { json, bad, getFamily, putFamily, dispatchProvision } from "../../../_lib.js";
// הפעלה חוזרת של ההקמה, אחרי תקלה
export async function onRequestPost({ env, params }) {
  const f = await getFamily(env, params.slug);
  if (!f) return bad("לא נמצא", 404);
  if (!["error", "provisioning"].includes(f.status)) return bad("המשפחה כבר הוקמה");
  const d = await dispatchProvision(env, f.slug);
  f.status = d.ok ? "provisioning" : "error";
  if (d.ok) delete f.provisionError; else f.provisionError = d.error;
  await putFamily(env, f);
  return json({ provision: d });
}
