// Réduit une photo sur le téléphone, avant tout envoi.
// Redessiner l'image retire aussi les informations cachées (dont le lieu de prise de vue).
const COTE_MAX = 1600;   // pixels, pour le plus grand côté

async function reduirePhoto(fichier) {
  const adresse = URL.createObjectURL(fichier);
  try {
    const image = new Image();
    image.src = adresse;
    await image.decode();
    const echelle = Math.min(1, COTE_MAX / Math.max(image.naturalWidth, image.naturalHeight));
    const toile = document.createElement("canvas");
    toile.width = Math.round(image.naturalWidth * echelle);
    toile.height = Math.round(image.naturalHeight * echelle);
    const dessin = toile.getContext("2d");
    dessin.fillStyle = "#fff";   // le JPEG ne gère pas la transparence
    dessin.fillRect(0, 0, toile.width, toile.height);
    dessin.drawImage(image, 0, 0, toile.width, toile.height);
    const reduite = await new Promise(ok => toile.toBlob(ok, "image/jpeg", 0.8));
    if (!reduite) throw new Error("Conversion impossible");
    return reduite;
  } finally {
    URL.revokeObjectURL(adresse);
  }
}
