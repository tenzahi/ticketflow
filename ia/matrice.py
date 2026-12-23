import matplotlib.pyplot as plt
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import ConfusionMatrixDisplay, confusion_matrix
from sklearn.model_selection import train_test_split

# 1. Mêmes données, même séparation et même modèle que entrainer_modele.py
df = pd.read_csv("concerts.csv")
X = df.drop(columns="complet")
y = df["complet"]
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.25, stratify=y, random_state=42)
modele = RandomForestClassifier(n_estimators=300, random_state=42)
modele.fit(X_train, y_train)

# 2. Calculer la matrice (1 = complet, 0 = pas complet)
matrice = confusion_matrix(y_test, modele.predict(X_test), labels=[1, 0])
print(matrice)

# 3. Dessiner la matrice
fig, ax = plt.subplots(figsize=(6, 5))
affichage = ConfusionMatrixDisplay(matrice, display_labels=["Complet", "Pas complet"])
affichage.plot(ax=ax, cmap="Blues", colorbar=False)

# 4. Ajouter TP, FN, FP, TN devant les nombres
noms = [["TP", "FN"], ["FP", "TN"]]
for i in range(2):
    for j in range(2):
        affichage.text_[i, j].set_text(f"{noms[i][j]}\n{matrice[i, j]}")
        affichage.text_[i, j].set_fontsize(22)

ax.set_title(f"Matrice de confusion ({len(y_test)} concerts de test)", fontsize=14)
ax.set_xlabel("Prévu par le modèle", fontsize=13)
ax.set_ylabel("Réalité", fontsize=13)
ax.tick_params(labelsize=12)
plt.tight_layout()

# 5. Enregistrer l'image puis l'afficher
plt.savefig("matrice_confusion.png", dpi=200)
print("Image enregistrée : matrice_confusion.png")
plt.show()