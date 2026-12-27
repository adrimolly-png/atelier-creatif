// Seuls les deux comptes de la table « membres » peuvent utiliser les fonctions.
import { Erreur } from "./sources.js";

// Valeurs publiques (les mêmes que dans config.js)
const SUPABASE_URL = "https://lumhggdnplhjyojpdeye.supabase.co";
const CLE_PUBLIQUE = "sb_publishable_829O9OxFjGkRDw3nperUwQ_Qdi1A3ka";

export async function verifierCompte(req) {
  const autorisation = req.headers.authorization || "";
  if (!/^Bearer \S+$/.test(autorisation)) throw new Erreur(401, "Connecte-toi d'abord.");

  // Supabase vérifie le jeton, et les règles RLS ne montrent « membres » qu'aux membres
  const reponse = await fetch(SUPABASE_URL + "/rest/v1/membres?select=user_id", {
    headers: { apikey: CLE_PUBLIQUE, Authorization: autorisation },
    signal: AbortSignal.timeout(8000),
  });
  if (reponse.status === 401) throw new Erreur(401, "Session expirée. Reconnecte-toi.");
  const membres = reponse.ok ? await reponse.json() : [];
  if (!Array.isArray(membres) || membres.length === 0) {
    throw new Erreur(403, "Ce compte n'a pas accès à la recherche.");
  }
}
