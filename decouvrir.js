// Écran de la page « À découvrir ».

const FIXES = [
  { valeur: "film", nom: "Films", auteur: "Réalisation" },
  { valeur: "serie", nom: "Séries", auteur: "Création" },
  { valeur: "livre", nom: "Livres", auteur: "Auteur" },
  { valeur: "musique", nom: "Musique", auteur: "Artiste" },
];

const $ = id => document.getElementById(id);

let utilisateur = null;
let perso = [];          // catégories créées par moi
let elements = [];
let filtre = "";         // "" = tout
let enModification = null;
let attente = null;      // minuterie de la recherche
let enCours = null;      // recherche en cours, pour pouvoir l'annuler

function creer(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
}

function bouton(texte, classe, action) {
  const b = creer("button", classe, texte);
  b.type = "button";
  b.addEventListener("click", action);
  return b;
}

// La « clé » d'une catégorie : "film"… pour les fixes, l'identifiant pour les miennes
const cleDe = e => (e.categorie === "perso" ? e.categorie_id : e.categorie);
const toutes = () => [...FIXES, ...perso.map(c => ({ valeur: c.id, nom: c.nom, auteur: "Auteur", perso: true }))];

// ---------- Catégories et liste ----------

function afficherCategories() {
  const choisie = $("categorie").value || "film";
  $("categorie").replaceChildren(...toutes().map(c => new Option(c.nom, c.valeur)));
  $("categorie").value = toutes().some(c => c.valeur === choisie) ? choisie : "film";
  adapterFormulaire();
}

function adapterFormulaire() {
  const c = toutes().find(c => c.valeur === $("categorie").value);
  $("zone-recherche").hidden = !!c.perso;
  $("label-auteur").textContent = c.auteur;
}

function afficherListe() {
  if (filtre && !toutes().some(c => c.valeur === filtre)) filtre = "";
  $("filtres").replaceChildren(...[{ valeur: "", nom: "Tout" }, ...toutes()].map(c => {
    const b = bouton(c.nom, "filtre", () => { filtre = c.valeur; afficherListe(); });
    b.setAttribute("aria-pressed", c.valeur === filtre);
    return b;
  }));
  const visibles = elements.filter(e => !filtre || cleDe(e) === filtre);
  $("liste").replaceChildren(...visibles.map(carte));
  document.dispatchEvent(new CustomEvent("atelier:liste"));
  $("vide").hidden = visibles.length > 0;
  $("supprimer-categorie").hidden = espace.lectureSeule || !(perso.some(c => c.id === filtre) && visibles.length === 0);
}

function carte(e) {
  const li = creer("li", "fiche");
  if (e.image_url) {
    const image = creer("img");
    image.src = e.image_url;
    image.alt = "";
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => image.remove());
    li.append(image);
  }
  const texte = creer("div", "infos");
  texte.append(creer("p", "nom", e.titre));
  if (e.auteur) texte.append(creer("p", "", e.auteur));
  texte.append(creer("p", "petit", toutes().find(c => c.valeur === cleDe(e))?.nom || ""));

  const decouvert = e.statut === "decouvert";
  const texteStatut = decouvert ? "✓ Découvert" : "À découvrir";
  const classeStatut = "statut" + (decouvert ? " fait" : "");
  const statut = espace.lectureSeule ? creer("p", classeStatut, texteStatut)
    : bouton(texteStatut, classeStatut,
        () => agir(statut, () => decouvertes.enregistrer({ statut: decouvert ? "a_decouvrir" : "decouvert" }, e.id)));
  if (!espace.lectureSeule) statut.title = "Toucher pour changer le statut";
  texte.append(statut);

  const actions = creer("div", "actions");
  if (e.lien.startsWith("https://")) {
    const surSpotify = e.lien.startsWith("https://open.spotify.com/");
    const a = creer("a", surSpotify ? "spotify" : "lien", surSpotify ? "Ouvrir dans Spotify" : "Voir la fiche");
    a.href = e.lien;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    actions.append(a);
  }
  if (!espace.lectureSeule) actions.append(
    bouton("Modifier", "lien", () => modifier(e)),
    bouton("Retirer", "lien", event => {
      if (!confirm("Retirer « " + e.titre + " » ?")) return;
      agir(event.target, async () => {
        await decouvertes.supprimer(e.id);
        if (enModification === e.id) vider();
      });
    }),
  );
  texte.append(actions);
  li.append(texte);
  // Le thème peut présenter la fiche autrement
  document.dispatchEvent(new CustomEvent("atelier:fiche", { detail: { li, element: e } }));
  return li;
}

