import numpy as np
import pandas as pd

rng = np.random.default_rng(42)   # 42 : on obtient toujours les mêmes données
N = 2000                          # nombre d'exemples

capacite = rng.choice([30, 50, 100, 200, 300], N)
places_libres = np.maximum(1, (capacite * rng.uniform(0.02, 1, N)).astype(int))
ventes_moyennes = np.round(capacite * rng.uniform(0.005, 0.08, N), 1)
jours_avant = rng.integers(1, 61, N)
prix = rng.choice([35, 50, 65, 70, 90, 120], N)
promotion = rng.choice([0, 1], N, p=[0.75, 0.25])

# Ventes simulées pour les 7 prochains jours (moins si le concert est avant)
jours = np.minimum(7, jours_avant)
rythme = ventes_moyennes * np.where(promotion == 1, 1.5, 1.0)      # promotion : +50 %
rythme = rythme * np.where(jours_avant <= 14, 1.4, 1.0)            # concert proche : +40 %
rythme = rythme * np.where(prix >= 90, 0.8, 1.0)                   # billet cher : -20 %
rythme = rythme * rng.lognormal(0, 0.25, N)                        # part de hasard
ventes_7j = rng.poisson(rythme * jours)

# Réponse à prédire : 1 = complet dans les 7 jours, 0 = pas de risque
complet = (ventes_7j >= places_libres).astype(int)

df = pd.DataFrame({
    "capacite": capacite,
    "places_libres": places_libres,
    "ventes_moyennes": ventes_moyennes,
    "jours_avant": jours_avant,
    "prix": prix,
    "promotion": promotion,
    "complet": complet,
})
df.to_csv("concerts.csv", index=False)

print(df.head())
print("Nombre d'exemples :", len(df))
print(df["complet"].value_counts())