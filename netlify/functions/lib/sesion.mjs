/* ¿Quien esta llamando desde el portal? Tener sesion no basta: tiene
   que tener un perfil dado de alta. Si no, cualquiera que se registrara
   podria escribirles a los pacientes. */
const SB_URL = process.env.SB_URL || process.env.SUPABASE_URL;
const SB_KEY = process.env.SB_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

export async function sesionDe(req) {
  const token = String(req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token || !SB_URL || !SB_KEY || token === SB_KEY) return null;
  const pide = (ruta, auth) => fetch(`${SB_URL}${ruta}`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${auth}` } });
  try {
    const r = await pide("/auth/v1/user", token);
    if (!r.ok) return null;
    const u = await r.json();
    if (!u?.id) return null;
    /* con SU sesion, igual que lo lee el portal: asi las dos partes
       siempre dicen lo mismo de quien es quien */
    let p = await pide(`/rest/v1/perfiles_v2?id=eq.${u.id}&select=*&limit=1`, token);
    /* sin tabla de perfiles el portal la trata como dueña; aqui igual */
    if (p.status === 404) return { id: u.id, rol: "dueña" };
    if (!p.ok) return null;
    let f = await p.json();
    if (!f?.length && u.email) {
      p = await pide(`/rest/v1/perfiles_v2?correo=eq.${encodeURIComponent(u.email)}&select=*&limit=1`, token);
      f = p.ok ? await p.json() : [];
    }
    const rol = f?.[0]?.rol || "";
    return rol && rol !== "sin_acceso" ? { id: u.id, rol } : null;
  } catch { return null; }
}
export const esDuena = (q) => q?.rol === "dueña" || q?.rol === "duena";
