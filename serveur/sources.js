// Interroge TMDB, Google Books et Spotify. On n'appelle que ces adresses-là :
// un lien collé n'est jamais visité, on en extrait seulement l'identifiant.

export class Erreur extends Error {
  constructor(statut, message) {
    super(message);
    this.statut = statut;
  }
}

export function reglage(nom) {
  const valeur = process.env[nom];
  if (!valeur) throw new Erreur(503, "Réglage manquant dans Vercel : " + nom);
  return valeur.trim();
}

async function appeler(url, options = {}) {
  const reponse = await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
  if (!reponse.ok) {
    // L'adresse n'est pas journalisée : elle peut contenir une clé
    console.error("Source en erreur", new URL(url).hostname, reponse.status);
    throw new Erreur(502, new URL(url).hostname + " a répondu " + reponse.status + ". Tu peux remplir à la main.");
  }
  return reponse.json();
}

const resultat = (categorie, champs) => ({ categorie, titre: "", auteur: "", image: "", lien: "", detail: "", ...champs });

// ---------- Films et séries (TMDB) ----------

function tmdb(chemin, parametres = {}) {
  const url = new URL("https://api.themoviedb.org/3" + chemin);
  url.search = new URLSearchParams({ language: "fr-FR", ...parametres });
  return appeler(url.href, { headers: { Authorization: "Bearer " + reglage("TMDB_TOKEN") } });
}

function depuisTmdb(categorie, o) {
  const annee = (o.release_date || o.first_air_date || "").slice(0, 4);
  return resultat(categorie, {
    titre: o.title || o.name,
    image: o.poster_path ? "https://image.tmdb.org/t/p/w342" + o.poster_path : "",
    lien: "https://www.themoviedb.org/" + (categorie === "film" ? "movie/" : "tv/") + o.id,
    detail: annee,
    fiche: categorie + ":" + o.id,   // à compléter avec la réalisation ou la création
  });
}

async function ficheTmdb(categorie, id) {
  const o = await tmdb((categorie === "film" ? "/movie/" : "/tv/") + id,
    categorie === "film" ? { append_to_response: "credits" } : {});
  const auteurs = categorie === "film"
    ? (o.credits?.crew || []).filter(p => p.job === "Director")
    : o.created_by || [];
  const { fiche: _inutile, ...complet } = depuisTmdb(categorie, o);
  return { ...complet, auteur: auteurs.map(p => p.name).join(", ") };
}

// ---------- Livres (Google Books) ----------

function books(chemin, parametres = {}) {
  const url = new URL("https://www.googleapis.com/books/v1/volumes" + chemin);
  url.search = new URLSearchParams({ country: "FR", ...parametres, key: reglage("GOOGLE_BOOKS_KEY") });
  return appeler(url.href);
}

function depuisBooks(volume) {
  const v = volume.volumeInfo || {};
  return resultat("livre", {
    titre: v.title || "",
    auteur: (v.authors || []).join(", "),
    image: (v.imageLinks?.thumbnail || "").replace(/^http:/, "https:"),
    lien: "https://books.google.fr/books?id=" + encodeURIComponent(volume.id),
    detail: (v.publishedDate || "").slice(0, 4),
  });
}

const chercherLivres = async q => ((await books("", { q, maxResults: "6", printType: "books" })).items || []).map(depuisBooks);

// ---------- Musique (Spotify) ----------

let jeton = null;   // réutilisé tant que la fonction reste en mémoire

async function spotify(chemin) {
  if (!jeton || jeton.expire < Date.now()) {
    const identifiants = Buffer.from(reglage("SPOTIFY_CLIENT_ID") + ":" + reglage("SPOTIFY_CLIENT_SECRET")).toString("base64");
    const t = await appeler("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { Authorization: "Basic " + identifiants, "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials",
    });
    jeton = { valeur: t.access_token, expire: Date.now() + (t.expires_in - 60) * 1000 };
  }
  return appeler("https://api.spotify.com/v1" + chemin, { headers: { Authorization: "Bearer " + jeton.valeur } });
}

const NOMS = { album: "Album", artist: "Artiste", track: "Titre" };

