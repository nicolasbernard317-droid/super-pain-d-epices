/**
 * manette - v2.7 - 29/12/2026
 * Socle commun à tous les jeux de « Mes jeux ». À charger en premier, avant le code du jeu.
 * Règle unique : croix = choisir, A = oui, B = retour, Start = pause du jeu, Select = écran « Continuer / Changer de jeu ».
 * - Le jeu reçoit la manette réellement utilisée, jamais le bouton Select, et rien pendant que l'écran commun est ouvert.
 * - Pendant cet écran, le jeu et ses sons sont figés.
 * - Manette éteinte en pleine partie : le jeu se fige et attend.
 * - Pas de plein écran sur téléviseur : le navigateur y reprendrait la croix pour son curseur.
 * - Robot : lancé depuis le coin des parents, il joue avec les sauvegardes en lecture seule.
 * - Appareil relié au partage : la dernière partie est cherchée avant le début du jeu (synchro.js), 5 secondes au plus.
 * - « Qui joue ? » : mêmes joueurs dans tous les jeux, questions et saisie d'un prénom à la manette, au clavier ou au doigt.
 * - Au doigt, chaque question montre un bouton « Retour » en haut à gauche : il fait comme B. Jamais sur un téléviseur.
 * - Jeu rangé dans le dossier d'un autre : son nom est lu dans data-jeu, sur la balise html de sa page.
 * - Journal commun : fluidité, manettes, erreurs et temps de jeu, gardés sur l'appareil. Appareil relié : envoyés tout seuls pendant le jeu.
 * - Essais : pour chaque niveau tenté, le résultat, la durée, le nombre d'essais et l'endroit de chaque souci. Un essai jamais fini est noté « arrêté ».
 * - « C'était bien ? » : trois visages, une fois par jour et par jeu au plus, « Passer » est déjà choisi.
 */
