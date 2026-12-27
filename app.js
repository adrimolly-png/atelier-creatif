// Ce qui se passe à l'écran. L'apparence est dans style.css, Supabase dans donnees.js.

const TYPES = ["Dessin", "Peinture", "Couture", "Cuisine", "Musique", "Écriture", "Photo", "Bricolage", "Autre"];

const $ = id => document.getElementById(id);

let lundi;            // lundi de la semaine en cours
let jourAffiche;
let utilisateur = null;
let enModification = null;   // la création en cours de modification
let photoChoisie = null;     // promesse de la nouvelle photo réduite
let photoRetiree = false;
let creations = null;        // null tant que le mur n'est pas chargé
let anneeAffichee = null;    // année montrée dans le planning

const enNote = n => String(n).replace(".", ",");

// ---------- Affichage ----------

function element(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
}

function afficherSemaine() {
  const aujourdhui = new Date();
  jourAffiche = aujourdhui.toDateString();
  lundi = lundiDe(aujourdhui);

  $("numero").textContent = "Semaine " + numeroSemaine(lundi);
  $("dates").textContent =
    "du lundi " + format(lundi, { day: "numeric", month: "long" }) +
    " au dimanche " + format(plusJours(lundi, 6), { day: "numeric", month: "long", year: "numeric" });

  $("jours").replaceChildren();
  for (let i = 0; i < 7; i++) {
    const jour = plusJours(lundi, i);
    const li = element("li");
    li.append(
      element("small", "", format(jour, { weekday: "short" }).replace(".", "")),
      element("b", "", jour.getDate()),
    );
    if (jour.toDateString() === jourAffiche) {
      li.className = "aujourdhui";
      li.setAttribute("aria-current", "date");
    }
    $("jours").append(li);
  }
}

// Cinq étoiles, remplies selon la note (demi-étoiles comprises)
function remplirEtoiles(zone, note) {
  zone.style.setProperty("--part", (note || 0) / 5 * 100 + "%");
}

function avis(creation) {
  const bloc = element("p", "appreciation");
  if (creation.evaluation) {
    const etoiles = element("span", "etoiles-note");
    etoiles.setAttribute("role", "img");
    etoiles.setAttribute("aria-label", "Note : " + enNote(creation.evaluation) + " sur 5");
    remplirEtoiles(etoiles, creation.evaluation);
    bloc.append(etoiles);
  }
  if (creation.coup_de_coeur) bloc.append(element("span", "badge coeur", "♥ Coup de cœur"));
  bloc.append(element("span", "badge", creation.a_deux ? "À deux" : "En solo"));
  return bloc;
}

function polaroid(creation, lien) {
  const li = element("li", "polaroid");
  const jour = enDate(creation.date);
  const modifier = element("button", "lien", "Modifier");
  const retirer = element("button", "lien", "Retirer");
  modifier.type = retirer.type = "button";
  modifier.addEventListener("click", () => commencerModification(creation));
  retirer.addEventListener("click", () => retirerCreation(creation, retirer));

  const actions = element("div", "actions");
  // Seule la personne qui l'a notée peut la changer
  if (!espace.lectureSeule && creation.user_id === espace.moi) actions.append(modifier, retirer);

  let cadre;
  if (lien) {
    const image = element("img");
    image.src = lien;
    image.alt = creation.titre;
    image.loading = "lazy";
    cadre = element("p", "photo image");
    cadre.append(image);
  } else {
    cadre = element("p", "photo", creation.note || creation.type);
  }

  li.append(
    cadre,
    element("p", "titre", creation.titre),
    element("p", "legende", creation.type + " · sem. " + numeroSemaine(jour) + " · " +
      format(jour, { day: "numeric", month: "short", year: "numeric" }) +
      (creation.user_id !== espace.proprietaire && espace.prenom(creation.user_id)
        ? " · notée par " + espace.prenom(creation.user_id) : "")),
    avis(creation),
    actions,
  );
  if (lien && creation.note) li.insertBefore(element("p", "note", creation.note), actions);
  // Le thème peut présenter la carte autrement
  document.dispatchEvent(new CustomEvent("atelier:carte", { detail: { li, creation, initiale: espace.initiale(creation.user_id) } }));
  return li;
}

