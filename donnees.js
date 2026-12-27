// Tous les échanges avec Supabase passent par ce fichier.

const client = supabase.createClient(CONFIG.url, CONFIG.cle);

// Les liens vers les photos privées sont temporaires. On les garde en mémoire pour
// les réutiliser : le navigateur ne retélécharge alors pas les mêmes images.
const LIENS = "atelier-liens-photos";
const DUREE = 7 * 24 * 3600;   // secondes

function liensGardes() {
  try {
    return JSON.parse(localStorage.getItem(LIENS)) || {};
  } catch {
    return {};
  }
}

function garderLiens(liens) {
  try {
    localStorage.setItem(LIENS, JSON.stringify(liens));
  } catch {
    // mémoire bloquée : les photos seront simplement retéléchargées
  }
}

const donnees = {
  // Appelle « action » avec l'utilisateur connecté, ou null
  surConnexion(action) {
    client.auth.onAuthStateChange((_evenement, session) => {
      // setTimeout : Supabase déconseille d'appeler sa bibliothèque depuis ce rappel
      setTimeout(() => action(session ? session.user : null), 0);
    });
  },

  async seConnecter(email, motDePasse) {
    const { error } = await client.auth.signInWithPassword({ email, password: motDePasse });
    if (error) throw error;
  },

  // On revérifie le mot de passe actuel avant d'en mettre un nouveau
  async changerMotDePasse(email, actuel, nouveau) {
    await this.seConnecter(email, actuel);
    const { error } = await client.auth.updateUser({ password: nouveau });
    if (error) throw error;
  },

  async membres() {
    const { data, error } = await client.from("membres").select("user_id, prenom");
    if (error) throw error;
    return data;
  },

  // « local » : ne déconnecte que cet appareil
  async seDeconnecter() {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) throw error;
    garderLiens({});
  },

  // Ses créations, plus celles faites à deux par l'autre : elles comptent pour les deux
  async lister(proprietaire) {
    const { data, error } = await client
      .from("creations")
      .select("id, date, titre, type, note, photo, evaluation, coup_de_coeur, a_deux, user_id")
      .or("user_id.eq." + proprietaire + ",a_deux.is.true")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },

  // Sans « id » : nouvelle création. Avec « id » : modification.
  async enregistrer(creation, id) {
    const table = client.from("creations");
    const requete = id ? table.update(creation).eq("id", id) : table.insert(creation);
    const { error } = await requete.select("id").single();
    if (error) throw error;
  },

  // Envoie une photo dans le dossier de l'utilisateur et renvoie son chemin
  async envoyerPhoto(fichier, idUtilisateur) {
    const chemin = idUtilisateur + "/" + crypto.randomUUID() + ".jpg";
    const { error } = await client.storage.from("photos")
      .upload(chemin, fichier, { contentType: "image/jpeg", cacheControl: "31536000" });
    if (error) throw error;
    return chemin;
  },

  async supprimerPhoto(chemin) {
    const { error } = await client.storage.from("photos").remove([chemin]);
    if (error) throw error;
  },

  // Renvoie { chemin: lien } pour afficher les photos
  async liensPhotos(chemins) {
    const gardes = liensGardes();
    const bientot = Date.now() + 3600 * 1000;
    const manquants = chemins.filter(c => !(gardes[c]?.expire > bientot));
    if (manquants.length) {
      const { data, error } = await client.storage.from("photos").createSignedUrls(manquants, DUREE);
      if (error) throw error;
      for (const lien of data) {
        if (lien.signedUrl) gardes[lien.path] = { url: lien.signedUrl, expire: Date.now() + DUREE * 1000 };
      }
    }
    garderLiens(Object.fromEntries(Object.entries(gardes).filter(([, lien]) => lien.expire > Date.now())));
    return Object.fromEntries(chemins.filter(c => gardes[c]).map(c => [c, gardes[c].url]));
  },

  async supprimer(id) {
    const { error } = await client.from("creations").delete().eq("id", id).select("id").single();
    if (error) throw error;
  },
};
