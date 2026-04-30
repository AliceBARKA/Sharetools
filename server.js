const http = require("http");
const{ Server } = require("socket.io"); // Import de Socket.io pour le chat en temps réel
const express         = require("express");// Framework web pour gérer les routes et les vues
const mustacheExpress = require("mustache-express");//template gerer par html
const sqlite3         = require("sqlite3").verbose();//pour interagir avec BDD sqlite
const bodyParser      = require("body-parser");//transform les données du formulaire en objet JS
const dotenv          = require("dotenv");//sauvegarde les variables d'environnement (comme le port) dans un fichier .env
const bcrypt          = require("bcrypt");//pour hasher les mots de passe des utilisateurs
const session         = require("express-session");//gestion des sessions user
const multer = require("multer");//gestion des fichiers uploadés (images des objets)
const path = require("path");
const fs = require("fs");//sauvegarde les fichiers uploadés dans le dossier public/uploads
const db = require("./database");//sauvegarde de la connexion à la BDD

// Configuration de Multer pour le stockage des images uploadées
const uploadPath = path.join(__dirname, "public", "uploads");


if (!fs.existsSync(uploadPath)) {
  fs.mkdirSync(uploadPath, { recursive: true });
}

console.log("UPLOAD PATH =", uploadPath);
console.log("DOSSIER EXISTE =", fs.existsSync(uploadPath));

// Configuration de Multer pour le stockage des images uploadées
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  }
});

const upload = multer({ storage });

dotenv.config();
const app  = express();
const PORT = process.env.PORT || 5000;

 
// Configuration de Mustache comme moteur de template
app.engine("mustache", mustacheExpress());
// Indique à Express d'utiliser Mustache pour les vues et où les trouver
app.set("view engine", "mustache");
app.set("views", __dirname + "/views");


//pour pouvoir lire les données envoyées par les formulaires (req.body)
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static("public"));
const sessionMiddleware = session({
  secret:"secret-key",
  resave: false,
  saveUninitialized: false
});
// Permet à Express et Socket.io de partager la même session utilisateur
app.use(sessionMiddleware);

const server = http.createServer(app);// Création du serveur HTTP pour Socket.io
const io = new Server(server);

io.engine.use(sessionMiddleware);

// Fonction utilitaire pour générer un nom de room unique pour deux utilisateurs
function getRoomName(userA, userB) {
  const ids = [Number(userA), Number(userB)].sort((a, b) => a - b);
  return `chat_${ids[0]}_${ids[1]}`;
}

// Ce middleware protège les routes qui nécessitent une connexion (comme voir ses objets).
function verifAuth(req, res, next) {
  if (!req.session.user) return res.redirect("/connexion");
  next();
}
function verifAdmin(req, res, next) {
  if (!req.session.user) {
    return res.redirect("/connexion");
  }

  if (req.session.user.is_admin !== 1) {
    return res.status(403).send("Accès réservé à l'administrateur.");
  }

  next();
}

// Affiche les objets disponibles (sauf ceux du user connecté)
//la route de la page d'accueil 
app.get("/", (req, res) => {
  
    const user = req.session.user;
  
    let query = "SELECT * FROM objets WHERE disponible = 1";
    let params = [];
  
    if (user) {
      query += " AND id_utilisateur != ?";
      params.push(user.id);
    }
  
    db.all(query, params, (err, objets) => {
      if (err) return res.status(500).send("Erreur lors de la récupération des objets");
  
      const objetsAvecProprio = objets.map(objet => ({
        ...objet,
        isOwner: user && user.id === objet.id_utilisateur
      }));
  
      res.render("index", { objets: objetsAvecProprio, user });
    });
  });

