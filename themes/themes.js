// Le système de thèmes. Les pages et les données sont les mêmes ; chaque thème apporte
// son style (themes/<nom>.css) et, s'il le veut, son décor et ses animations (themes/<nom>.js).
//
// Pour ajouter un thème : une entrée ici, un fichier CSS limité à :root[data-theme="<nom>"],
// et éventuellement un fichier JS qui complète l'entrée. L'application annonce :
//   atelier:carte   { li, creation }  une création vient d'être dessinée
//   atelier:valide  {}                une création vient d'être enregistrée
//   atelier:streak  { streak }        le compteur a été mis à jour

const THEMES = {
  "coin-du-feu": { nom: "Coin du feu", barre: "#0d142b", textes: {} },
  "atelier": { nom: "Atelier", barre: "#c49a6c", textes: {} },
};

const THEME_PAR_DEFAUT = "coin-du-feu";
const CLE_THEME = "atelier-theme";

function themeChoisi() {
  try {
    const nom = localStorage.getItem(CLE_THEME);
    if (Object.hasOwn(THEMES, nom)) return nom;
  } catch {
    // mémoire bloquée : thème par défaut
  }
  return THEME_PAR_DEFAUT;
}

const nomTheme = themeChoisi();
const moinsAnimer = matchMedia("(prefers-reduced-motion: reduce)");

// Appliqué dès le début du chargement, pour ne pas voir passer un autre thème
document.documentElement.dataset.theme = nomTheme;
document.querySelector('meta[name="theme-color"]').content = THEMES[nomTheme].barre;

// Un texte propre au thème, ou celui par défaut
const texteTheme = (cle, defaut) => THEMES[nomTheme].textes[cle] ?? defaut;

document.addEventListener("DOMContentLoaded", () => {
  THEMES[nomTheme].demarrer?.();

  const choix = document.getElementById("theme");
  if (!choix) return;
  choix.replaceChildren(...Object.entries(THEMES).map(([cle, t]) => new Option(t.nom, cle)));
  choix.value = nomTheme;
  choix.addEventListener("change", () => {
    try {
      localStorage.setItem(CLE_THEME, choix.value);
    } catch {
      return;
    }
    location.reload();
  });
});
