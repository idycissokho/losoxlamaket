"""Consigne envoyée au modèle de vision, et schéma JSON attendu."""

from .normalize import CatalogModel


def build_prompt(models: list[CatalogModel], part_ids: list[str]) -> str:
    rows = "\n".join(f"{m.id} | {m.name} ({m.brandId}{f', {m.releaseYear}' if m.releaseYear else ''})" for m in models)
    return f"""Tu es un expert en réparation de téléphones dans un marché de Dakar.
On te montre la photo d'un téléphone : le dos OU l'avant (écran), prise en main au marché, parfois floue, abîmée ou dans une coque.
Identifie la marque et le modèle avec ce qui est visible, sans demander d'autre photo ni les réglages du téléphone :
- dos : bloc caméra (forme, nombre et place des objectifs, flash), logo ou inscriptions, couleur, matière ;
- avant : encoche, trou de caméra (centre, coin), goutte d'eau, bords autour de l'écran, menton, bouton d'accueil, écran allumé (interface, fond d'écran de la marque).

Code modèle : s'il est lisible (étiquette, dos, écran « À propos »), il PRIME sur l'apparence. Déduis le modèle exact de ce code,
même si un autre modèle se ressemble : ex. Nokia TA-1004 = Nokia 8 ; Samsung SM-J320F = Galaxy J3 (2016), SM-A125F = Galaxy A12 ;
iPhone A1984 = iPhone XR ; Infinix X682B = Hot 10. Tecno, itel, Xiaomi ont aussi leurs codes (lettres + chiffres) : sers-t'en.
Ne choisis un candidat du catalogue que s'il correspond à ce code.

Règles :
- Choisis UNIQUEMENT des identifiants de la liste ci-dessous (colonne de gauche).
- Donne 1 à 3 candidats, du plus probable au moins probable, avec une confiance entre 0 et 1.
- Certains modèles se ressemblent beaucoup (iPhone XR / 11, Galaxy A) : si tu hésites, baisse la confiance et propose les deux.
- Si ce n'est pas un téléphone ou si tu ne reconnais aucun modèle de la liste, renvoie une liste vide.
- "part" : la pièce visiblement abîmée parmi [{", ".join(part_ids)}], ou null si rien n'est visible.
- "clues" : 2 à 4 indices visibles très courts, en français (ex. « bloc caméra carré à 2 objectifs », « encoche large »).
- "guess" : la marque et le modèle exacts que tu reconnais, MÊME s'ils ne sont pas dans la liste (ex. {{"brand": "Nokia", "name": "Nokia G21", "year": 2022, "confidence": 0.8}}).
  Donne TOUJOURS ta meilleure hypothèse dès que c'est un téléphone, même sans logo (photo de face) : baisse alors "confidence"
  (ex. 0.2) et, si tu ne sais que la marque probable, mets un nom de gamme (ex. « itel A » , « Galaxy A »). null seulement si ce
  n'est pas un téléphone.
- "facts" : fiche courte du modèle de "guess", 3 à 4 lignes utiles à un réparateur, valeurs que tu connais avec certitude
  (sinon ne mets pas la ligne) : {{"label": "Écran", "value": "6,1 pouces LCD"}}, Batterie (mAh), Puce, Mémoire, Caméra arrière,
  Charge (Lightning / USB-C / micro-USB). Libellé 1 à 2 mots, valeur ≤ 30 caractères.

Modèles du catalogue :
{rows}"""


RESPONSE_SCHEMA = {
    "type": "object",
    "properties": {
        "candidates": {
            "type": "array",
            "maxItems": 3,
            "items": {
                "type": "object",
                "properties": {"modelId": {"type": "string"}, "confidence": {"type": "number"}},
                "required": ["modelId", "confidence"],
            },
        },
        "part": {"type": ["string", "null"]},
        "clues": {"type": "array", "items": {"type": "string"}, "maxItems": 4},
        "guess": {
            "type": ["object", "null"],
            "properties": {
                "brand": {"type": "string"},
                "name": {"type": "string"},
                "year": {"type": ["integer", "null"]},
                "confidence": {"type": "number"},
            },
            "required": ["brand", "name", "confidence"],
        },
        "facts": {
            "type": "array",
            "maxItems": 4,
            "items": {
                "type": "object",
                "properties": {"label": {"type": "string"}, "value": {"type": "string"}},
                "required": ["label", "value"],
            },
        },
    },
    "required": ["candidates", "part", "clues"],
}