async function afficherMur() {
  const pour = espace.proprietaire;
  try {
    const liste = await donnees.lister(pour);
    let liens = {};
    try {
      liens = await donnees.liensPhotos(liste.map(c => c.photo).filter(Boolean));
    } catch (erreur) {
      console.error(erreur);   // le mur s'affiche quand même, sans les photos
    }
    if (!utilisateur || espace.proprietaire !== pour) return;   // déconnexion ou autre espace entre-temps
    creations = liste;
    afficherSuivi();
    $("mur").replaceChildren(...liste.map(c => polaroid(c, liens[c.photo])));
    $("vide").hidden = liste.length > 0;
  } catch (erreur) {
    console.error(erreur);
    $("message").textContent = "Impossible de charger ton mur. Vérifie la connexion puis recharge la page.";
  }
}

// ---------- Streak et planning ----------

const ETATS = {
  validee: { signe: "✓", nom: "validée" },
  joker:   { signe: "★", nom: "protégée par le joker" },
  manquee: { signe: "✕", nom: "manquée" },
  encours: { signe: "…", nom: "en cours" },
  avenir:  { signe: "", nom: "à venir" },
};

function afficherSuivi() {
  $("suivi").hidden = !creations;
  $("planning").replaceChildren();
  if (!creations) return;

  const aujourdhui = new Date();
  const { streak, etats, jokerDisponible } = calculerStreak(creations.map(c => c.date), aujourdhui);
  const commence = enTexte(aujourdhui) >= DEBUT_SUIVI;

  $("streak").textContent = streak;
  $("streak-unite").textContent = streak > 1 ? "semaines d'affilée" : "semaine d'affilée";
  $("joker").textContent = !commence
    ? "Le suivi commence le " + format(enDate(DEBUT_SUIVI), { day: "numeric", month: "long", year: "numeric" }) + "."
    : "Joker de " + format(plusJours(lundiDe(aujourdhui), 3), { month: "long" }) + " : " +
      (jokerDisponible ? "disponible" : "utilisé");

  afficherPlanning(etats);
  document.dispatchEvent(new CustomEvent("atelier:streak", { detail: { streak } }));
}

// Les semaines d'une année, rangées par mois (celui du jeudi, comme pour le joker)
function afficherPlanning(etats) {
  const premiere = enDate(DEBUT_SUIVI).getFullYear();
  const derniere = Math.max(premiere, plusJours(lundiDe(new Date()), 3).getFullYear());
  anneeAffichee = Math.min(derniere, Math.max(premiere, anneeAffichee ?? derniere));
  $("annee").textContent = anneeAffichee;
  $("annee-avant").disabled = anneeAffichee === premiere;
  $("annee-apres").disabled = anneeAffichee === derniere;

  const mois = new Map();
  for (let lundi = enDate(DEBUT_SUIVI); ; lundi = plusJours(lundi, 7)) {
    const jeudi = plusJours(lundi, 3);
    if (jeudi.getFullYear() > anneeAffichee) break;
    if (jeudi.getFullYear() < anneeAffichee) continue;

    const nom = format(jeudi, { month: "long" });
    if (!mois.has(nom)) mois.set(nom, element("ol", "semaines"));
    const etat = etats.get(enTexte(lundi)) || "avenir";
    const libelle = "Semaine " + numeroSemaine(lundi) + ", à partir du " +
      format(lundi, { day: "numeric", month: "long" }) + " : " + ETATS[etat].nom;
    const caseSemaine = element("li", "case " + etat);
    if (enTexte(lundi) === enTexte(lundiDe(new Date()))) caseSemaine.classList.add("maintenant");
    caseSemaine.setAttribute("aria-label", libelle);
    caseSemaine.title = libelle;
    caseSemaine.append(
      element("small", "", "S" + numeroSemaine(lundi)),
      element("b", "", ETATS[etat].signe),
      element("small", "", format(lundi, { day: "numeric", month: "numeric" })),
    );
    mois.get(nom).append(caseSemaine);
  }

  for (const [nom, liste] of mois) {
    const bloc = element("div", "mois");
    bloc.append(element("h3", "", nom), liste);
    $("planning").append(bloc);
  }
}