// Détail d'un objet
app.get("/objets/:id", verifAuth, (req, res) => {
  const objetId = parseInt(req.params.id);
  const userId  = req.session.user.id;

  if (isNaN(objetId)) return res.status(400).send("ID d'objet invalide.");

  db.get("SELECT * FROM objets WHERE id = ?", [objetId], (err, objet) => {
    if (err) return res.status(500).send("Erreur lors de la récupération de l'objet.");
    if (!objet) return res.status(404).send("Objet non trouvé.");

    const estProprietaire = (objet.id_utilisateur === userId);
    const message = req.session.flash;
    req.session.flash = null;
    
    //si le user est le proprio on afiche en plus mod et supp
    res.render("objet-detail", {
      objet,
      user: req.session.user,
      estProprietaire,
      message,
      ownerId: objet.id_utilisateur
    });
  });
});

// Suppression 
app.post("/objets/supprimer/:id", verifAuth, (req, res) => {
  const objetId = req.params.id;
  const userId  = req.session.user.id;
// Vérifie que l'objet existe et appartient à l'utilisateur
  db.get("SELECT * FROM objets WHERE id = ?", [objetId], (err, objet) => {
    if (err) return res.status(500).send("Erreur lors de la suppression.");
    if (!objet) return res.status(404).send("Objet non trouvé.");
    if (objet.id_utilisateur !== userId) return res.status(403).send("Non autorisé.");
    // Supprime l'objet de la base de données
    db.run("DELETE FROM objets WHERE id = ?", [objetId], (err) => {
      if (err) return res.status(500).send("Erreur lors de la suppression.");
      res.redirect("/");// Redirige vers la page d'accueil après suppression
    });
  });
});

// Inscription
app.get("/inscription", (req, res) => {
  res.render("inscription");
});

app.post("/inscription", (req, res) => {
  const { nom, email, mot_de_passe } = req.body;// Recup des données du formulaire
   // Vérifie que l'email n'est pas déjà utilisé
  db.get("SELECT * FROM utilisateurs WHERE email = ?", [email], (err, user) => {
    if (user) return res.status(400).send("Cet email est déjà utilisé !");
    // Hash le mot de passe avant de le stocker dans bdd
    bcrypt.hash(mot_de_passe, 10, (err, hash) => {
      if (err) return res.status(500).send("Erreur de hachage.");
     //enregistre user dans bdd 
      db.run(
        "INSERT INTO utilisateurs (nom, email, mot_de_passe) VALUES (?, ?, ?)",
        [nom, email, hash],
        (err) => {
          if (err) return res.status(500).send("Erreur d'inscription.");
          res.redirect("/connexion");
        }
      );
    });
  });
});

// Connexion
app.get("/connexion", (req, res) => {
  res.render("connexion");
});

app.post("/connexion", (req, res) => {
  const { email, mot_de_passe } = req.body;

  db.get("SELECT * FROM utilisateurs WHERE email = ?", [email], (err, user) => {
    if (!user) return res.status(400).send("Email ou mot de passe incorrect !");
    
    bcrypt.compare(mot_de_passe, user.mot_de_passe, (err, result) => {//compare le mot de passe entré avec le hash en bdd
      if (!result) return res.status(400).send("Email ou mot de passe incorrect !");
      req.session.user = user;
      console.log("Utilisateur connecté :", req.session.user);
      res.redirect("/");
    });
  });
});
app.get("/admin", verifAdmin, (req, res) => {
  db.all("SELECT * FROM utilisateurs", [], (err, utilisateurs) => {
    if (err) return res.status(500).send("Erreur chargement utilisateurs.");

    db.all("SELECT * FROM objets", [], (err, objets) => {
      if (err) return res.status(500).send("Erreur chargement objets.");

      db.all(`
        SELECT r.*, o.nom AS nom_objet, u.nom AS nom_demandeur
        FROM reservations r
        JOIN objets o ON r.id_objet = o.id
        JOIN utilisateurs u ON r.id_demandeur = u.id
        ORDER BY r.date_demande DESC
      `, [], (err, reservations) => {
        if (err) return res.status(500).send("Erreur chargement réservations.");

        res.render("admin", {
          user: req.session.user,
          utilisateurs,
          objets,
          reservations
        });
      });
    });
  });
});
app.post("/admin/objets/supprimer/:id", verifAdmin, (req, res) => {
  const objetId = req.params.id;

  db.run("DELETE FROM reservations WHERE id_objet = ?", [objetId], (err) => {
    if (err) return res.status(500).send("Erreur suppression réservations.");

    db.run("DELETE FROM objets WHERE id = ?", [objetId], (err) => {
      if (err) return res.status(500).send("Erreur suppression objet.");
      res.redirect("/admin");
    });
  });
});
app.post("/admin/utilisateurs/supprimer/:id", verifAdmin, (req, res) => {
  const userId = req.params.id;

  db.run("DELETE FROM messages WHERE sender_id = ? OR receiver_id = ?", [userId, userId], (err) => {
    if (err) return res.status(500).send("Erreur suppression messages.");

    db.run("DELETE FROM reservations WHERE id_demandeur = ?", [userId], (err) => {
      if (err) return res.status(500).send("Erreur suppression réservations.");

      db.run("DELETE FROM objets WHERE id_utilisateur = ?", [userId], (err) => {
        if (err) return res.status(500).send("Erreur suppression objets.");

        db.run("DELETE FROM utilisateurs WHERE id = ?", [userId], (err) => {
          if (err) return res.status(500).send("Erreur suppression utilisateur.");
          res.redirect("/admin");
        });
      });
    });
  });
});

