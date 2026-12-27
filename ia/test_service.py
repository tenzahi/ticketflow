import json
import threading
import unittest
import urllib.error
import urllib.request

import joblib

from service import DOSSIER, creer_serveur, prevoir

MODELE = joblib.load(DOSSIER / "modele.joblib")


def concert(**valeurs):
    return {"id": 1, "nom": "Tunis Rap Live", "capacite": 30, "places_libres": 5, "prix": 35, **valeurs}


class TestPrevoir(unittest.TestCase):
    def test_concert_qui_se_vend_vite(self):
        self.assertTrue(prevoir(MODELE, [concert()])[0]["bientot_complet"])

    def test_concert_qui_se_vend_lentement(self):
        c = concert(nom="Nuit du Malouf", places_libres=30)
        self.assertFalse(prevoir(MODELE, [c])[0]["bientot_complet"])

    def test_concert_deja_complet_sans_alerte(self):
        self.assertFalse(prevoir(MODELE, [concert(places_libres=0)])[0]["bientot_complet"])

    def test_concert_inconnu_sans_alerte(self):
        self.assertFalse(prevoir(MODELE, [concert(nom="Autre")])[0]["bientot_complet"])

    def test_ordre_et_liste_vide(self):
        r = prevoir(MODELE, [concert(id=7, places_libres=0), concert(id=8)])
        self.assertEqual(r, [{"id": 7, "bientot_complet": False}, {"id": 8, "bientot_complet": True}])
        self.assertEqual(prevoir(MODELE, []), [])


class TestHttp(unittest.TestCase):
    def setUp(self):
        self.serveur = creer_serveur(MODELE, port=0)
        threading.Thread(target=self.serveur.serve_forever, daemon=True).start()
        self.addCleanup(self.serveur.server_close)
        self.addCleanup(self.serveur.shutdown)

    def poster(self, corps):
        url = f"http://127.0.0.1:{self.serveur.server_port}/ia/previsions"
        return urllib.request.urlopen(urllib.request.Request(url, data=corps, method="POST"), timeout=10)

    def test_prevision(self):
        with self.poster(json.dumps([concert()]).encode()) as reponse:
            self.assertEqual(json.load(reponse), [{"id": 1, "bientot_complet": True}])

    def test_donnees_invalides(self):
        for corps in (b"pas du json", b"[{}]", b"[1]", b"3"):
            with self.subTest(corps=corps), self.assertRaises(urllib.error.HTTPError) as e:
                self.poster(corps)
            self.assertEqual(e.exception.code, 400)
            e.exception.close()


if __name__ == "__main__":
    unittest.main()