function changerAnnee(pas) {
  anneeAffichee += pas;
  afficherSuivi();
}

function montrerVue(nom) {
  for (const vue of ["carnet", "calendrier"]) {
    $("vue-" + vue).hidden = vue !== nom;
    $("onglet-" + vue).setAttribute("aria-pressed", vue === nom);
  }
}

$("annee-avant").addEventListener("click", () => changerAnnee(-1));
$("annee-apres").addEventListener("click", () => changerAnnee(1));
$("onglet-carnet").addEventListener("click", () => montrerVue("carnet"));
$("onglet-calendrier").addEventListener("click", () => montrerVue("calendrier"));

// ---------- Formulaire ----------

const noteChoisie = () => Number(document.querySelector('input[name="evaluation"]:checked')?.value) || null;

function afficherNote() {
  const note = noteChoisie();
  remplirEtoiles($("apercu-note"), note);
  $("valeur-note").textContent = note ? enNote(note) + " sur 5" : "Pas de note";
  $("sans-note").hidden = !note;
}

// Une zone à toucher par demi-étoile, de 1 à 5 (la première étoile entière vaut 1)
for (let note = 1; note <= 5; note += 0.5) {
  const choix = element("input");
  choix.type = "radio";
  choix.name = "evaluation";
  choix.value = note;
  choix.setAttribute("aria-label", enNote(note) + " sur 5");
  choix.style.left = (note === 1 ? 0 : (note - 0.5) * 20) + "%";
  choix.style.width = (note === 1 ? 20 : 10) + "%";
  choix.addEventListener("change", afficherNote);
  $("apercu-note").after(choix);
}

$("sans-note").addEventListener("click", () => {
  document.querySelector('input[name="evaluation"]:checked').checked = false;
  afficherNote();
});

function montrerApercu(source) {
  const apercu = $("apercu");
  if (apercu.src.startsWith("blob:")) URL.revokeObjectURL(apercu.src);
  if (source) apercu.src = source;
  else apercu.removeAttribute("src");
  apercu.hidden = !source;
  $("sans-photo").hidden = !source;
}

$("photo").addEventListener("change", async () => {
  const fichier = $("photo").files[0];
  if (!fichier) return;
  const preparation = reduirePhoto(fichier);
  photoChoisie = preparation;
  photoRetiree = false;
  $("message").textContent = "";
  try {
    const reduite = await preparation;
    if (photoChoisie === preparation) montrerApercu(URL.createObjectURL(reduite));
  } catch (erreur) {
    console.error(erreur);
    if (photoChoisie !== preparation) return;
    photoChoisie = null;
    $("photo").value = "";
    montrerApercu(null);
    $("message").textContent = "Cette image ne peut pas être lue. Essaie une autre photo.";
  }
});

$("sans-photo").addEventListener("click", () => {
  photoChoisie = null;
  photoRetiree = true;
  $("photo").value = "";
  montrerApercu(null);
});

function viderFormulaire() {
  photoChoisie = null;
  photoRetiree = false;
  montrerApercu(null);
  enModification = null;
  $("formulaire").reset();
  afficherNote();
  $("date").value = enTexte(new Date());
  $("enregistrer").textContent = texteTheme("enregistrer", "Coller dans mon carnet");
  $("annuler").hidden = true;
}

