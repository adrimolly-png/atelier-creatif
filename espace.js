// Deux comptes, deux espaces : « Mon espace / Son espace ».
// Cacher les boutons n'est que du confort : ce sont les règles RLS qui protègent.
const espace = {
  moi: null,        // identifiant du compte connecté
  membres: [],      // [{ user_id, prenom }]
  autreChoisi: sessionStorage.getItem("atelier-espace") === "autre",   // gardé d'une page à l'autre

  get autre() { return this.membres.find(m => m.user_id !== this.moi)?.user_id || null; },
  get lectureSeule() { return this.autreChoisi && !!this.autre; },
  get proprietaire() { return this.lectureSeule ? this.autre : this.moi; },
  prenom(id) {
    return this.membres.find(m => m.user_id === id)?.prenom.trim() || "";
  },
  initiale(id) {
    const prenom = this.prenom(id);
    return prenom ? prenom[0].toLocaleUpperCase("fr-FR") : "A";
  },

  // « changement » est appelé quand on passe d'un espace à l'autre
  async ouvrir(idMoi, changement) {
    this.moi = idMoi;
    this.membres = [];
    this.afficher(changement);
    if (!idMoi) return;
    try {
      const membres = await donnees.membres();
      if (this.moi === idMoi && membres.some(m => m.user_id === idMoi)) this.membres = membres;
    } catch (erreur) {
      console.error(erreur);   // sans la liste, chacun reste simplement chez soi
    }
    this.afficher(changement);
  },

  afficher(changement) {
    const zone = document.getElementById("espaces");
    zone.hidden = !this.autre;
    document.documentElement.dataset.espace = this.lectureSeule ? "autre" : "moi";
    zone.replaceChildren(...[[false, "Mon espace"], [true, "Son espace"]].map(([autre, nom]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = nom;
      b.setAttribute("aria-pressed", autre === this.lectureSeule);
      b.addEventListener("click", () => {
        if (autre === this.lectureSeule) return;
        this.autreChoisi = autre;
        sessionStorage.setItem("atelier-espace", autre ? "autre" : "moi");
        this.afficher(changement);
        changement();
      });
      return b;
    }));
  },
};
