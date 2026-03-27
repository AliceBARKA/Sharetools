const sqlite3 = require("sqlite3").verbose();

const db = new sqlite3.Database("./database.sqlite", (err) => {
    if (err) {
        console.error("Erreur de connexion à SQLite :", err);
    } else {
        console.log("Base de données initialisée !");
    }
});

db.serialize(() => {
    //  Drop uniquement la table reservations
    db.run(`DROP TABLE IF EXISTS reservations`, (err) => {
        if (err) {
            console.error("Erreur lors de la suppression de la table reservations :", err);
        } else {
            console.log("Table reservations supprimée.");
        }
    });

    // Recréation propre de la table reservations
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
            console.error("Erreur lors de la création de la table reservations :", err);
        } else {
            console.log("Table reservations créée avec succès !");
        }

        // ✅ Fin propre du script
        db.close(() => {
            console.log("✅ Script terminé et base fermée.");
        });
    });
});
