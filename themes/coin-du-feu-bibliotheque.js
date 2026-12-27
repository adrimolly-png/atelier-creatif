// « Coin du feu », page « À découvrir » : une bibliothèque, couvertures de face.
(() => {
  const theme = THEMES["coin-du-feu"];
  const demarrerCommun = theme.demarrer;
  const COLONNES = 3;

  const el = (balise, classe, texte) => {
    const e = document.createElement(balise);
    if (classe) e.className = classe;
    if (texte !== undefined) e.textContent = texte;
    return e;
  };

  let ouverte = null;   // id de la fiche ouverte, pour la rouvrir si la liste est redessinée

  // Sans image : une couverture toilée avec le titre
  function reliure(element) {
    const couleur = [...(element.categorie_id || element.categorie)].reduce((n, c) => n + c.charCodeAt(0), 0) % 4;
    return el("span", "reliure r" + couleur, element.titre);
  }

  function surEtagere({ detail: { li, element } }) {
    const contenu = [...li.childNodes];
    const image = li.querySelector(":scope > img");

    const couverture = el("button", "couverture");
    couverture.type = "button";
    couverture.setAttribute("aria-haspopup", "dialog");
    couverture.setAttribute("aria-label", element.titre +
      (element.statut === "decouvert" ? ", découvert" : ", à découvrir") + ". Ouvrir la fiche");
    const objet = el("span", "objet");
    couverture.append(objet);
    if (image) {
      const miniature = image.cloneNode();
      miniature.addEventListener("error", () => miniature.replaceWith(reliure(element)));
      objet.append(miniature);
    } else {
      objet.append(reliure(element));
    }
    if (element.statut === "decouvert") objet.append(el("span", "marque", "✓"));

    const fiche = el("dialog", "detail");
    fiche.setAttribute("aria-label", element.titre);
    const fermer = el("button", "lien fermer", "Fermer");
    fermer.type = "button";
    fiche.append(fermer, ...contenu);

    const ouvrir = () => { ouverte = element.id; fiche.showModal(); };
    couverture.addEventListener("click", ouvrir);
    fermer.addEventListener("click", () => fiche.close());
    fiche.addEventListener("close", () => { if (fiche.isConnected) ouverte = null; });
    fiche.addEventListener("click", event => { if (event.target === fiche) fiche.close(); });
    // « Modifier » : on ferme avant que la page ne défile vers le formulaire
    fiche.addEventListener("click", event => { if (event.target.textContent === "Modifier") fiche.close(); }, true);

    li.classList.add("sur-etagere");
    li.append(couverture, el("span", "planche"), el("p", "etiquette", element.titre), fiche);
    if (element.id === ouverte) queueMicrotask(() => fiche.isConnected && ouvrir());
  }

  // Complète la dernière étagère avec des places vides
  function completer() {
    const liste = document.getElementById("liste");
    const n = liste.children.length;
    const manque = n ? (COLONNES - n % COLONNES) % COLONNES : COLONNES;
    for (let i = 0; i < manque; i++) {
      const place = el("li", "sur-etagere libre");
      place.setAttribute("aria-hidden", "true");
      place.append(el("span", "couverture"), el("span", "planche"), el("p", "etiquette"));
      liste.append(place);
    }
  }

  theme.demarrer = () => {
    demarrerCommun();
    const liste = document.getElementById("liste");
    if (!liste) return;
    document.addEventListener("atelier:fiche", surEtagere);
    document.addEventListener("atelier:liste", completer);

    // Les étagères passent en premier ; ce raccourci mène au formulaire
    const raccourci = el("button", "raccourci", "+ Ajouter");
    raccourci.type = "button";
    raccourci.addEventListener("click", () => {
      document.getElementById("formulaire").scrollIntoView({ behavior: moinsAnimer.matches ? "auto" : "smooth" });
    });
    document.getElementById("contenu").prepend(raccourci);
  };
})();
