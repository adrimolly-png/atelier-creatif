// Ce qui se passe à l'écran. L'apparence est dans style.css, Supabase dans donnees.js.

const TYPES = ["Dessin", "Peinture", "Couture", "Cuisine", "Musique", "Écriture", "Photo", "Bricolage", "Autre"];

const $ = id => document.getElementById(id);

let lundi;            // lundi de la semaine en cours
let jourAffiche;
let utilisateur = null;
let enModification = null;   // la création en cours de modification
let photoChoisie = null;     // promesse de la nouvelle photo réduite
let photoRetiree = false;

// ---------- Dates ----------

// Les dates sont placées à midi, pour éviter les pièges de l'heure d'été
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

function polaroid(creation, lien) {
  const li = element("li", "polaroid");
  const jour = enDate(creation.date);
  const modifier = element("button", "lien", "Modifier");
  const retirer = element("button", "lien", "Retirer");
  modifier.type = retirer.type = "button";
  modifier.addEventListener("click", () => commencerModification(creation));
  retirer.addEventListener("click", () => retirerCreation(creation, retirer));

  const actions = element("div", "actions");
  actions.append(modifier, retirer);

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
      format(jour, { day: "numeric", month: "short", year: "numeric" })),
    actions,
  );
  if (lien && creation.note) li.insertBefore(element("p", "note", creation.note), actions);
  return li;
}

async function afficherMur() {
  const pour = utilisateur.id;
  try {
    const creations = await donnees.lister();
    let liens = {};
    try {
      liens = await donnees.liensPhotos(creations.map(c => c.photo).filter(Boolean));
    } catch (erreur) {
      console.error(erreur);   // le mur s'affiche quand même, sans les photos
    }
    if (utilisateur?.id !== pour) return;   // déconnexion entre-temps
    $("mur").replaceChildren(...creations.map(c => polaroid(c, liens[c.photo])));
    $("vide").hidden = creations.length > 0;
  } catch (erreur) {
    console.error(erreur);
    $("message").textContent = "Impossible de charger ton mur. Vérifie la connexion puis recharge la page.";
  }
}

// ---------- Formulaire ----------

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
  $("date").value = enTexte(new Date());
  $("enregistrer").textContent = "Coller dans mon carnet";
  $("annuler").hidden = true;
}

function commencerModification(creation) {
  viderFormulaire();
  enModification = creation;
  // Affiche la photo actuelle, si la création en a une
  if (creation.photo) {
    donnees.liensPhotos([creation.photo]).then(liens => {
      if (enModification === creation && !photoChoisie && !photoRetiree) montrerApercu(liens[creation.photo]);
    }).catch(console.error);
  }
  for (const nom of ["date", "titre", "note"]) $(nom).value = creation[nom];
  // Un type ajouté directement dans la base reste sélectionnable
  if (!TYPES.includes(creation.type)) $("type").add(new Option(creation.type));
  $("type").value = creation.type;
  $("enregistrer").textContent = "Enregistrer les changements";
  $("annuler").hidden = false;
  $("message").textContent = "";
  $("formulaire").scrollIntoView({ behavior: "smooth" });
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
    $("message").textContent = "C'est collé !";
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
  $("message-connexion").textContent = "Envoi…";
  try {
    await donnees.envoyerLien($("email").value.trim());
    $("message-connexion").textContent = "Regarde tes e-mails et touche le lien.";
  } catch (erreur) {
    console.error(erreur);
    $("message-connexion").textContent = erreur.status === 429
      ? "Trop de demandes. Patiente un peu avant de réessayer."
      : "L'envoi a échoué. Vérifie l'adresse et ta connexion.";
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

function changerUtilisateur(nouveau) {
  const memePersonne = utilisateur && nouveau && utilisateur.id === nouveau.id;
  utilisateur = nouveau;
  $("connexion").hidden = !!nouveau;
  $("atelier").hidden = !nouveau;
  if (memePersonne) return;   // simple renouvellement de session : on garde la saisie

  $("mur").replaceChildren();
  $("vide").hidden = true;
  $("message").textContent = "";
  viderFormulaire();
  if (nouveau) afficherMur();
}

// ---------- Démarrage ----------

$("type").replaceChildren(new Option("Choisir…", ""), ...TYPES.map(t => new Option(t)));
afficherSemaine();

if (donnees.erreurDeLien) {
  $("message-connexion").textContent = "Ce lien n'est plus valable. Demandes-en un nouveau.";
}
donnees.surConnexion(changerUtilisateur);

// Si la page reste ouverte d'un jour à l'autre, on met la semaine à jour au retour
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && new Date().toDateString() !== jourAffiche) afficherSemaine();
});