function commencerModification(creation) {
  montrerVue("carnet");
  viderFormulaire();
  enModification = creation;
  // Affiche la photo actuelle, si la création en a une
  if (creation.photo) {
    donnees.liensPhotos([creation.photo]).then(liens => {
      if (enModification === creation && !photoChoisie && !photoRetiree) montrerApercu(liens[creation.photo]);
    }).catch(console.error);
  }
  for (const nom of ["date", "titre", "note"]) $(nom).value = creation[nom];
  for (const choix of document.getElementsByName("evaluation")) choix.checked = Number(choix.value) === Number(creation.evaluation);
  afficherNote();
  $("coup-de-coeur").checked = creation.coup_de_coeur;
  $(creation.a_deux ? "a-deux" : "en-solo").checked = true;
  // Un type ajouté directement dans la base reste sélectionnable
  if (!TYPES.includes(creation.type)) $("type").add(new Option(creation.type));
  $("type").value = creation.type;
  $("enregistrer").textContent = "Enregistrer les changements";
  $("annuler").hidden = false;
  $("message").textContent = "";
  $("formulaire").scrollIntoView({ behavior: moinsAnimer.matches ? "auto" : "smooth" });
}

async function retirerCreation(creation, bouton) {
  if (!confirm("Retirer « " + creation.titre + " » définitivement ?")) return;
  bouton.disabled = true;
  try {
    await donnees.supprimer(creation.id);
    if (creation.photo) await donnees.supprimerPhoto(creation.photo).catch(console.error);
    if (enModification?.id === creation.id) viderFormulaire();
    $("message").textContent = "Création retirée.";
    await afficherMur();
  } catch (erreur) {
    console.error(erreur);
    bouton.disabled = false;
    $("message").textContent = "La suppression a échoué. Réessaie.";
  }
}

$("formulaire").addEventListener("submit", async event => {
  event.preventDefault();
  const creation = {
    date: $("date").value,
    titre: $("titre").value.trim(),
    type: $("type").value,
    note: $("note").value.trim(),
    evaluation: noteChoisie(),
    coup_de_coeur: $("coup-de-coeur").checked,
    a_deux: $("a-deux").checked,
  };
  if (!creation.titre) {
    $("message").textContent = "Donne un titre à ta création.";
    return;
  }
  $("enregistrer").disabled = true;   // évite un double envoi
  $("message").textContent = "Enregistrement…";
  const ancienne = enModification;
  let envoyee = null;
  try {
    if (photoChoisie) {
      envoyee = await donnees.envoyerPhoto(await photoChoisie, utilisateur.id);
      creation.photo = envoyee;
    } else if (photoRetiree) {
      creation.photo = null;
    }
    await donnees.enregistrer(creation, ancienne?.id);
    // L'ancienne photo n'est effacée qu'une fois la nouvelle bien enregistrée
    if (ancienne?.photo && "photo" in creation) {
      await donnees.supprimerPhoto(ancienne.photo).catch(console.error);
    }
    viderFormulaire();
    $("message").textContent = texteTheme("valide", "C'est collé !");
    document.dispatchEvent(new CustomEvent("atelier:valide", { detail: { initiale: espace.initiale(utilisateur.id) } }));
    await afficherMur();
  } catch (erreur) {
    console.error(erreur);
    // Si la base a refusé, la photo envoyée ne sert à rien. En cas de coupure réseau,
    // on la garde : la création a peut-être été enregistrée.
    if (envoyee && erreur.code) await donnees.supprimerPhoto(envoyee).catch(console.error);
    // Le formulaire reste rempli : rien n'est perdu
    $("message").textContent = "L'enregistrement a échoué. Ta saisie est toujours là, réessaie.";
  }
  $("enregistrer").disabled = false;
});

$("annuler").addEventListener("click", () => {
  viderFormulaire();
  $("message").textContent = "";
});

// ---------- Connexion ----------

