// Petits outils sur les dates. Elles sont placées à midi, pour éviter les pièges de l'heure d'été.

function lundiDe(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return d;
}

function plusJours(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

// Date → "2026-12-27" (heure du téléphone)
function enTexte(d) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map(n => String(n).padStart(2, "0")).join("-");
}

// "2026-12-27" → Date
function enDate(texte) {
  const [a, m, j] = texte.split("-").map(Number);
  return new Date(a, m - 1, j, 12);
}

// Numéro de semaine officiel (norme ISO) : c'est le jeudi qui décide de l'année
function numeroSemaine(date) {
  const jeudi = plusJours(lundiDe(date), 3);
  const premierJanvier = new Date(jeudi.getFullYear(), 0, 1, 12);
  return Math.floor(Math.round((jeudi - premierJanvier) / 864e5) / 7) + 1;
}

const format = (d, options) => d.toLocaleDateString("fr-FR", options);