function depuisSpotify(o) {
  const images = o.images || o.album?.images || [];
  const artistes = (o.artists || []).map(a => a.name).join(", ");
  return resultat("musique", {
    titre: o.name,
    auteur: o.type === "artist" ? o.name : artistes,
    image: (images[1] || images[0])?.url || "",
    lien: o.external_urls?.spotify || "",
    detail: NOMS[o.type] || "",
  });
}

async function chercherMusique(q) {
  // Spotify limite désormais à 10 résultats par type pour les petites applications
  const r = await spotify("/search?" + new URLSearchParams({ q, type: "album,artist,track", limit: "4", market: "FR" }));
  return [...(r.albums?.items || []), ...(r.artists?.items || []), ...(r.tracks?.items || [])]
    .filter(Boolean).map(depuisSpotify);
}

async function lienSpotify(sorte, id) {
  try {
    return depuisSpotify(await spotify("/" + sorte + "s/" + id));
  } catch (erreur) {
    // Sans clés ou sans Premium : Spotify donne quand même le titre et l'image d'un lien
    const lien = "https://open.spotify.com/" + sorte + "/" + id;
    const o = await appeler("https://open.spotify.com/oembed?url=" + encodeURIComponent(lien)).catch(() => { throw erreur; });
    return resultat("musique", { titre: o.title, image: o.thumbnail_url || "", lien, detail: NOMS[sorte] });
  }
}

// ---------- Liens collés ----------

async function depuisLien(url) {
  const hote = url.hostname.replace(/^www\./, "");
  const chemin = url.pathname;
  let m;

  if (hote === "themoviedb.org" && (m = chemin.match(/^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?(movie|tv)\/(\d+)/))) {
    return [await ficheTmdb(m[1] === "movie" ? "film" : "serie", m[2])];
  }
  if ((hote === "imdb.com" || hote === "m.imdb.com") && (m = chemin.match(/\/title\/(tt\d+)/))) {
    const r = await tmdb("/find/" + m[1], { external_source: "imdb_id" });
    if (r.movie_results?.length) return [await ficheTmdb("film", r.movie_results[0].id)];
    if (r.tv_results?.length) return [await ficheTmdb("serie", r.tv_results[0].id)];
    return [];
  }
  if (/^(books\.)?google\.[a-z.]+$/.test(hote)) {
    const id = url.searchParams.get("id") || chemin.match(/\/books\/edition\/[^/]*\/([\w-]+)/)?.[1];
    if (id && /^[\w-]+$/.test(id)) return [depuisBooks(await books("/" + id))];
  }
  // Amazon : pour un livre, le code du produit est son ISBN
  if (/^amazon\.[a-z.]+$/.test(hote) && (m = chemin.match(/\/(?:dp|gp\/product)\/(\d{9}[\dX])(?:\/|$)/))) {
    return chercherLivres("isbn:" + m[1]);
  }
  if (hote === "open.spotify.com" && (m = chemin.match(/^\/(?:intl-[a-z-]+\/)?(track|album|artist)\/([A-Za-z0-9]+)/))) {
    return [await lienSpotify(m[1], m[2])];
  }
  throw new Erreur(422, "Je ne sais pas lire ce lien. Tape plutôt le nom, ou remplis à la main.");
}

// ---------- Entrées principales ----------

export async function chercher(q, type) {
  const uri = q.match(/^spotify:(track|album|artist):([A-Za-z0-9]+)$/);
  if (uri) return [await lienSpotify(uri[1], uri[2])];
  if (/^https?:\/\//i.test(q)) {
    let url;
    try { url = new URL(q); } catch { throw new Erreur(400, "Ce lien est incomplet."); }
    return depuisLien(url);
  }
  if (type === "film" || type === "serie") {
    const r = await tmdb(type === "film" ? "/search/movie" : "/search/tv", { query: q });
    return (r.results || []).slice(0, 6).map(o => depuisTmdb(type, o));
  }
  if (type === "livre") return chercherLivres(q);
  if (type === "musique") return chercherMusique(q);
  throw new Erreur(400, "Recherche invalide.");
}

export async function fiche(reference) {
  const m = reference.match(/^(film|serie):(\d+)$/);
  if (!m) throw new Erreur(400, "Fiche inconnue.");
  return ficheTmdb(m[1], m[2]);
}