// Déconnexion 
app.get("/deconnexion", (req, res) => {
  req.session.destroy(() => res.redirect("/"));
});

// Profil utilisateur
app.get("/profil/:id", verifAuth, (req, res) => {// Vérifie que l'utilisateur connecté correspond à l'ID du profil demandé
  const userId = req.params.id;
  
  if (req.session.user.id != userId)
    return res.status(403).send("Vous n'êtes pas autorisé.");

  db.get("SELECT * FROM utilisateurs WHERE id = ?", [userId], (err, user) => {
    if (err) return res.status(500).send("Erreur de récupération.");
    if (!user) return res.status(404).send("Utilisateur non trouvé.");

    res.render("profil", { user });
  });
});

// Ajouter un objet 
app.get("/ajoute/new", verifAuth, (req, res) => {
  res.render("ajouter-objet");
});

app.post("/objets/nouveau", verifAuth, upload.single("image"), (req, res) => {
  console.log("BODY =", req.body);
  console.log("FILE =", req.file);


  //Recup des donners du formulaire
  const { nom, description, date_debut_pret, date_fin_pret,adresse } = req.body;
  const id_utilisateur = req.session.user.id;
  const image = req.file ? "/uploads/" + req.file.filename : null;

//Insertion en bdd de l'objet avec son image et les autres infos
 db.run(
  "INSERT INTO objets (nom, description, disponible, id_utilisateur, image, date_debut_pret, date_fin_pret, adresse) VALUES (?, ?, 1, ?, ?, ?, ?, ?)",
  [nom, description, id_utilisateur, image, date_debut_pret, date_fin_pret, adresse],
  (err) => {
    if (err) {
      console.error("Erreur lors de l'ajout :", err);
      return res.status(500).send("Erreur lors de l'ajout.");
    }
    res.redirect("/");
  }
);
});

db.run("ALTER TABLE objets ADD COLUMN adresse TEXT", (err) => {
  if (err) {
    console.log("Colonne adresse déjà existante ou erreur :", err.message);
  } else {
    console.log("Colonne adresse ajoutée");
  }
});

//page des objets de l'utilisateur connecté
app.get("/objets", verifAuth, (req, res) => {
    const userId = req.session.user.id;
    db.all("SELECT * FROM objets WHERE id_utilisateur = ?", [userId], (err, objets) => {
      if (err) {
        console.error("Erreur lors de la récupération de vos objets :", err);
        return res.status(500).send("Erreur serveur.");
      }
      res.render("mes-objets", { objets, user: req.session.user });
    });
  });


