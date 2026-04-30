# ShareTools – Site web de prêt d’objets

## Description

ShareTools est un site web permettant aux utilisateurs de partager, prêter et emprunter des objets entre eux.

Le but est de faciliter l’échange local d’objets du quotidien (outils, matériel, etc.) entre utilisateurs, tout en offrant une expérience simple et interactive.

<img width="1846" height="889" alt="home-page" src="https://github.com/user-attachments/assets/5512bfd8-b13a-44b0-885f-27a1d25392da" />


---

## Technologies utilisées

- **Node.js** – environnement serveur
- **Express.js** – framework backend
- **SQLite** – base de données relationnelle
- **Mustache** – moteur de templates
- **Socket.io** – messagerie en temps réel
- **Multer** – gestion des images
- **bcrypt** – sécurité des mots de passe
- **HTML / CSS** – interface utilisateur

---

## Fonctionnalités

### Utilisateurs
- Inscription et connexion
- Gestion des sessions
- Rôle administrateur

### Objets
- Ajout d’objets avec image
- Description, disponibilité, dates
- Affichage dynamique

### Réservations
- Demande d’emprunt
- Acceptation / refus
- Suivi des demandes

### Messagerie
- Chat en temps réel avec Socket.io
- Historique des messages

### Carte
- Affichage de l’adresse via Google Maps (iframe)

### Administration
- Accès réservé aux administrateurs
- Gestion des utilisateurs et objets
- Suppression des données

---

## Base de données

### Tables
- `utilisateurs`
- `objets`
- `reservations`
- `emprunts`
- `messages`

### Relations
- 1 utilisateur → plusieurs objets
- 1 objet → plusieurs réservations
- 1 utilisateur → plusieurs réservations
- relation plusieurs-à-plusieurs entre utilisateurs et objets via `reservations`
- 1 utilisateur → plusieurs messages (envoyés et reçus)

---

## Installation

### Cloner le projet
```bash
git clone https://github.com/ton-repo/sharetools.git
cd sharetools



### Installer les dépendances
npm install

## Lancer le serveur
node server.js

## Accéder au site
http://localhost:5000

## Structure du projet
/public → CSS, images, uploads
/views → templates Mustache
 /server.js → routes et logique serveur
 /database.js → base de données SQLite

## Sécurité
 - mots de passe hashés avec bcrypt
 - middleware d’authentification (verifAuth)
 - middleware admin (verifAdmin) ## Améliorations possibles
 - système de notifications
 - favoris
 - système de notation
 - filtres et catégories
 - tableau de bord utilisateur
