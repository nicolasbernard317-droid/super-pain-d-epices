/**
 * manette - v2.1 - 28/12/2026
 * Socle commun à tous les jeux de « Mes jeux ». À charger en premier, avant le code du jeu.
 * Règle unique : croix = choisir, A = oui, B = retour, Start = pause du jeu, Select = écran « Continuer / Changer de jeu ».
 * - Le jeu reçoit la manette réellement utilisée, jamais le bouton Select, et rien pendant que l'écran commun est ouvert.
 * - Pendant cet écran, le jeu et ses sons sont figés.
 * - Manette éteinte en pleine partie : le jeu se fige et attend.
 * - Pas de plein écran sur téléviseur : le navigateur y reprendrait la croix pour son curseur.
 * - Robot : lancé depuis le coin des parents, il joue avec les sauvegardes en lecture seule.
 * - Journal commun : fluidité, manettes, erreurs et temps de jeu, gardés sur l'appareil.
 */
(function () {
  var MENU = '/Abysses/jeux/', CLE = 'journal-jeux', SELECT = 8, START = 9;
  var lireNatif = navigator.getGamepads, image = window.requestAnimationFrame.bind(window), annulerImage = window.cancelAnimationFrame.bind(window);
  var surTele = !!window.TVBro || /\bTV\b|SmartTV|GoogleTV|BRAVIA|AFT[A-Z]/i.test(navigator.userAgent);
  var ouvert = false, parti = false, coupee = false, robot = false, virtuelle = null;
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
    var muette = ouvert || parti || !libres[m.index], boutons = [].map.call(m.buttons, function (b, i) { return muette || i === SELECT ? RELACHE : b; });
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
    if (!ouvert) return image(f);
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

  // Journal : une ligne par partie, les 6 dernières de chaque jeu
  var jeu = location.pathname.split('/')[1] || 'jeu', partie = { date: Date.now(), duree: 0, images: 0, temps: 0, lentes: 0, longues: 0, delais: 0, appuis: 0, menus: 0, coupures: 0, manettes: [], erreurs: [], ecran: '', robot: robot, resultats: [] };
  function noter(texte) {
    partie.resultats = partie.resultats.concat(String(texte).slice(0, 60)).slice(-12);
    garder();
  }
  function noterErreur(texte) {
    texte = String(texte || 'erreur').slice(0, 140);
    if (partie.erreurs.length < 6 && partie.erreurs.indexOf(texte) < 0) partie.erreurs.push(texte);
  }
  function garder() {
    var j;
    if (partie.duree < 3 && !partie.erreurs.length) return;
    try { j = JSON.parse(localStorage.getItem(CLE)) || {}; } catch (e) { j = {}; }
    partie.ecran = window.innerWidth + ' x ' + window.innerHeight + ' (x' + Math.round(100 * (window.devicePixelRatio || 1)) / 100 + ')';
    var fiche = j[jeu] || { parties: [] };
    fiche.nom = document.title;
    fiche.parties = fiche.parties.filter(function (p) { return p.date !== partie.date; }).concat(partie).slice(-6);
    j[jeu] = fiche;
    try { localStorage.setItem(CLE, JSON.stringify(j)); } catch (e) { return; }
  }
  window.addEventListener('error', function (e) { if (e.message) noterErreur(e.message + ' (' + String(e.filename || '').split('/').pop() + ':' + e.lineno + ')'); });
  window.addEventListener('unhandledrejection', function (e) { noterErreur(e.reason && e.reason.message || e.reason); });
  window.addEventListener('pagehide', garder);
  document.addEventListener('visibilitychange', function () { if (document.hidden) garder(); });

  // Écran commun
  var boite = null, choix = 0, avant = {}, pastille = null, cacher = 0, geste = '', perdue = 0, restantes = 0, aide = false;
  var STYLE = '#mj-ecran{position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4vmin;padding:4vmin;color:#fff;background:rgba(0,20,60,.93);font-family:"Segoe UI",Roboto,Arial,sans-serif;text-align:center;touch-action:manipulation;-webkit-user-select:none;user-select:none}' +
    '#mj-ecran[hidden],#mj-pastille[hidden]{display:none}#mj-ecran h2{margin:0;font-size:clamp(28px,8vmin,84px);line-height:1.1;color:#fff}#mj-ecran p{margin:0;font-size:clamp(17px,3.6vmin,36px);color:#dcebfb}' +
    '#mj-ecran div{display:flex;flex-wrap:wrap;justify-content:center;gap:4vmin}#mj-ecran button{width:min(78vw,46vmin);min-height:36vmin;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.4vmin;border:0;border-radius:3.4vmin;outline:3px solid #3d65a8;color:#fff;background:#163a7a;font:700 clamp(20px,4.6vmin,46px)/1.15 "Segoe UI",Roboto,Arial,sans-serif;cursor:pointer}' +
    '#mj-ecran button.vise{outline:1.2vmin solid #e07a00;background:#0077c8;transform:scale(1.05)}#mj-ecran svg{width:15vmin;height:15vmin;fill:#fff}' +
    '#mj-pastille{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99998;padding:12px 26px;border:2px solid #7cc4fa;border-radius:40px;color:#fff;background:#00205b;font:700 clamp(16px,2.8vmin,28px) "Segoe UI",Roboto,Arial,sans-serif;cursor:pointer;max-width:94vw}' +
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
    document.body.appendChild(boite);
    document.body.appendChild(pastille);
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
    else fermer();
  }
  function annoncer(texte, duree) {
    if (ouvert || parti || !document.body) return;
    if (!boite) construire();
    pastille.textContent = texte;
    pastille.hidden = false;
    cacher = performance.now() + duree;
  }

  // « Quitter » dans un jeu ramène à « Mes jeux » ; seul un jeu installé et ouvert directement se ferme vraiment
  var fermerNatif = window.close;
  window.close = function () {
    var seul = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches, venu = false;
    try { venu = !!sessionStorage.getItem('mes-jeux'); } catch (e) { venu = false; }
    if (seul && !venu && !window.TVBro) fermerNatif.call(window);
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
    if (e.repeat) return;
    if (/^Arrow/.test(e.key)) viser(/Right|Down/.test(e.key) ? 1 : 0);
    else if (e.key === 'Enter' || e.key === ' ') valider(choix);
    else if (e.key === 'Escape' || e.key === 'Backspace') fermer();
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

  var tenuStart = 0, dernier = 0, sauve = 0;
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
      var ancien = avant[m.index], e = { occupee: occupee, g: appuye(m, 14) || appuye(m, 12) || x < -0.6 || y < -0.6, d: appuye(m, 15) || appuye(m, 13) || x > 0.6 || y > 0.6, a: appuye(m, 0), b: appuye(m, 1), select: appuye(m, SELECT) };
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
    if (!document.hidden && !parti) {
      if (ouvert) {
        if (neufs.g) viser(0);
        else if (neufs.d) viser(1);
        if (neufs.a) valider(choix);
        else if (neufs.b || neufs.select) fermer();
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
  window.MesJeux = { ouvrir: ouvrir, partir: partir, noter: noter, fige: function () { return ouvert; }, manetteVirtuelle: function (m) { virtuelle = m; } };
})();
