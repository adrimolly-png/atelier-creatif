// « Coin du feu » : décor, enveloppes, sceau et flamme du streak.
(() => {
  const theme = THEMES["coin-du-feu"];
  theme.textes = {
    enregistrer: "Sceller dans mon carnet",
    valide: "C'est scellé !",
    vide: "Ta première enveloppe t'attend ici.",
  };

  const el = (classe, texte) => {
    const e = document.createElement("span");
    e.className = classe;
    if (texte !== undefined) e.textContent = texte;
    return e;
  };

  // [gauche %, haut %, profondeur 1 (loin) à 3 (près)]
  const BOUGIES = [
    // en haut, au-dessus du titre
    [6, 5, 3], [88, 3, 3], [24, 1, 1], [71, 1.5, 2], [39, 3, 1], [58, 2, 1], [14, 0, 2],
    [32, 0, 2], [49, 0, 1], [64, 5, 1], [79, 6, 1], [18, 7, 1], [97, 0, 2],
    // sur les côtés
    [2, 17, 1], [95, 14, 2], [95, 22, 1], [2, 30, 2], [5, 43, 1], [93, 48, 2], [2, 52, 3], [4, 62, 1],
    [95, 63, 3], [97, 72, 1], [3, 80, 2], [94, 86, 1],
    // plus au centre : on les aperçoit entre les panneaux
    [20, 27, 1], [76, 25, 2], [47, 30, 1], [33, 42, 2], [66, 46, 1], [52, 57, 2], [18, 64, 1],
    [81, 68, 2], [39, 76, 1], [63, 83, 2], [27, 90, 1],
  ];

  function decor() {
    const fond = document.createElement("div");
    fond.className = "decor";
    fond.setAttribute("aria-hidden", "true");
    fond.append(el("etoiles"), el("salle"));
    BOUGIES.forEach(([x, y, p], i) => {
      const bougie = el("bougie p" + p);
      bougie.style.left = x + "%";
      bougie.style.top = y + "%";
      // Décalages différents pour que rien ne bouge à l'unisson
      bougie.style.setProperty("--retard", -(i * 1.37) % 7 + "s");
      bougie.append(el("halo"), el("meche"), el("cire"));
      fond.append(bougie);
    });
    fond.append(el("lueur"));
    document.body.prepend(fond);
  }

  // ---------- Les créations deviennent des enveloppes ----------

  function brancher() {
    const ouvertes = new Set();   // restent ouvertes quand le mur est redessiné

    document.addEventListener("atelier:carte", ({ detail: { li, creation, initiale } }) => {
      const lettre = document.createElement("div");
      lettre.className = "lettre";
      lettre.append(...li.childNodes);

      const enveloppe = document.createElement("button");
      enveloppe.type = "button";
      enveloppe.className = "enveloppe";
      const date = new Date(creation.date + "T12:00:00")
        .toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
      enveloppe.append(el("rabat"), el("sceau", initiale), el("adresse", creation.titre), el("cachet", date));
      if (creation.coup_de_coeur) enveloppe.append(el("coeur-pli", "♥"));

      const regler = ouverte => {
        li.classList.toggle("ouverte", ouverte);
        lettre.hidden = !ouverte;
        enveloppe.setAttribute("aria-expanded", ouverte);
      };
      regler(ouvertes.has(creation.id));
      enveloppe.addEventListener("click", () => {
        const ouvrir = !ouvertes.has(creation.id);
        ouvrir ? ouvertes.add(creation.id) : ouvertes.delete(creation.id);
        regler(ouvrir);
      });

      li.classList.add("pli");
      li.append(enveloppe, lettre);
    });

    // ---------- Un sceau se pose à la validation ----------

    document.addEventListener("atelier:valide", ({ detail: { initiale } }) => {
      if (moinsAnimer.matches) return;
      const scene = el("tampon");
      scene.setAttribute("aria-hidden", "true");
      scene.append(el("sceau", initiale));
      for (let i = 0; i < 12; i++) {
        const etincelle = el("etincelle");
        const angle = (i / 12) * 2 * Math.PI;
        const distance = 75 + (i % 3) * 22;
        etincelle.style.setProperty("--x", Math.cos(angle) * distance + "px");
        etincelle.style.setProperty("--y", Math.sin(angle) * distance + "px");
        scene.append(etincelle);
      }
      document.body.append(scene);
      setTimeout(() => scene.remove(), 1700);
    });

    // ---------- La flamme du streak grandit ----------

    document.addEventListener("atelier:streak", ({ detail: { streak } }) => {
      const flamme = document.querySelector(".flamme-streak");
      if (!flamme) return;
      // de la braise (0 semaine) à la grande flamme (30 semaines et plus)
      const force = streak === 0 ? 0.35 : 0.55 + Math.min(streak, 30) / 30 * 0.75;
      requestAnimationFrame(() => flamme.style.setProperty("--force", force));
    });
  }

  // Appelé seulement quand ce thème est actif
  theme.demarrer = () => {
    brancher();
    decor();
    const flamme = el("flamme-streak");
    flamme.setAttribute("aria-hidden", "true");
    flamme.append(el("feu"));
    document.querySelector(".compteur")?.before(flamme);
    if (!document.getElementById("mur")) return;   // la suite ne concerne que l'accueil
    document.getElementById("vide").textContent = theme.textes.vide;
    document.getElementById("enregistrer").textContent = theme.textes.enregistrer;
  };
})();