$("connexion").addEventListener("submit", async event => {
  event.preventDefault();
  const bouton = event.submitter;
  bouton.disabled = true;
  $("message-connexion").textContent = "Connexion…";
  try {
    await donnees.seConnecter($("email").value.trim(), $("mot-de-passe").value);
    $("connexion").reset();
    $("message-connexion").textContent = "";
  } catch (erreur) {
    console.error(erreur);
    $("message-connexion").textContent = erreur.status === 429
      ? "Trop d'essais. Patiente un peu avant de réessayer."
      : erreur.code === "invalid_credentials"
        ? "E-mail ou mot de passe incorrect."
        : "La connexion a échoué. Vérifie ta connexion internet.";
  }
  bouton.disabled = false;
});

function fermerMotDePasse() {
  $("form-mot-de-passe").reset();
  $("form-mot-de-passe").hidden = true;
  $("message-mot-de-passe").textContent = "";
}

$("changer-mot-de-passe").addEventListener("click", () => {
  const ouvrir = $("form-mot-de-passe").hidden;
  fermerMotDePasse();
  $("form-mot-de-passe").hidden = !ouvrir;
});

$("form-mot-de-passe").addEventListener("submit", async event => {
  event.preventDefault();
  const message = $("message-mot-de-passe");
  const nouveau = $("nouveau").value;
  if (nouveau !== $("confirmation").value) {
    message.textContent = "Les deux nouveaux mots de passe sont différents.";
    return;
  }
  const bouton = event.submitter;
  bouton.disabled = true;
  message.textContent = "Changement…";
  try {
    await donnees.changerMotDePasse(utilisateur.email, $("actuel").value, nouveau);
    $("form-mot-de-passe").reset();
    message.textContent = "Mot de passe changé.";
  } catch (erreur) {
    console.error(erreur);
    message.textContent =
      erreur.code === "invalid_credentials" ? "Le mot de passe actuel est incorrect." :
      erreur.code === "weak_password" ? "Ce mot de passe est trop faible. Allonge-le." :
      erreur.code === "same_password" ? "Choisis un mot de passe différent de l'actuel." :
      "Le changement a échoué. Réessaie.";
  }
  bouton.disabled = false;
});

$("deconnexion").addEventListener("click", async () => {
  try {
    await donnees.seDeconnecter();
  } catch (erreur) {
    console.error(erreur);
    $("message").textContent = "La déconnexion a échoué. Réessaie.";
  }
});

// Vide ce qui est affiché puis charge l'espace choisi. La saisie en cours est gardée.
function afficherEspace() {
  $("mur").replaceChildren();
  $("vide").hidden = true;
  creations = null;
  anneeAffichee = null;
  afficherSuivi();
  const autre = espace.lectureSeule;
  $("formulaire").hidden = autre;
  $("titre-mur").textContent = autre ? "Son mur" : "Mon mur";
  $("vide").textContent = autre ? "Rien ici pour l'instant."
    : texteTheme("vide", "Ton premier polaroïd apparaîtra ici.");
  if (utilisateur) afficherMur();
}

async function changerUtilisateur(nouveau) {
  const memePersonne = utilisateur && nouveau && utilisateur.id === nouveau.id;
  utilisateur = nouveau;
  $("connexion").hidden = !!nouveau;
  $("atelier").hidden = !nouveau;
  if (memePersonne) return;   // simple renouvellement de session : on garde la saisie

  montrerVue("carnet");
  $("message").textContent = "";
  viderFormulaire();
  fermerMotDePasse();
  await espace.ouvrir(nouveau?.id || null, afficherEspace);
  if (utilisateur?.id === nouveau?.id) afficherEspace();
}

// ---------- Démarrage ----------

$("type").replaceChildren(new Option("Choisir…", ""), ...TYPES.map(t => new Option(t)));
afficherSemaine();

donnees.surConnexion(changerUtilisateur);

// Si la page reste ouverte d'un jour à l'autre, on met la semaine à jour au retour
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && new Date().toDateString() !== jourAffiche) {
    afficherSemaine();
    afficherSuivi();
  }
});