async function agir(element, action) {
  element.disabled = true;
  try {
    await action();
    await charger();
  } catch (erreur) {
    console.error(erreur);
    element.disabled = false;
    alert("L'action a échoué. Réessaie.");
  }
}

async function charger() {
  const pour = espace.proprietaire;
  try {
    const [c, e] = await Promise.all([decouvertes.categories(pour), decouvertes.lister(pour)]);
    if (!utilisateur || espace.proprietaire !== pour) return;
    perso = c;
    elements = e;
    afficherCategories();
    afficherListe();
  } catch (erreur) {
    console.error(erreur);
    $("message").textContent = "Impossible de charger ta liste. Vérifie la connexion puis recharge la page.";
  }
}

// ---------- Recherche ----------

function annulerRecherche() {
  clearTimeout(attente);
  enCours?.abort();
  $("resultats").replaceChildren();
  $("message-recherche").textContent = "";
}

async function rechercher() {
  annulerRecherche();
  const q = $("recherche").value.trim();
  if (q.length < 2) return;
  const demande = enCours = new AbortController();
  $("message-recherche").textContent = "Je cherche…";
  try {
    const resultats = await decouvertes.chercher({ q, type: $("categorie").value }, demande.signal);
    if (demande.signal.aborted) return;
    $("message-recherche").textContent = resultats.length ? "Touche un résultat, puis corrige si besoin."
      : "Rien trouvé. Tu peux remplir à la main.";
    $("resultats").replaceChildren(...resultats.map(proposition));
    // Un lien désigne un seul élément : on le pré-remplit directement
    if (/^(https?:\/\/|spotify:)/i.test(q) && resultats.length === 1) choisir(resultats[0]);
  } catch (erreur) {
    if (!demande.signal.aborted) $("message-recherche").textContent = erreur.message;
  }
}

function proposition(r) {
  const li = creer("li");
  const b = bouton("", "", () => choisir(r));
  if (r.image) {
    const image = creer("img");
    image.src = r.image;
    image.alt = "";
    image.referrerPolicy = "no-referrer";
    b.append(image);
  }
  b.append(creer("span", "", [r.titre, r.auteur !== r.titre && r.auteur, r.detail].filter(Boolean).join(" · ")));
  li.append(b);
  return li;
}

async function choisir(r) {
  annulerRecherche();
  const demande = enCours = new AbortController();
  remplir(r);
  if (!r.fiche) return;
  try {   // films et séries : il reste à trouver la réalisation ou la création
    const [complet] = await decouvertes.chercher({ fiche: r.fiche }, demande.signal);
    if (!demande.signal.aborted && !$("auteur").value) $("auteur").value = complet.auteur;
  } catch (erreur) {
    console.error(erreur);
  }
}

function remplir(r) {
  $("categorie").value = r.categorie;
  adapterFormulaire();
  $("titre").value = r.titre.slice(0, 200);
  $("auteur").value = r.auteur.slice(0, 200);
  $("image").value = r.image;
  $("lien").value = r.lien;
  montrerApercu();
}

function montrerApercu() {
  const adresse = $("image").value.trim();
  $("apercu").hidden = !adresse.startsWith("https://");
  if (!$("apercu").hidden) $("apercu").src = adresse;
}

// ---------- Formulaire ----------

function vider() {
  const categorie = $("categorie").value;
  enModification = null;
  annulerRecherche();
  $("formulaire").reset();
  $("categorie").value = categorie;
  $("enregistrer").textContent = "Ajouter à ma liste";
  $("annuler").textContent = "Vider le formulaire";
  montrerApercu();
}

