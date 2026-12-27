// Échanges de la page « À découvrir » : Supabase et la fonction de recherche.

const decouvertes = {
  async categories(proprietaire) {
    const { data, error } = await client.from("categories").select("id, nom").eq("user_id", proprietaire).order("nom");
    if (error) throw error;
    return data;
  },

  async creerCategorie(nom) {
    const { data, error } = await client.from("categories").insert({ nom }).select("id, nom").single();
    if (error) throw error;
    return data;
  },

  async supprimerCategorie(id) {
    const { error } = await client.from("categories").delete().eq("id", id).select("id").single();
    if (error) throw error;
  },

  async lister(proprietaire) {
    const { data, error } = await client
      .from("decouvertes")
      .select("id, categorie, categorie_id, titre, auteur, image_url, lien, statut")
      .eq("user_id", proprietaire)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },

  async enregistrer(element, id) {
    const table = client.from("decouvertes");
    const requete = id ? table.update(element).eq("id", id) : table.insert(element);
    const { error } = await requete.select("id").single();
    if (error) throw error;
  },

  async supprimer(id) {
    const { error } = await client.from("decouvertes").delete().eq("id", id).select("id").single();
    if (error) throw error;
  },

  // Appelle la fonction Vercel avec le jeton du compte connecté
  async chercher(parametres, signal) {
    const { data } = await client.auth.getSession();
    const reponse = await fetch("api/recherche?" + new URLSearchParams(parametres), {
      headers: { Authorization: "Bearer " + (data.session?.access_token || "") },
      signal,
    });
    const corps = await reponse.json().catch(() => null);
    if (!corps) throw new Error("La recherche ne marche que sur l'adresse Vercel du site.");
    if (!reponse.ok) throw new Error(corps.erreur);
    return corps.resultats;
  },
};