app.get("/recherche", verifAuth, (req, res) => {//recherche d'objets par nom (disponibles uniquement, et pas les siens)
    const searchTerm = `%${req.query.q}%`;
    const recherche = req.query.q;
  
    db.all("SELECT * FROM objets WHERE nom LIKE ? AND disponible = 1", [searchTerm], (err, objets) => {
      if (err) {
        console.error("Erreur lors de la recherche :", err);
        return res.status(500).send("Erreur serveur.");
      }
  
      const user = req.session.user;
      res.render("recherche", { objets, user, recherche });
    });
  });

// Mise à jour du profil utilisateur
app.get("/profil/:id/modifier", verifAuth, (req, res) => {
    const userId = parseInt(req.params.id); // Convertir en entier
    const sessionId = req.session.user.id;
  
    if (userId !== sessionId) {
      return res.status(403).send("Non autorisé.");
    }
  
    db.get("SELECT * FROM utilisateurs WHERE id = ?", [userId], (err, user) => {
      if (err) {
        console.error("Erreur DB :", err);
        return res.status(500).send("Erreur lors de la récupération.");
      }
  
      if (!user) {
        return res.status(404).send("Utilisateur non trouvé.");
      }
  
      res.render("modifier_profil", {
        ...user,      // déstructure les champs directement
        id: user.id   // ajoute manuellement id si besoin
      });
    });
  });
// Mise à jour du profil utilisateur (traitement du formulaire)
app.post("/profil/:id/modifier", verifAuth, (req, res) => {
  const userId = req.params.id;
  const { nom, prenom, email, adresse } = req.body;

  if (req.session.user.id != userId)
    return res.status(403).send("Non autorisé.");

  db.run(
    "UPDATE utilisateurs SET nom = ?, prenom = ?, email = ?, adresse = ? WHERE id = ?",
    [nom, prenom, email, adresse, userId],
    function (err) {
      if (err) return res.status(500).send("Erreur de mise à jour.");
      Object.assign(req.session.user, { nom, prenom, email, adresse });
      res.redirect(`/profil/${userId}`);
    }
  );
});



// Vérifie que l’objet existe et n’appartient pas à l’utilisateur

//Vérifie qu’il n’y a pas déjà une demande "en attente"

//Crée une entrée dans la table reservations
app.post("/reservations/:id", verifAuth, (req, res) => {
  const idObjet     = parseInt(req.params.id);
  const idDemandeur = req.session.user.id;

  db.get("SELECT * FROM objets WHERE id = ?", [idObjet], (err, objet) => {
    if (err || !objet) return res.status(404).send("Objet non trouvé.");
    if (objet.id_utilisateur === idDemandeur) return res.status(403).send("Impossible de réserver votre propre objet.");

    db.get(
      "SELECT * FROM reservations WHERE id_objet = ? AND id_demandeur = ? AND statut = 'en attente'",
      [idObjet, idDemandeur],
      (err, existing) => {
        if (err) return res.status(500).send("Erreur serveur.");
        if (existing) {
          req.session.flash = "Vous avez déjà fait une demande.";
          return res.redirect(`/objets/${idObjet}`);
        }

        db.run(
          "INSERT INTO reservations (id_objet, id_demandeur) VALUES (?, ?)",
          [idObjet, idDemandeur],
          (err) => {
            if (err) return res.status(500).send("Erreur de réservation.");
            req.session.flash = "Demande envoyée ";
            res.redirect(`/objets/${idObjet}`);
          }
        );
      }
    );
  });
});

//Affiche les objets pour lesquels le user a fait une demande.
app.get("/mes-demandes", verifAuth, (req, res) => {
    const idDemandeur = req.session.user.id;
  
    db.all(`
      SELECT r.*, o.nom AS nom_objet, o.description, o.image
      FROM reservations r
      JOIN objets o ON r.id_objet = o.id
      WHERE r.id_demandeur = ?
      ORDER BY r.date_demande DESC
    `, [idDemandeur], (err, demandes) => {
      if (err) {
        console.error("Erreur lors de la récupération des demandes :", err);
        return res.status(500).send("Erreur lors du chargement de vos demandes.");
      }
  
      res.render("mes-demandes", { demandes, user: req.session.user });
    });
});
  
