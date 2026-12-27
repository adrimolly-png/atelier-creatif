// Tous les échanges avec Supabase passent par ce fichier.

// Si le lien magique est périmé ou déjà utilisé, Supabase le signale dans l'adresse.
// On le lit avant de créer le client, qui peut modifier l'adresse.
const erreurDeLien = new URLSearchParams(location.hash.slice(1)).get("error_description");

const client = supabase.createClient(CONFIG.url, CONFIG.cle);

const donnees = {
  erreurDeLien,

  // Appelle « action » avec l'utilisateur connecté, ou null
  surConnexion(action) {
    client.auth.onAuthStateChange((_evenement, session) => {
      // setTimeout : Supabase déconseille d'appeler sa bibliothèque depuis ce rappel
      setTimeout(() => action(session ? session.user : null), 0);
    });
  },

  async envoyerLien(email) {
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: location.origin + location.pathname },
    });
    if (error) throw error;
  },

  // « local » : ne déconnecte que cet appareil
  async seDeconnecter() {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) throw error;
  },

  async lister() {
    const { data, error } = await client
      .from("creations")
      .select("id, date, titre, type, note")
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

  async supprimer(id) {
    const { error } = await client.from("creations").delete().eq("id", id).select("id").single();
    if (error) throw error;
  },
};