(function () {
  var MENU = '/Abysses/jeux/', CLE = 'journal-jeux', SELECT = 8, START = 9;
  var lireNatif = navigator.getGamepads, image = window.requestAnimationFrame.bind(window), annulerImage = window.cancelAnimationFrame.bind(window);
  var surTele = !!window.TVBro || /\bTV\b|SmartTV|GoogleTV|BRAVIA|AFT[A-Z]/i.test(navigator.userAgent);
  var ouvert = false, recherche = false, parti = false, coupee = false, robot = false, virtuelle = null;
  try { robot = sessionStorage.getItem('mj-robot') === 'oui'; } catch (e) { robot = false; }
  if (robot) {
    var ecrireNatif = Storage.prototype.setItem;
    Storage.prototype.setItem = function (cle, valeur) { if (cle === CLE) ecrireNatif.call(this, cle, valeur); };
    Storage.prototype.removeItem = Storage.prototype.clear = function () {};
  }

  // Manettes
  var RELACHE = { pressed: false, touched: false, value: 0 }, active = -1, repos = {}, libres = {};
  function manettes() {
    var l;
    try { l = lireNatif ? lireNatif.call(navigator) : []; } catch (e) { l = []; }
    return [].filter.call(l || [], function (m) { return m && m.connected; });
  }
  function appuye(m, i) { return !!m.buttons[i] && (m.buttons[i].pressed || m.buttons[i].value > 0.5); }
  /** Un bouton appuyé, ou un axe éloigné de sa position de départ. */
  function utilisee(m) {
    var r = repos[m.index];
    if (!r || r.id !== m.id) r = repos[m.index] = { id: m.id, axes: [].slice.call(m.axes) };
    return [].some.call(m.buttons, function (b) { return b.pressed; }) || [].some.call(m.axes, function (v, i) { return Math.abs(v - (r.axes[i] || 0)) > 0.5; });
  }
  /** Copie remise au jeu : sans Select, et muette tant que l'écran commun est ouvert ou qu'un ancien appui dure. */
  function copie(m) {
    var muette = ouvert || recherche || parti || !libres[m.index], boutons = [].map.call(m.buttons, function (b, i) { return muette || i === SELECT ? RELACHE : b; });
    return { id: m.id, index: m.index, connected: true, mapping: m.mapping, timestamp: m.timestamp, buttons: boutons, axes: [].map.call(m.axes, function (v) { return muette ? 0 : v; }), vibrationActuator: m.vibrationActuator };
  }
  function pourLeJeu() {
    if (robot) return virtuelle && !ouvert ? [virtuelle] : [];
    var l = manettes(), m = l.filter(function (n) { return n.index === active && utilisee(n); })[0] || l.filter(utilisee)[0];
    if (m) active = m.index;
    return l.filter(function (n) { return n.index === active; }).concat(l.filter(function (n) { return n.index !== active; })).map(copie);
  }
  if (lireNatif) {
    try { Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: pourLeJeu }); } catch (e) { navigator.getGamepads = pourLeJeu; }
  }

  // Figer le jeu : ses images et ses sons attendent la fermeture de l'écran commun
  var attente = [], numero = 0, sons = [], coupes = [];
  window.requestAnimationFrame = function (f) {
    if (!ouvert && !recherche) return image(f);
    attente.push({ n: --numero, f: f });
    return numero;
  };
  window.cancelAnimationFrame = function (n) {
    if (n >= 0) annulerImage(n);
    else attente = attente.filter(function (a) { return a.n !== n; });
  };
  ['AudioContext', 'webkitAudioContext'].forEach(function (nom) {
    var Natif = window[nom];
    if (!Natif) return;
    var Suivi = function (options) {
      var c = new Natif(options);
      sons.push(c);
      return c;
    };
    Suivi.prototype = Natif.prototype;
    window[nom] = Suivi;
  });
  function figer() {
    coupes = sons.filter(function (c) { return c.state === 'running'; });
    coupes.forEach(function (c) { c.suspend(); });
  }
  function reprendre() {
    var l = attente;
    attente = [];
    l.forEach(function (a) { image(a.f); });
    coupes.forEach(function (c) { c.resume(); });
    coupes = [];
  }

  if (surTele) ['requestFullscreen', 'webkitRequestFullscreen'].forEach(function (nom) {
    if (Element.prototype[nom]) Element.prototype[nom] = function () { return Promise.reject(new TypeError('Plein écran inutile sur téléviseur')); };
  });

  // Journal : une ligne par partie, les 20 dernières de chaque jeu
  var RESULTATS = 12, FICHES = 20;
  var jeu = document.documentElement.getAttribute('data-jeu') || location.pathname.split('/')[1] || 'jeu', partie = nouvelleFiche(), essai = null, tentatives = {}, joue = 0;
  function nouvelleFiche() { return { date: Date.now(), duree: 0, images: 0, temps: 0, lentes: 0, longues: 0, delais: 0, appuis: 0, menus: 0, coupures: 0, manettes: [], erreurs: [], ecran: '', robot: robot, resultats: [] }; }
  /** Fiche pleine, ou autre joueur : la suite s'écrit sur une nouvelle, rien n'est perdu. */
  function tournerFiche() {
    var avant = partie;
    garder();
    partie = nouvelleFiche();
    partie.date = Math.max(partie.date, avant.date + 1);
    partie.joueur = avant.joueur;
    partie.manettes = avant.manettes.slice();
    if (essai) essai.debut -= avant.duree;
  }
  function noter(texte) {
    if (partie.resultats.length >= RESULTATS) tournerFiche();
    partie.resultats.push(String(texte).slice(0, 110));
    garder();
    programmerEnvoi(4000);
  }
  // Envoi du journal, sur un appareil relié : après un résultat, et au début d'un jeu pour ce qui restait
  var minuteurEnvoi = 0;
  function programmerEnvoi(delai) {
    if (robot || !partage || !partage.code || partage.refus) return;
    clearTimeout(minuteurEnvoi);
    minuteurEnvoi = setTimeout(function () {
      if (navigator.onLine === false) return;
      if (window.Synchro) {
        window.Synchro.synchroniser({ jeux: [], journal: true });
        return;
      }
      var s = document.createElement('script');
      s.src = MENU + 'synchro.js';
      s.onload = function () { window.Synchro.synchroniser({ jeux: [], journal: true }); };
      document.head.appendChild(s);
    }, delai);
  }

  // Essais : un niveau tenté, avec l'endroit de chaque souci
  function endroit() {
    try { if (essai.ou) essai.lieu = String(essai.ou()); } catch (e) { essai.ou = null; }
    return essai.lieu;
  }
  /** « 1-2 Moyen : perdu à 40 %, 84 s, essai 2, 3 soucis (chute 38 % x2, singe 12 %) » : les soucis les plus fréquents d'abord. */
  function phrase(resultat, detail) {
    var n = 0, texte = essai.nom + ' : ' + resultat + (resultat !== 'gagné' && endroit() ? ' à ' + essai.lieu : '') + ', ' + Math.round(partie.duree - essai.debut) + ' s' + (essai.numero > 1 ? ', essai ' + essai.numero : '') + (detail ? ', ' + detail : '');
    var l = Object.keys(essai.soucis).map(function (k) {
      n += essai.soucis[k];
      return [k, essai.soucis[k]];
    }).sort(function (a, b) { return b[1] - a[1]; }), liste = '';
    if (!n) return texte;
    texte += ', ' + n + (n > 1 ? ' soucis' : ' souci');
    l.every(function (c) {
      var ajout = (liste ? ', ' : '') + c[0] + (c[1] > 1 ? ' x' + c[1] : '');
      if (texte.length + liste.length + ajout.length > 106) return false;
      liste += ajout;
      return true;
    });
    return texte + (liste ? ' (' + liste + ')' : '');
  }
  /**
   * Un niveau commence. Celui d'avant, s'il n'est pas fini, est noté « recommencé » ou « arrêté ».
   * @param {string} nom Niveau et difficulté, court
   * @param {Function} [ou] Donne l'endroit actuel, en quelques lettres : « 40 % », « 32 s »
   */
  function commencer(nom, ou) {
    var d = dernierJoueur(), connu;
    if (essai) finir(essai.nom === nom ? 'recommencé' : 'arrêté');
    if (!partie.joueur && d.id) {
      connu = JOUEURS.filter(function (j) { return j.id === d.id; })[0];
      partie.joueur = connu ? connu.nom : d.invite;
    }
    if (partie.resultats.length >= RESULTATS) tournerFiche();
    tentatives[nom] = (tentatives[nom] || 0) + 1;
    essai = { nom: nom, ou: ou || null, lieu: '', debut: partie.duree, numero: tentatives[nom], soucis: {} };
  }
  /** Un coup reçu, une chute, une bille perdue. lieu : l'endroit, sinon celui du niveau. */
  function souci(quoi, lieu) {
    if (!essai) return;
    var k = String(quoi || 'coup') + ' ' + (lieu === undefined ? endroit() : lieu);
    k = k.trim();
    essai.soucis[k] = (essai.soucis[k] || 0) + 1;
  }
  /** Fin du niveau. resultat : « gagné », « perdu », « arrêté » ou « fini ». Sans niveau en cours, ne fait rien. */
  function finir(resultat, detail) {
    if (!essai) return;
    var texte = phrase(resultat, detail);
    if (resultat === 'gagné') tentatives[essai.nom] = 0;
    essai = null;
    noter(texte);
  }
  function noterErreur(texte) {
    texte = String(texte || 'erreur').slice(0, 140);
    if (partie.erreurs.length < 6 && partie.erreurs.indexOf(texte) < 0) partie.erreurs.push(texte);
  }
  function garder() {
    var j;
    if (partie.duree < 3 && !partie.erreurs.length && !partie.resultats.length) return;
    try { j = JSON.parse(localStorage.getItem(CLE)) || {}; } catch (e) { j = {}; }
    // L'essai en cours est écrit d'avance : si la page se ferme, on sait où le joueur s'est arrêté
    var fini = partie.resultats;
    partie.ecran = window.innerWidth + ' x ' + window.innerHeight + ' (x' + Math.round(100 * (window.devicePixelRatio || 1)) / 100 + ')';
    var fiche = j[jeu] || { parties: [] };
    fiche.nom = document.title;
    fiche.parties = fiche.parties.filter(function (p) { return p.date !== partie.date; }).concat(essai ? Object.assign({}, partie, { resultats: fini.concat(phrase('arrêté')) }) : partie).slice(-FICHES);
    j[jeu] = fiche;
    try { localStorage.setItem(CLE, JSON.stringify(j)); } catch (e) { return; }
  }
  window.addEventListener('error', function (e) { if (e.message) noterErreur(e.message + ' (' + String(e.filename || '').split('/').pop() + ':' + e.lineno + ')'); });
  window.addEventListener('unhandledrejection', function (e) { noterErreur(e.reason && e.reason.message || e.reason); });
  window.addEventListener('pagehide', garder);
  document.addEventListener('visibilitychange', function () { if (document.hidden) garder(); });

  /** Où poser les écrans communs : en plein écran, seul le contenu de l'élément agrandi est visible. */
  function hote() {
    var e = document.fullscreenElement || document.webkitFullscreenElement;
    return e && e !== document.documentElement && e.tagName !== 'CANVAS' ? e : document.body;
  }
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (n) {
    document.addEventListener(n, function () {
      ['mj-attente', 'mj-pastille', 'mj-ecran', 'mj-question'].forEach(function (id) {
        var e = document.getElementById(id);
        if (e && e.parentNode !== hote()) hote().appendChild(e);
      });
    });
  });

  // Partie commune aux appareils : cherchée avant que le jeu ne lise ses sauvegardes, ou page relancée si elle est plus récente
  var cleJeu = jeu.toLowerCase(), partage = null, cachee = 0, avancee = false;
  try { partage = JSON.parse(localStorage.getItem('mj-partage')); } catch (e) { partage = null; }
  programmerEnvoi(9000);
  if (partage && partage.code && !partage.refus && !robot && (partage.actifs || {})[cleJeu]) {
    var lue = localStorage.getItem(partage.actifs[cleJeu]), fraiche = Math.abs(Date.now() - partage.dernier) < 25000 || navigator.onLine === false, panneau = null;
    recherche = !fraiche;
    var demarrerJeu = function () {
      if (window.Synchro) window.Synchro.suivreJeu(cleJeu, lue);
      if (!recherche) return;
      if (localStorage.getItem(partage.actifs[cleJeu]) !== lue) {
        location.reload();
        return;
      }
      recherche = false;
      if (panneau) panneau.remove();
      panneau = null;
      if (!ouvert) reprendre();
    };
    if (recherche) {
      setTimeout(demarrerJeu, 5000);
      setTimeout(function () {
        if (!recherche || !document.body) return;
        panneau = document.createElement('div');
        panneau.id = 'mj-attente';
        panneau.textContent = 'On retrouve ta partie…';
        panneau.style.cssText = 'position:fixed;inset:0;z-index:99997;display:flex;align-items:center;justify-content:center;color:#fff;background:#00205b;font:700 clamp(24px,6vmin,64px) "Segoe UI",Roboto,Arial,sans-serif;text-align:center';
        hote().appendChild(panneau);
      }, 400);
    }
    var module = document.createElement('script');
    module.src = MENU + 'synchro.js';
    module.onerror = demarrerJeu;
    module.onload = function () {
      if (!recherche) {
        demarrerJeu();
        return;
      }
      window.Synchro.synchroniser({ jeux: [cleJeu] }).then(function (b) {
        if (recherche && b.change) location.reload();
        else demarrerJeu();
      });
    };
    document.head.appendChild(module);
    // Appareil repris après un moment : un autre a peut-être avancé
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        cachee = Date.now();
        return;
      }
      if (!window.Synchro || recherche || Date.now() - cachee < 120000) return;
      window.Synchro.synchroniser({ jeux: [cleJeu] }).then(function (b) {
        if (!b.recharger || parti) return;
        ouvrir();
        if (!ouvert) return;
        avancee = true;
        ecrire('Ta partie a avancé !', 'Tu as joué sur un autre appareil. Continue pour la retrouver.');
      });
    });
  }

  // Écran commun
  var boite = null, choix = 0, avant = {}, pastille = null, cacher = 0, geste = '', perdue = 0, restantes = 0, aide = false;
  var STYLE = '#mj-ecran{position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4vmin;padding:4vmin;color:#fff;background:rgba(0,20,60,.93);font-family:"Segoe UI",Roboto,Arial,sans-serif;text-align:center;touch-action:manipulation;-webkit-user-select:none;user-select:none}' +
    '#mj-ecran[hidden],#mj-pastille[hidden]{display:none}#mj-ecran h2{margin:0;font-size:clamp(28px,8vmin,84px);line-height:1.1;color:#fff}#mj-ecran p{margin:0;font-size:clamp(17px,3.6vmin,36px);color:#dcebfb}' +
    '#mj-ecran div{display:flex;flex-wrap:wrap;justify-content:center;gap:4vmin}#mj-ecran button{width:min(78vw,46vmin);min-height:36vmin;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.4vmin;border:0;border-radius:3.4vmin;outline:3px solid #3d65a8;color:#fff;background:#163a7a;font:700 clamp(20px,4.6vmin,46px)/1.15 "Segoe UI",Roboto,Arial,sans-serif;cursor:pointer}' +
    '#mj-ecran button.vise{outline:1.2vmin solid #e07a00;background:#0077c8;transform:scale(1.05)}#mj-ecran svg{width:15vmin;height:15vmin;fill:#fff}' +
    '#mj-pastille{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99998;padding:12px 26px;border:2px solid #7cc4fa;border-radius:40px;color:#fff;background:#00205b;font:700 clamp(16px,2.8vmin,28px) "Segoe UI",Roboto,Arial,sans-serif;cursor:pointer;max-width:94vw}' +
    '#mj-question{position:fixed;inset:0;z-index:99999;overflow:auto;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:clamp(10px,2.4vmin,26px);padding:3vmin;color:#fff;background:#00205b;font-family:"Segoe UI",Roboto,Arial,sans-serif;text-align:center;touch-action:manipulation;-webkit-user-select:none;user-select:none}#mj-question[hidden]{display:none}' +
    '#mj-question h2{margin:0;font-size:clamp(24px,6.4vmin,64px);line-height:1.15;color:#fff}#mj-question p{margin:0;font-size:clamp(16px,3.2vmin,30px);color:#dcebfb}#mj-question p:empty{display:none}#mj-question output{min-height:1.3em;font-weight:700;font-size:clamp(26px,6vmin,60px);color:#7cc4fa}' +
    '#mj-question div{display:grid;gap:clamp(6px,1.6vmin,18px);width:min(94vw,150vmin)}#mj-question button{min-width:0;min-height:clamp(44px,10vmin,110px);padding:6px;border:0;border-radius:clamp(8px,1.8vmin,18px);outline:2px solid #3d65a8;color:#fff;background:#163a7a;font:700 clamp(18px,3.8vmin,38px)/1.15 "Segoe UI",Roboto,Arial,sans-serif;cursor:pointer}' +
    '#mj-question .arriere{display:none;position:absolute;left:max(8px,env(safe-area-inset-left));top:max(8px,env(safe-area-inset-top));min-height:44px;padding:4px 16px;font-size:clamp(16px,3vmin,24px)}@media(pointer:coarse){#mj-question .arriere{display:block}}' +
    '#mj-question small{display:block;margin-top:4px;font-weight:400;font-size:.62em;color:#dcebfb}#mj-question button.vise{outline:clamp(4px,.9vmin,9px) solid #e07a00;background:#0077c8}#mj-question .lettres button{min-height:clamp(38px,9vmin,96px)}#mj-question .visages button:not(:last-child){font-size:clamp(44px,15vmin,150px)}#mj-question .visages small{margin:0;font-size:.32em;font-weight:700;color:#fff}' +
    '@media (orientation:portrait){#mj-ecran button{min-height:26vmin;width:min(80vw,70vmin)}}';
  var GESTES = ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mousemove', 'mouseup', 'click', 'wheel'];
  function isoler(e) { GESTES.forEach(function (n) { e.addEventListener(n, function (x) { x.stopPropagation(); }); }); }
  function construire() {
    var s = document.createElement('style');
    s.textContent = STYLE;
    document.head.appendChild(s);
    boite = document.createElement('section');
    boite.id = 'mj-ecran';
    boite.hidden = true;
    boite.setAttribute('role', 'dialog');
    boite.setAttribute('aria-modal', 'true');
    boite.innerHTML = '<h2></h2><p></p><div><button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5v17l15-8.5z"/></svg>Continuer</button><button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z"/></svg>Changer de jeu</button></div>';
    [].forEach.call(boite.querySelectorAll('button'), function (b, i) {
      b.addEventListener('click', function () { valider(i); });
      b.addEventListener('pointerenter', function () { viser(i); });
    });
    isoler(boite);
    pastille = document.createElement('button');
    pastille.type = 'button';
    pastille.id = 'mj-pastille';
    pastille.hidden = true;
    pastille.tabIndex = -1;
    isoler(pastille);
    pastille.addEventListener('click', function () { ouvrir(); });
    hote().appendChild(boite);
    hote().appendChild(pastille);
  }
  function viser(i) {
    choix = i;
    [].forEach.call(boite.querySelectorAll('button'), function (b, k) { b.classList.toggle('vise', k === i); });
  }
  function ecrire(titre, texte) {
    boite.querySelector('h2').textContent = titre;
    boite.querySelector('p').textContent = texte;
  }
  /** Fige le jeu et propose de continuer ou de changer de jeu. */
  function ouvrir(sansManette) {
    if (ouvert || parti || !document.body) return;
    if (!boite) construire();
    ouvert = true;
    coupee = sansManette === true;
    partie.menus++;
    figer();
    ecrire(coupee ? 'Où est la manette ?' : robot ? 'Le robot joue' : 'On fait quoi ?', coupee ? 'Rallume-la, puis appuie sur A.' : robot ? 'Il ne touche pas à ta partie.' : 'Ton jeu t\'attend.');
    pastille.hidden = true;
    boite.hidden = false;
    viser(0);
    garder();
  }
  function fermer() {
    if (!ouvert) return;
    ouvert = coupee = false;
    boite.hidden = true;
    libres = {};
    if (robot) aide = false;
    reprendre();
  }
  /** Va à « Mes jeux », sur une page neuve. */
  function partir() {
    if (parti) return;
    parti = true;
    garder();
    if (boite && ouvert) ecrire('À bientôt !', 'On retourne à tes jeux…');
    location.replace(MENU);
  }
  function valider(i) {
    if (i) partir();
    else if (avancee) location.reload();
    else fermer();
  }
  // Questions posées par un jeu : le jeu est figé, la réponse est une promesse
  var question = null;
  function poser(titre, texte, libelles, colonnes, choisi, repondre) {
    var section = document.createElement('section'), grille = document.createElement('div');
    if (!boite) construire();
    section.id = 'mj-question';
    section.setAttribute('role', 'dialog');
    section.setAttribute('aria-modal', 'true');
    section.innerHTML = '<h2></h2><p></p><output></output>';
    section.querySelector('h2').textContent = titre;
    section.querySelector('p').textContent = texte || '';
    if (!surTele) {
      // Au doigt, il n'y a pas de bouton B : le même retour, à toucher
      var arriere = document.createElement('button');
      arriere.type = 'button';
      arriere.className = 'arriere';
      arriere.textContent = '← Retour';
      arriere.addEventListener('click', function () { if (question) question.repondre(-1); });
      section.insertBefore(arriere, section.firstChild);
    }
    grille.style.gridTemplateColumns = 'repeat(' + colonnes + ',minmax(0,1fr))';
    question = { section: section, boutons: [], colonnes: colonnes, rang: 0, repondre: repondre, taper: null };
    libelles.forEach(function (l, i) {
      var b = document.createElement('button'), d;
      b.type = 'button';
      b.textContent = l.nom || l;
      if (l.detail) {
        d = document.createElement('small');
        d.textContent = l.detail;
        b.appendChild(d);
      }
      // Dernier choix seul sur sa ligne : il la prend en entier
      if (l.large || i && i === libelles.length - 1 && i % colonnes === 0) b.style.gridColumn = l.large ? 'span ' + l.large : '1 / -1';
      b.addEventListener('click', function () { if (question) question.repondre(i); });
      // Une souris immobile sous la question ne doit rien choisir
      b.addEventListener('pointermove', function (e) { if (question && e.pointerType === 'mouse' && (e.movementX || e.movementY)) choisirBouton(i); });
      question.boutons.push(b);
      grille.appendChild(b);
    });
    section.appendChild(grille);
    isoler(section);
    hote().appendChild(section);
    pastille.hidden = true;
    if (!ouvert) figer();
    ouvert = true;
    choisirBouton(Math.max(0, choisi || 0));
    return section;
  }
  function choisirBouton(i) {
    question.rang = i;
    question.boutons.forEach(function (b, k) { b.classList.toggle('vise', k === i); });
    question.boutons[i].scrollIntoView({ block: 'nearest' });
  }
  /** Bouton le plus proche dans une direction ; à gauche et à droite, on suit l'ordre de lecture. */
  function deplacer(x, y) {
    var ici = question.boutons[question.rang].getBoundingClientRect(), n = question.boutons.length, meilleur = -1, note = Infinity;
    if (x) {
      choisirBouton((question.rang + x + n) % n);
      return;
    }
    question.boutons.forEach(function (b, i) {
      var r = b.getBoundingClientRect(), dy = (r.top - ici.top) * y, s = dy * 10 + Math.abs(r.left + r.width / 2 - ici.left - ici.width / 2);
      if (dy > 4 && s < note) {
        note = s;
        meilleur = i;
      }
    });
    if (meilleur >= 0) choisirBouton(meilleur);
  }
  function clore() {
    question.section.remove();
    question = null;
    ouvert = false;
    libres = {};
    avant = {};
    reprendre();
  }
  /**
   * Pose une question à choix.
   * @param {Object} o { titre, texte, choix: [texte ou { nom, detail }], colonnes, choisi }
   * @return {Promise<number>} Rang du choix, ou -1 avec B
   */
  function demander(o) {
    return new Promise(function (suite) {
      poser(o.titre, o.texte, o.choix, o.colonnes || 1, o.choisi, function (i) {
        clore();
        suite(i);
      });
    });
  }
  /**
   * Fait taper un nom.
   * @param {Object} o { titre, initial, bouton, refus : fonction qui renvoie un message si le nom ne convient pas }
   * @return {Promise<string|null>} null avec B
   */
  function nommer(o) {
    o = o || {};
    var lettres = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÉÈÇ-'.split(''), prenom = o.initial || '';
    return new Promise(function (suite) {
      var section = poser(o.titre || 'Comment tu t\'appelles ?', '', lettres.concat({ nom: 'Effacer', large: 3 }, { nom: 'Espace', large: 3 }, { nom: o.bouton || 'C\'est moi !', large: 4 }), 10, prenom ? 32 : 0, function (i) {
        if (i < 0) {
          clore();
          suite(null);
        } else if (i === 30) prenom = prenom.slice(0, -1);
        else if (i === 31) prenom = prenom && !/ $/.test(prenom) ? prenom + ' ' : prenom;
        else if (i === 32) {
          var refus = !prenom.trim() ? 'Écris un nom pour jouer.' : o.refus && o.refus(prenom.trim());
          if (!refus) {
            clore();
            suite(prenom.trim());
          } else section.querySelector('p').textContent = refus;
          return;
        } else if (prenom.length < 12) prenom += !prenom || /[ -]$/.test(prenom) ? lettres[i] : lettres[i].toLowerCase();
        montrer();
      });
      function montrer() {
        section.querySelector('p').textContent = '';
        section.querySelector('output').textContent = prenom + (prenom.length < 12 ? '_' : '');
      }
      section.lastChild.className = 'lettres';
      question.taper = function (touche) {
        if (/^\d$/.test(touche) && prenom.length < 12) {
          prenom += touche;
          montrer();
        }
        var i = touche === 'Backspace' ? 30 : touche === ' ' ? 31 : lettres.indexOf(touche.toUpperCase());
        if (i < 0) return;
        question.repondre(i);
        choisirBouton(32);
      };
      montrer();
    });
  }

  // Les joueurs, les mêmes dans tous les jeux. Un invité est reconnu à son prénom.
  var JOUEURS = [{ id: 'mae', nom: 'Maé' }, { id: 'lenny', nom: 'Lenny' }, { id: 'tiphanie', nom: 'Tiphanie' }, { id: 'nicolas', nom: 'Nicolas' }];
  /** Identifiant d'un prénom : celui de la famille, sinon « invite-… ». */
  function idJoueur(nom) {
    var simple = String(nom).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
    return JOUEURS.some(function (j) { return j.id === simple; }) ? simple : 'invite-' + simple;
  }
  /** Identifiant d'une partie : celui du joueur pour sa première, sinon « joueur~nom-de-la-partie ». */
  function idPartie(joueur, nom) {
    var simple = String(nom).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return !simple || simple === 'partie-1' ? joueur : joueur + '~' + simple;
  }
  /**
   * Reprendre une partie du joueur, ou en commencer une nouvelle, qui reçoit un nom.
   * @param {Object} o { joueur: identifiant, prenom, parties: [{ id, nom, detail }] de la plus récente à la plus ancienne }
   * @return {Promise<{id: string, nouvelle: string}|null>} nouvelle : nom de la partie à créer, vide pour une reprise
   */
  function choisirPartie(o) {
    function prise(nom) { return o.parties.some(function (p) { return p.id === idPartie(o.joueur, nom); }); }
    function creer() {
      var n = o.parties.length + 1;
      while (prise('Partie ' + n)) n++;
      return nommer({ titre: 'Quel nom pour ta partie ?', initial: 'Partie ' + n, bouton: 'C\'est parti !', refus: function (nom) { return prise(nom) ? 'Ce nom est déjà pris. Choisis-en un autre.' : ''; } }).then(function (nom) {
        if (nom === null) return o.parties.length ? choisirPartie(o) : null;
        return { id: idPartie(o.joueur, nom), nouvelle: nom };
      });
    }
    if (!o.parties.length) return creer();
    return demander({ titre: o.prenom + ', on reprend ?', choix: o.parties.map(function (p) { return { nom: p.nom, detail: p.detail }; }).concat({ nom: '+ Nouvelle partie', detail: 'Les autres sont gardées' }), choisi: 0 }).then(function (i) {
      if (i < 0) return null;
      return o.parties[i] ? { id: o.parties[i].id, nouvelle: '' } : creer();
    });
  }
  function dernierJoueur() {
    try { return JSON.parse(localStorage.getItem('mj-joueur')) || {}; } catch (e) { return {}; }
  }
  /** Retient qui joue sur cet appareil, pour le proposer en premier la prochaine fois. */
  function retenirJoueur(id, nom) {
    var j = dernierJoueur();
    j.id = id;
    if (/^invite-/.test(id)) j.invite = nom;
    if (essai && partie.joueur !== nom) finir('arrêté');
    if (partie.joueur && partie.joueur !== nom && partie.resultats.length) tournerFiche();
    partie.joueur = nom;
    try { localStorage.setItem('mj-joueur', JSON.stringify(j)); } catch (e) { return; }
  }

  /**
   * « C'était bien ? » entre deux niveaux : une fois par jour, par joueur et par jeu, après 3 minutes de jeu.
   * @return {Promise} Toujours tenue, tout de suite s'il n'y a rien à demander
   */
  function avis() {
    var cle = jeu + ' ' + (dernierJoueur().id || ''), jour = new Date().toDateString(), vus;
    try { vus = JSON.parse(localStorage.getItem('mj-avis')) || {}; } catch (e) { vus = {}; }
    if (robot || ouvert || parti || joue < 180 || vus[cle] === jour) return Promise.resolve();
    vus[cle] = jour;
    try { localStorage.setItem('mj-avis', JSON.stringify(vus)); } catch (e) { return Promise.resolve(); }
    var reponse = demander({ titre: 'C\'était bien ?', choix: [{ nom: '😀', detail: 'Super' }, { nom: '🙂', detail: 'Ça va' }, { nom: '🙁', detail: 'Bof' }, 'Passer'], colonnes: 3, choisi: 3 });
    question.section.lastChild.className = 'visages';
    return reponse.then(function (i) {
      if (i < 0 || i > 2) return null;
      if (i < 2) return noter('Avis : ' + ['super', 'ça va'][i]);
      return demander({ titre: 'Pourquoi ?', choix: ['Trop dur', 'Trop facile', 'Pas compris', 'Passer'], colonnes: 3, choisi: 3 }).then(function (k) {
        noter('Avis : bof' + (k >= 0 && k < 3 ? ', ' + ['trop dur', 'trop facile', 'pas compris'][k] : ''));
      });
    });
  }

  /** Fait vibrer la manette utilisée, ou le téléphone. Sans effet ailleurs. force : 0 à 1. */
  function vibrer(ms, force) {
    if (robot) return;
    try {
      var m = geste === 'manette' && manettes().filter(function (n) { return n.index === active; })[0], v = m && m.vibrationActuator;
      if (v && v.playEffect) v.playEffect('dual-rumble', { duration: ms, strongMagnitude: force, weakMagnitude: force * 0.6 }).catch(function () { return null; });
      else if (geste === 'doigt' && navigator.vibrate) navigator.vibrate(ms);
    } catch (e) { return; }
  }

  function annoncer(texte, duree) {
    if (ouvert || parti || !document.body) return;
    if (!boite) construire();
    pastille.textContent = texte;
    pastille.hidden = false;
    cacher = performance.now() + duree;
  }

  // « Quitter » dans un jeu ramène à « Mes jeux » ; seul un jeu installé et ouvert directement se ferme vraiment
  // Regardé dès l'ouverture : plus tard, un onglet mis en plein écran au doigt passerait pour un jeu installé
  var fermerNatif = window.close, installe = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement;
  window.close = function () {
    var venu = false;
    try { venu = !!sessionStorage.getItem('mes-jeux'); } catch (e) { venu = false; }
    if (installe && !venu && !window.TVBro) fermerNatif.call(window);
    else partir();
  };

  window.addEventListener('keydown', function (e) {
    geste = 'clavier';
    if (robot && !ouvert && !e.repeat) {
      e.preventDefault();
      e.stopImmediatePropagation();
      ouvrir();
      return;
    }
    if (!ouvert) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (question) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') deplacer(e.key === 'ArrowRight' ? 1 : -1, 0);
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') deplacer(0, e.key === 'ArrowDown' ? 1 : -1);
      else if (e.repeat && e.key !== 'Backspace') return;
      else if (question.taper && (e.key.length === 1 || e.key === 'Backspace')) question.taper(e.key);
      else if (e.key === 'Enter' || e.key === ' ') question.boutons[question.rang].click();
      else if (e.key === 'Escape' || e.key === 'Backspace') question.repondre(-1);
      return;
    }
    if (e.repeat) return;
    if (/^Arrow/.test(e.key)) viser(/Right|Down/.test(e.key) ? 1 : 0);
    else if (e.key === 'Enter' || e.key === ' ') valider(choix);
    else if (e.key === 'Escape' || e.key === 'Backspace') valider(0);
  }, true);
  window.addEventListener('pointerdown', function () {
    geste = 'doigt';
    if (robot) {
      setTimeout(function () { ouvrir(); }, 60);
      return;
    }
    // Dans TV Bro, un toucher vient du curseur : le jeu ne reçoit plus la manette, une sortie est proposée
    if (window.TVBro) setTimeout(function () { annoncer('Changer de jeu', 6000); }, 50);
  }, true);

  var repeter = 0, tenuStart = 0, dernier = 0, sauve = 0;
  function suivre(t) {
    image(suivre);
    var l = manettes(), d = t - dernier, etats = {}, neufs = {}, start = false;
    dernier = t;
    l.forEach(function (m) {
      var x = m.axes[0] || 0, y = m.axes[1] || 0, occupee = [].some.call(m.buttons, function (b) { return b.pressed; });
      if (!occupee) libres[m.index] = true;
      if (occupee && libres[m.index]) {
        geste = 'manette';
        active = m.index;
      }
      if (partie.manettes.length < 4 && partie.manettes.indexOf(m.id) < 0) partie.manettes.push(m.id);
      // Chaque manette est comparée à elle-même : un axe bloqué sur une télécommande ne gêne pas les autres
      var ancien = avant[m.index], e = { occupee: occupee, g: appuye(m, 14) || appuye(m, 12) || x < -0.6 || y < -0.6, d: appuye(m, 15) || appuye(m, 13) || x > 0.6 || y > 0.6, a: appuye(m, 0), b: appuye(m, 1), select: appuye(m, SELECT), gauche: appuye(m, 14) || x < -0.6, droite: appuye(m, 15) || x > 0.6, haut: appuye(m, 12) || y < -0.6, bas: appuye(m, 13) || y > 0.6 };
      // Croix vraiment tenue : un axe déjà penché à l'arrivée ne compte pas
      ['gauche', 'droite', 'haut', 'bas'].forEach(function (s) { e['tenu ' + s] = !!ancien && e[s] && (!ancien[s] || !!ancien['tenu ' + s]); });
      if (ancien) Object.keys(e).forEach(function (k) { neufs[k] = neufs[k] || e[k] && !ancien[k]; });
      start = start || appuye(m, START);
      if (ancien && occupee && !ancien.occupee && m.timestamp) {
        var delai = performance.now() - m.timestamp;
        if (delai >= 0 && delai < 1000) {
          partie.delais += delai;
          partie.appuis++;
        }
      }
      etats[m.index] = e;
    });
    // Start tenu : même écran, pour les manettes sans Select
    if (!start) tenuStart = 0;
    else if (!tenuStart) tenuStart = t;
    if (!document.hidden && !parti && !recherche) {
      if (question) {
        // Croix gardée appuyée : le choix continue d'avancer
        var tenus = {};
        Object.keys(etats).forEach(function (k) { ['gauche', 'droite', 'haut', 'bas'].forEach(function (s) { tenus[s] = tenus[s] || neufs[s] || etats[k]['tenu ' + s] && t > repeter; }); });
        if (tenus.gauche || tenus.droite || tenus.haut || tenus.bas) {
          repeter = t + (neufs.gauche || neufs.droite || neufs.haut || neufs.bas ? 420 : 130);
          deplacer(tenus.gauche ? -1 : tenus.droite ? 1 : 0, tenus.haut ? -1 : tenus.bas ? 1 : 0);
        }
        if (neufs.a) question.boutons[question.rang].click();
        else if (neufs.b) question.repondre(-1);
      } else if (ouvert) {
        if (neufs.g) viser(0);
        else if (neufs.d) viser(1);
        if (neufs.a) valider(choix);
        else if (neufs.b || neufs.select) valider(0);
      } else if (neufs.select || robot && neufs.occupee || tenuStart && t - tenuStart > 1200) {
        tenuStart = Infinity;
        ouvrir();
      }
      // Manette éteinte ou à plat pendant qu'elle servait
      if (!ouvert && geste === 'manette' && active >= 0 && !l.some(function (m) { return m.index === active; })) {
        perdue = perdue || t;
        if (t - perdue > 1500) {
          partie.coupures++;
          geste = '';
          restantes = l.length;
          ouvrir(true);
        }
      } else perdue = 0;
      if (coupee && ouvert && l.length > restantes) {
        coupee = false;
        ecrire('Te revoilà !', 'Appuie sur A pour continuer.');
      }
      if (robot && partie.duree > 1 && !aide) {
        aide = true;
        annoncer('Le robot joue', 1e9);
      }
      if (geste === 'manette' && !aide && partie.duree > 1) {
        aide = true;
        annoncer('Select : changer de jeu', 4500);
      }
      if (!ouvert && d > 0 && d < 1000) {
        partie.duree += d / 1000;
        joue += d / 1000;
        partie.images++;
        partie.temps += d;
        if (d > 25) partie.lentes++;
        if (d > 60) partie.longues++;
      }
      if (t - sauve > 10000) {
        sauve = t;
        garder();
      }
    }
    if (pastille && !pastille.hidden && performance.now() > cacher) pastille.hidden = true;
    avant = etats;
  }
  image(suivre);
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    parti = false;
    fermer();
  });
  if (robot) window.addEventListener('load', function () {
    var s = document.createElement('script');
    s.src = MENU + 'robot.js';
    s.onerror = function () { annoncer('Le robot a besoin du réseau', 8000); };
    document.head.appendChild(s);
  });
  window.MesJeux = { JOUEURS: JOUEURS, idJoueur: idJoueur, dernierJoueur: dernierJoueur, retenirJoueur: retenirJoueur, demander: demander, nommer: nommer, idPartie: idPartie, choisirPartie: choisirPartie, ouvrir: ouvrir, partir: partir, noter: noter, commencer: commencer, souci: souci, finir: finir, avis: avis, vibrer: vibrer, fige: function () { return ouvert; }, manetteVirtuelle: function (m) { virtuelle = m; } };
})();