//Affiche les demandes reçues pour les objets du user connecté
app.get("/demandes-recues", verifAuth, (req, res) => {
    const userId = req.session.user.id;
  // Requête pour récupérer les demandes reçues pour les objets du user connecté
    const query = `
      SELECT 
        reservations.id AS reservation_id,
        objets.nom AS nom_objet,
        utilisateurs.nom AS nom_demandeur,
        utilisateurs.email,
        reservations.date_demande,
        reservations.statut
      FROM reservations
      JOIN objets ON reservations.id_objet = objets.id
      JOIN utilisateurs ON reservations.id_demandeur = utilisateurs.id
      WHERE objets.id_utilisateur = ?
      ORDER BY reservations.date_demande DESC
    `;
  
    db.all(query, [userId], (err, demandes) => {
      if (err) return res.status(500).send("Erreur lors de la récupération des demandes.");
  
      // on ajoute une variable booléenne pour faciliter l'affichage conditionnel dans Mustache
      demandes = demandes.map(d => ({
        ...d,
        isPending: d.statut === 'en attente'
      }));
  
      res.render("demandes-recues", { demandes });
    });
});
// Accepter une demande : met à jour le statut de la réservation et rend l'objet indisponible
app.post("/reservation/:id/accepter", verifAuth, (req, res) => {
  const reservationId = req.params.id;
// Récupère la réservation pour obtenir l'ID de l'objet concerné
  db.get("SELECT * FROM reservations WHERE id = ?", [reservationId], (err, reservation) => {
    if (err) return res.status(500).send("Erreur lors de la récupération de la réservation.");
    if (!reservation) return res.status(404).send("Réservation introuvable.");

    const objetId = reservation.id_objet;
// Met à jour le statut de la réservation en "acceptée"
    db.run("UPDATE reservations SET statut = 'acceptée' WHERE id = ?", [reservationId], (err) => {
      if (err) return res.status(500).send("Erreur lors de l'acceptation.");

      db.run("UPDATE objets SET disponible = 0 WHERE id = ?", [objetId], (err) => {
        if (err) return res.status(500).send("Erreur lors de la mise à jour de l'objet.");

        db.run(
          "UPDATE reservations SET statut = 'refusée' WHERE id_objet = ? AND id != ? AND statut = 'en attente'",
          [objetId, reservationId],
          (err) => {
            if (err) return res.status(500).send("Erreur lors de la mise à jour des autres demandes.");

            res.redirect("/demandes-recues");
          }
        );
      });
    });
  });
});
  // Refuser une demande : met à jour le statut de la réservation en "refusée"
