const sqlite3 = require("sqlite3").verbose();// Connexion à la base de données SQLite

//ouvre ou cree la bdd 
const db = new sqlite3.Database("./database.sqlite", (err) => {
  if (err) {
    console.error("Erreur de connexion à SQLite :", err);
  } else {
    console.log("Base de données initialisée !");
  }
});

db.serialize(() => {// Création des tables si elles n'existent pas déjà
  
  db.run(`
    CREATE TABLE IF NOT EXISTS utilisateurs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom TEXT,
      prenom TEXT,
      email TEXT UNIQUE,
      mot_de_passe TEXT,
      adresse TEXT,
      reputation INTEGER DEFAULT 0 
    )
  `);
  db.run("ALTER TABLE utilisateurs ADD COLUMN is_admin INTEGER DEFAULT 0", (err) => {
  if (err) {
    console.log("Colonne is_admin déjà existante ou erreur :", err.message);
  } else {
    console.log("Colonne is_admin ajoutée");
  }
});

  db.run(`
    CREATE TABLE IF NOT EXISTS objets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom TEXT,
      description TEXT,
      disponible BOOLEAN DEFAULT 1, 
      date_debut_pret DATE,
      date_fin_pret DATE,
      id_utilisateur INTEGER,
      FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(id)
    )
  `);

  db.run("ALTER TABLE objets ADD COLUMN image TEXT", (err) => {
    if (err) {
      console.log("Colonne image déjà existante ou erreur :", err.message);
    } else {
      console.log("Colonne image ajoutée avec succès.");
    }
  });
 //table pour les emprunts, avec un statut pour indiquer si l'emprunt est en attente, accepté ou refusé
  db.run(`
    CREATE TABLE IF NOT EXISTS emprunts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      id_objet INTEGER,
      id_emprunteur INTEGER,
      date_debut DATE,
      date_fin DATE,
      statut TEXT DEFAULT 'en attente',
      FOREIGN KEY (id_objet) REFERENCES objets(id),
      FOREIGN KEY (id_emprunteur) REFERENCES utilisateurs(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS reservations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      id_objet INTEGER NOT NULL,
      id_demandeur INTEGER NOT NULL,
      statut TEXT DEFAULT 'en attente',
      date_demande DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (id_objet) REFERENCES objets(id),
      FOREIGN KEY (id_demandeur) REFERENCES utilisateurs(id)
    )
  `, (err) => {
    if (err) {
      console.error("Erreur lors de la création de la table reservations :", err.message);
    } else {
      console.log("Table reservations prête");
    }
  });

  db.run(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (sender_id) REFERENCES utilisateurs(id),
      FOREIGN KEY (receiver_id) REFERENCES utilisateurs(id)
    )
  `, (err) => {
    if (err) {
      console.error("Erreur lors de la création de la table messages :", err.message);
    } else {
      console.log("Table messages prête");
    }
  });
});

module.exports = db;