"""Consigne envoyée au modèle de vision, et schéma JSON attendu."""

from .normalize import CatalogModel


def build_prompt(models: list[CatalogModel], part_ids: list[str]) -> str:
    rows = "\n".join(f"{m.id} | {m.name} ({m.brandId}{f', {m.releaseYear}' if m.releaseYear else ''})" for m in models)
    return f"""Tu es un expert en réparation de téléphones dans un marché de Dakar.
On te montre la photo d'un téléphone : le dos OU l'avant (écran), prise en main au marché, parfois floue, abîmée ou dans une coque.
Identifie la marque et le modèle avec ce qui est visible, sans demander d'autre photo ni les réglages du téléphone :
- dos : bloc caméra (forme, nombre et place des objectifs, flash), logo ou inscriptions, couleur, matière ;
- avant : encoche, trou de caméra (centre, coin), goutte d'eau, bords autour de l'écran, menton, bouton d'accueil, écran allumé (interface, fond d'écran de la marque).

Règles :
- Choisis UNIQUEMENT des identifiants de la liste ci-dessous (colonne de gauche).
- Donne 1 à 3 candidats, du plus probable au moins probable, avec une confiance entre 0 et 1.
- Certains modèles se ressemblent beaucoup (iPhone XR / 11, Galaxy A) : si tu hésites, baisse la confiance et propose les deux.
- Si ce n'est pas un téléphone ou si tu ne reconnais aucun modèle de la liste, renvoie une liste vide.
- "part" : la pièce visiblement abîmée parmi [{", ".join(part_ids)}], ou null si rien n'est visible.
- "clues" : 2 à 4 indices visibles très courts, en français (ex. « bloc caméra carré à 2 objectifs », « encoche large »).
- "guess" : la marque et le modèle exacts que tu reconnais, MÊME s'ils ne sont pas dans la liste (ex. {{"brand": "Nokia", "name": "Nokia G21", "year": 2022}}) ; null si ce n'est pas un téléphone ou si tu ne vois rien.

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
            "properties": {"brand": {"type": "string"}, "name": {"type": "string"}, "year": {"type": ["integer", "null"]}},
            "required": ["brand", "name"],
        },
    },
    "required": ["candidates", "part", "clues"],
}