app.post("/reservation/:id/refuser", verifAuth, (req, res) => {
    const reservationId = req.params.id;
    db.run("UPDATE reservations SET statut = 'refusée' WHERE id = ?", [reservationId], (err) => {
      if (err) return res.status(500).send("Erreur lors du refus.");
      res.redirect("/demandes-recues");
    });
});
//------------- Routes pour le chat en temps réel --------------
app.get("/messages", verifAuth, (req, res) => {
  const currentUserId = req.session.user.id;
// Requête pour récupérer les conversations de l'utilisateur connecté
//joinnture les messages et les utilisateurs pour afficher le nom de l'autre personne dans la conversation
  const query = `
    SELECT DISTINCT u.id,u.nom FROM messages m
    JOIN utilisateurs u ON u.id = CASE
        WHEN m.sender_id = ? THEN m.receiver_id
        ELSE m.sender_id
      END
    WHERE m.sender_id = ? OR m.receiver_id = ?
  `;
// Cette requête sélectionne les utilisateurs avec lesquels l'utilisateur connecté a échangé des messages
  db.all(query, [currentUserId, currentUserId, currentUserId], (err, conversations) => {
    if (err) {
      console.error("Erreur conversations :", err);
      return res.status(500).send("Erreur lors du chargement des conversations.");
    }

    res.render("messages", {
      user: req.session.user,
      conversations
    });
  });
});
// Affiche la page de chat entre l'utilisateur connecté et un autre utilisateur
app.get("/chat/:id", verifAuth, (req, res) => {
  const currentUserId = req.session.user.id;
  const otherUserId = parseInt(req.params.id);

  if (isNaN(otherUserId)) {
    return res.status(400).send("ID utilisateur invalide.");
  }
// Vérifie que l'autre utilisateur existe
  db.get("SELECT * FROM utilisateurs WHERE id = ?", [otherUserId], (err, otherUser) => {
    if (err) return res.status(500).send("Erreur utilisateur.");
    if (!otherUser) return res.status(404).send("Utilisateur introuvable.");
// Requête pour récupérer les messages échangés entre les deux utilisateurs
    const query = `
      SELECT messages.*, utilisateurs.nom AS sender_name
      FROM messages
      JOIN utilisateurs ON messages.sender_id = utilisateurs.id
      WHERE 
        (sender_id = ? AND receiver_id = ?)
        OR
        (sender_id = ? AND receiver_id = ?)
      ORDER BY created_at ASC
    `;

    db.all(query, [currentUserId, otherUserId, otherUserId, currentUserId], (err, messages) => {
      if (err) {
        console.error("Erreur chat :", err);
        return res.status(500).send("Erreur lors du chargement du chat.");
      }

      const formattedMessages = messages.map(msg => ({
        ...msg,
        isMine: msg.sender_id === currentUserId
      }));

      res.render("chat", {
        user: req.session.user,
        otherUser,
        messages: formattedMessages
      });
    });
  });
});

//------------- Socket.io pour le chat en temps réel --------------

// ici lutilisateur se connecte au serveur via Socket.io
io.on("connection", (socket) => {
  const session = socket.request.session;

  if (!session || !session.user) {
    return socket.disconnect(true);
  }

  const currentUserId = session.user.id;

  //ici le user rejoint une "room" spécifique pour discuter avec un autre user.
  
  socket.on("joinRoom", ({ otherUserId }) => {
    const room = getRoomName(currentUserId, otherUserId);// Le nom de la room est généré à partir des IDs des deux utilisateurs pour 
  // garantir qu'ils se retrouvent dans la même room peu importe qui initie la conversation.
    socket.join(room);
  });

  //lorque le user envoie un message
  //le msg est dabord verifié puis enregisté en bdd
  socket.on("sendMessage", ({ otherUserId, content }) => {
    if (!content || !content.trim()) return;

    const receiverId = Number(otherUserId);
    const messageContent = content.trim();
    const room = getRoomName(currentUserId, receiverId);

    //ici on sauvgarde le msg dans la bdd
    //cela permet de conserver l'historique des conversations mm apres deconnexion 
    db.run(
      "INSERT INTO messages (sender_id, receiver_id, content) VALUES (?, ?, ?)",
      [currentUserId, receiverId, messageContent],
      function (err) {
        if (err) {
          console.error("Erreur envoi message :", err);
          socket.emit("messageError", "Impossible d'envoyer le message.");
          return;
        }

        const messageData = {
          id: this.lastID,
          sender_id: currentUserId,
          receiver_id: receiverId,
          content: messageContent,
          sender_name: session.user.nom,
          created_at: new Date().toLocaleString("fr-FR")
        };
        
      //Envoie le msg en temps réel a tous les utilisateurs dans le room (donc les 2 users)
        io.to(room).emit("newMessage", messageData);
      }
    );
  });
});

// Lancement serveur
server.listen(PORT, () => {
  console.log(`Serveur lancé sur http://localhost:${PORT}`);
});
