import joblib
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import confusion_matrix, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split

# 1. Lire les données
df = pd.read_csv("concerts.csv")
X = df.drop(columns="complet")   # les informations sur le concert
y = df["complet"]                # la réponse : 0 ou 1

# 2. Séparer : 75 % pour apprendre, 25 % pour tester
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.25, stratify=y, random_state=42)

# 3. Entraîner le modèle
modele = RandomForestClassifier(n_estimators=300, random_state=42)
modele.fit(X_train, y_train)

# 4. Prédire sur des concerts jamais vus
pred_modele = modele.predict(X_test)
# Règle simple : risque si places libres <= 7 jours de ventes moyennes
pred_regle = (X_test["places_libres"] <= 7 * X_test["ventes_moyennes"]).astype(int)


# 5. Mesurer et comparer
def afficher(nom, pred):
    vn, fp, fn, vp = confusion_matrix(y_test, pred).ravel()
    print(f"\n=== {nom} ===")
    print(f"Bien classés sans risque (VN) : {vn}")
    print(f"Fausses alertes (FP)          : {fp}")
    print(f"Risques oubliés (FN)          : {fn}")
    print(f"Risques bien trouvés (VP)     : {vp}")
    print(f"Précision : {precision_score(y_test, pred):.3f}")
    print(f"Rappel    : {recall_score(y_test, pred):.3f}")
    print(f"F1-score  : {f1_score(y_test, pred):.3f}")


print("Apprentissage :", len(X_train), "| Test :", len(X_test))
afficher("MODELE IA", pred_modele)
afficher("REGLE SIMPLE", pred_regle)

# 6. Garder les erreurs du modèle pour les analyser
erreurs = X_test.copy()
erreurs["reel"] = y_test
erreurs["predit"] = pred_modele
erreurs = erreurs[erreurs["reel"] != erreurs["predit"]]
erreurs.to_csv("erreurs.csv", index=False)

# 7. Enregistrer le modèle pour l'application
joblib.dump(modele, "modele.joblib")
print("\nModèle enregistré dans modele.joblib")