function modifier(e) {
  vider();
  enModification = e.id;
  remplir({ categorie: cleDe(e), titre: e.titre, auteur: e.auteur, image: e.image_url, lien: e.lien });
  $("statut").value = e.statut;
  $("enregistrer").textContent = "Enregistrer les changements";
  $("annuler").textContent = "Annuler la modification";
  $("message").textContent = "";
  $("formulaire").scrollIntoView({ behavior: moinsAnimer.matches ? "auto" : "smooth" });
}

$("categorie").addEventListener("change", () => {
  adapterFormulaire();
  if ($("zone-recherche").hidden) annulerRecherche();
  else rechercher();
});

$("recherche").addEventListener("input", () => {
  annulerRecherche();
  attente = setTimeout(rechercher, 500);   // attend la fin de la frappe
});
$("recherche").addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  event.preventDefault();                 // Entrée cherche, sans enregistrer
  rechercher();
});
$("image").addEventListener("input", montrerApercu);
$("apercu").addEventListener("error", () => { $("apercu").hidden = true; });
$("annuler").addEventListener("click", () => { vider(); $("message").textContent = ""; });

$("formulaire").addEventListener("submit", async event => {
  event.preventDefault();
  const cle = $("categorie").value;
  const estPerso = perso.some(c => c.id === cle);
  const element = {
    categorie: estPerso ? "perso" : cle,
    categorie_id: estPerso ? cle : null,
    titre: $("titre").value.trim(),
    auteur: $("auteur").value.trim(),
    image_url: $("image").value.trim(),
    lien: $("lien").value.trim(),
    statut: $("statut").value,
  };
  if (!element.titre) {
    $("message").textContent = "Il faut au moins un titre.";
    return;
  }
  if ([element.image_url, element.lien].some(u => u && !u.startsWith("https://"))) {
    $("message").textContent = "L'image et le lien doivent commencer par https://";
    return;
  }
  $("enregistrer").disabled = true;
  try {
    await decouvertes.enregistrer(element, enModification);
    vider();
    $("message").textContent = "C'est noté !";
    await charger();
  } catch (erreur) {
    console.error(erreur);
    $("message").textContent = "L'enregistrement a échoué. Ta saisie est toujours là, réessaie.";
  }
  $("enregistrer").disabled = false;
});

$("nouvelle-categorie").addEventListener("submit", async event => {
  event.preventDefault();
  const nom = $("nom-categorie").value.trim();
  if (!nom) return;
  if (toutes().some(c => c.nom.toLowerCase() === nom.toLowerCase())) {
    $("message-categorie").textContent = "Cette catégorie existe déjà.";
    return;
  }
  const envoi = event.submitter;
  if (envoi) envoi.disabled = true;
  try {
    const nouvelle = await decouvertes.creerCategorie(nom);
    $("nom-categorie").value = "";
    $("message-categorie").textContent = "Catégorie créée.";
    await charger();
    $("categorie").value = nouvelle.id;
    adapterFormulaire();
    annulerRecherche();
  } catch (erreur) {
    console.error(erreur);
    $("message-categorie").textContent = "La création a échoué. Réessaie.";
  }
  if (envoi) envoi.disabled = false;
});

$("supprimer-categorie").addEventListener("click", event => {
  if (confirm("Supprimer cette catégorie ?")) agir(event.target, async () => {
    await decouvertes.supprimerCategorie(filtre);
    event.target.disabled = false;
  });
});

// Vide la liste puis charge l'espace choisi
function afficherEspace() {
  perso = [];
  elements = [];
  filtre = "";
  vider();
  $("message").textContent = "";
  const autre = espace.lectureSeule;
  $("formulaire").hidden = autre;
  $("nouvelle-categorie").hidden = autre;
  $("titre-liste").textContent = autre ? "Sa liste" : "Ma liste";
  afficherCategories();
  afficherListe();
  if (utilisateur) charger();
}

donnees.surConnexion(async nouveau => {
  const memePersonne = utilisateur && nouveau && utilisateur.id === nouveau.id;
  utilisateur = nouveau;
  $("non-connecte").hidden = !!nouveau;
  $("contenu").hidden = !nouveau;
  if (memePersonne) return;
  await espace.ouvrir(nouveau?.id || null, afficherEspace);
  if (utilisateur?.id === nouveau?.id) afficherEspace();
});

afficherCategories();
