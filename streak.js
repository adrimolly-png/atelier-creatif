// Les règles du streak. Rien n'est enregistré : tout est recalculé à partir des dates des créations.
//
// - Une semaine (lundi à dimanche) est validée avec au moins une création.
// - Une semaine terminée et vide est protégée par le joker du mois, s'il reste :
//   le streak ne bouge pas. Sinon il retombe à 0.
// - Le joker n'est pas dépensé quand le streak est à 0 (il n'y a rien à protéger).
// - Une semaine à cheval sur deux mois appartient au mois de son jeudi.
// - La semaine en cours ne casse rien tant qu'elle n'est pas finie.

const DEBUT_SUIVI = "2027-01-04";   // un lundi

const moisDe = lundi => enTexte(plusJours(lundi, 3)).slice(0, 7);

// Renvoie { streak, jokerDisponible, etats } ; etats associe le lundi d'une semaine
// à "validee", "joker", "manquee" ou "encours".
function calculerStreak(datesCreations, aujourdhui) {
  const remplies = new Set(datesCreations.map(d => enTexte(lundiDe(enDate(d)))));
  const semaineEnCours = enTexte(lundiDe(aujourdhui));
  const jokersUtilises = new Set();
  const etats = new Map();
  let streak = 0;

  for (let lundi = enDate(DEBUT_SUIVI); enTexte(lundi) <= semaineEnCours; lundi = plusJours(lundi, 7)) {
    const cle = enTexte(lundi);
    if (remplies.has(cle)) {
      streak++;
      etats.set(cle, "validee");
    } else if (cle === semaineEnCours) {
      etats.set(cle, "encours");
    } else if (streak > 0 && !jokersUtilises.has(moisDe(lundi))) {
      jokersUtilises.add(moisDe(lundi));
      etats.set(cle, "joker");
    } else {
      streak = 0;
      etats.set(cle, "manquee");
    }
  }

  return { streak, etats, jokerDisponible: !jokersUtilises.has(moisDe(lundiDe(aujourdhui))) };
}
