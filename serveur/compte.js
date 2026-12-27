// Seul le compte désigné par ALLOWED_USER_ID peut utiliser les fonctions.
import { Erreur, reglage } from "./sources.js";

// Valeurs publiques (les mêmes que dans config.js)
const SUPABASE_URL = "https://lumhggdnplhjyojpdeye.supabase.co";
const CLE_PUBLIQUE = "sb_publishable_829O9OxFjGkRDw3nperUwQ_Qdi1A3ka";

export async function verifierCompte(req) {
  const autorisation = req.headers.authorization || "";
  if (!/^Bearer \S+$/.test(autorisation)) throw new Erreur(401, "Connecte-toi d'abord.");

  // Supabase vérifie que le jeton est authentique et encore valable
  const reponse = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: CLE_PUBLIQUE, Authorization: autorisation },
    signal: AbortSignal.timeout(8000),
  });
  if (!reponse.ok) throw new Erreur(401, "Session expirée. Reconnecte-toi.");

  const utilisateur = await reponse.json();
  if (!utilisateur.id || utilisateur.id !== reglage("ALLOWED_USER_ID")) {
    throw new Erreur(403, "Ce compte n'a pas accès à la recherche.");
  }
}
