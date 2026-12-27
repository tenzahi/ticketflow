import pandas as pd

e = pd.read_csv("erreurs.csv")

# Ventes attendues en 7 jours, au rythme habituel
e["ventes_7j"] = (e["ventes_moyennes"] * 7).round(1)
# Rapport : proche de 1 = cas difficile, places libres et ventes presque égales
e["rapport"] = (e["places_libres"] / e["ventes_7j"]).round(2)

fausses_alertes = e[e["predit"] == 1]   # annoncé complet, mais il reste des places
risques_oublies = e[e["predit"] == 0]   # rien annoncé, mais concert complet
limite = e[e["rapport"].between(0.7, 1.5)]
surprise = risques_oublies[risques_oublies["rapport"] > 1]

print("Nombre total d'erreurs :", len(e), "sur 500")
print("Fausses alertes (FP)   :", len(fausses_alertes))
print("Risques oubliés (FN)   :", len(risques_oublies))
print("Cas à la limite        :", len(limite), "sur", len(e))
print("FN avec plus de places que de ventes habituelles :", len(surprise), "sur", len(risques_oublies))

colonnes = ["places_libres", "ventes_moyennes", "ventes_7j", "rapport", "jours_avant", "promotion"]
print("\n--- 3 fausses alertes ---")
print(fausses_alertes[colonnes].head(3).to_string(index=False))
print("\n--- 3 risques oubliés ---")
print(risques_oublies[colonnes].head(3).to_string(index=False))