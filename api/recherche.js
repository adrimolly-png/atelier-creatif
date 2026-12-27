// Fonction Vercel : /api/recherche
//   ?type=film|serie|livre|musique&q=…   → propose des résultats (nom ou lien)
//   ?fiche=film:123                      → complète une fiche (réalisation, etc.)
// Les clés viennent des Environment Variables de Vercel. Aucune n'est écrite ici.

import { verifierCompte } from "../serveur/compte.js";
import { chercher, fiche, Erreur } from "../serveur/sources.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    if (req.method !== "GET") throw new Erreur(405, "Méthode non autorisée.");
    await verifierCompte(req);   // avant toute autre chose

    const { q, type, fiche: reference } = req.query;
    if (typeof reference === "string") return res.status(200).json({ resultats: [await fiche(reference)] });
    if (typeof q !== "string" || q.trim().length < 2 || q.length > 300) throw new Erreur(400, "Recherche invalide.");
    return res.status(200).json({ resultats: await chercher(q.trim(), type) });
  } catch (erreur) {
    if (!(erreur instanceof Erreur)) console.error(erreur);
    const statut = erreur instanceof Erreur ? erreur.statut : 502;
    const message = erreur instanceof Erreur ? erreur.message : "La recherche a échoué. Tu peux remplir à la main.";
    return res.status(statut).json({ erreur: message });
  }
}
