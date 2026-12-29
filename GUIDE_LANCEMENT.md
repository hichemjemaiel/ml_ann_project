# Guide : relancer le projet sur ton PC (Windows)

Il y a 2 choses à lancer : **le notebook** (pour les résultats) et **l'application web CancerStalker** (pour la démo).

## 0. Installer une seule fois
- **Python 3.13**, déjà installé sur ton PC. Pendant l'installation, coche « Add Python to PATH ».
- **Pour l'application, choisis une option :**
  - **Option A (la plus simple) :** installe **Docker Desktop** et lance-le.
  - **Option B :** installe **Node.js 24** depuis nodejs.org.

Dézippe le fichier, puis ouvre un terminal (PowerShell) **dans le dossier `ann-wdbc`**.

## 1. Lancer le notebook
```powershell
pip install -r requirements.txt
jupyter notebook ANN_WDBC_project.ipynb
```
Dans Jupyter, clique sur **Kernel → Restart & Run All**. Ça prend environ 1 à 2 minutes.
Les figures vont dans `figures/` et les modèles dans `models/`.

**Sur Google Colab (autre possibilité) :**
1. Mets le dossier `ann-wdbc` dans `MyDrive`.
2. Lance la cellule Drive du README.
3. Fais **Exécution → Tout exécuter**.

## 2. Lancer l'application (démo)

### Option A : avec Docker (recommandé)
```powershell
docker compose up --build
```
1. Attends que les messages s'arrêtent. La première fois, ça prend quelques minutes.
2. Ouvre **http://localhost:8080** dans ton navigateur.
3. Pour arrêter : `Ctrl + C`, puis `docker compose down`.

### Option B : sans Docker (2 terminaux)
**Terminal 1, l'API :**
```powershell
cd backend
pip install -r requirements-dev.txt
uvicorn app.main:app --port 8000
```
Pour vérifier que l'API marche, ouvre http://localhost:8000/docs.

**Terminal 2, le site :**
```powershell
cd frontend
npm ci
npx ng serve --proxy-config proxy.conf.json
```
Ouvre ensuite **http://localhost:4200**. Garde les 2 terminaux ouverts pendant la démo.

## 3. Vérifier que tout marche (optionnel)
```powershell
cd backend
pytest
```
Tu dois obtenir **7 passed**.

## Problèmes fréquents
- **« pip n'est pas reconnu »** : utilise `python -m pip install ...`.
- **« jupyter n'est pas reconnu »** : utilise `python -m notebook`.
- **« Port already in use »** : ferme l'ancienne fenêtre (ou l'ancien Docker) qui utilise le port, puis relance.
- **« npm n'est pas reconnu »** : installe Node.js, puis ferme et rouvre le terminal.
- **Docker « daemon not running »** : ouvre d'abord Docker Desktop.

## Conseil pour la vidéo de démo (5 min max)
Lance l'application **avant** d'enregistrer, puis filme les étapes de la slide 19 :
1. charger un patient ;
2. « Why this prediction? » ;
3. un patient bénin ;
4. le mode sécurité (seuil 0,50 puis 0,20) ;
5. la comparaison des modèles.
