/**
 * manette - v1.3 - 28/12/2026
 * Commun à tous les jeux de la bibliothèque, à charger avant le code du jeu :
 * - la manette utilisée passe en premier, même si la télécommande d'un téléviseur occupe la première place ;
 * - pas de plein écran sur téléviseur : le navigateur y reprendrait la croix pour son curseur ;
 * - Select tenu une demi-seconde, ou Start tenu 1,5 s, ramène à la bibliothèque « Mes jeux », comme le bouton Quitter du jeu.
 */
(function () {
  var MENU = '/Abysses/jeux/', natif = navigator.getGamepads, active = -1, repos = {}, depuis = 0, parti = false, pastille = null, cacher = 0;
  function manettes() {
    var l;
    try { l = natif ? natif.call(navigator) : []; } catch (e) { return []; }
    return [].filter.call(l || [], function (m) { return m && m.connected; });
  }
  function appuye(m, i) { return !!m.buttons[i] && (m.buttons[i].pressed || m.buttons[i].value > 0.5); }
  /** Un bouton appuyé, ou un axe éloigné de sa position de départ. */
  function utilisee(m) {
    var r = repos[m.index];
    if (!r || r.id !== m.id) r = repos[m.index] = { id: m.id, axes: [].slice.call(m.axes) };
    return [].some.call(m.buttons, function (b) { return b.pressed; }) || [].some.call(m.axes, function (v, i) { return Math.abs(v - (r.axes[i] || 0)) > 0.5; });
  }
  function classees() {
    var l = manettes(), encore = l.filter(function (m) { return m.index === active && utilisee(m); })[0], m = encore || l.filter(utilisee)[0];
    if (m) active = m.index;
    return l.filter(function (n) { return n.index === active; }).concat(l.filter(function (n) { return n.index !== active; }));
  }
  if (natif) {
    try { Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: classees }); } catch (e) { navigator.getGamepads = classees; }
  }
  function surTele() { return !!window.TVBro || /\bTV\b|SmartTV|GoogleTV|BRAVIA|AFT[A-Z]/i.test(navigator.userAgent) || manettes().length > 0; }
  ['requestFullscreen', 'webkitRequestFullscreen'].forEach(function (nom) {
    var origine = Element.prototype[nom];
    if (!origine) return;
    Element.prototype[nom] = function () {
      return surTele() ? Promise.reject(new TypeError('Plein écran inutile sur téléviseur')) : origine.apply(this, arguments);
    };
  });
  function retour() {
    if (parti) return;
    parti = true;
    montrer('Retour à Mes jeux…', 1, 4000);
    // Une page neuve, et non la page précédente : un téléviseur rendrait celle-ci agrandie
    location.replace(MENU);
  }
  // Quitter un jeu ramène à la bibliothèque ; seul un jeu installé et ouvert directement se ferme vraiment
  var fermer = window.close;
  window.close = function () {
    var seul = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches, venu = false;
    try { venu = !!sessionStorage.getItem('mes-jeux'); } catch (e) { venu = false; }
    if (seul && !venu && !window.TVBro) fermer.call(window);
    else retour();
  };
  function montrer(texte, part, duree) {
    if (!document.body) return;
    if (!pastille) {
      pastille = document.createElement('button');
      pastille.type = 'button';
      pastille.id = 'retour-mes-jeux';
      pastille.tabIndex = -1;
      pastille.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:99999;padding:12px 24px;border:2px solid #7cc4fa;border-radius:30px;color:#fff;font:700 clamp(16px,1.5vw,26px) "Segoe UI",Roboto,Arial,sans-serif;cursor:pointer;max-width:94vw';
      ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup'].forEach(function (n) { pastille.addEventListener(n, function (e) { e.stopPropagation(); }); });
      pastille.addEventListener('click', function (e) {
        e.stopPropagation();
        retour();
      });
      document.body.appendChild(pastille);
    }
    pastille.hidden = false;
    pastille.style.display = 'block';
    if (pastille.textContent !== texte) pastille.textContent = texte;
    pastille.style.background = 'linear-gradient(90deg,#a85400 ' + part * 100 + '%,#00205b ' + part * 100 + '%)';
    cacher = performance.now() + duree;
  }
  function suivre(t) {
    requestAnimationFrame(suivre);
    var l = document.hidden ? [] : manettes(), select = l.some(function (m) { return appuye(m, 8); }), tenu = select || l.some(function (m) { return appuye(m, 9); }), duree = select ? 500 : 1500;
    if (!tenu) depuis = 0;
    else if (!depuis) depuis = t;
    if (tenu && !parti) {
      if (t - depuis > (select ? 80 : 350)) montrer('Garde appuyé : retour à Mes jeux', Math.min(1, (t - depuis) / duree), 300);
      if (t - depuis > duree) retour();
    }
    if (pastille && pastille.style.display !== 'none' && performance.now() > cacher) pastille.style.display = 'none';
  }
  requestAnimationFrame(suivre);
  // Dans TV Bro, un toucher vient du curseur : le jeu ne reçoit donc plus la manette, un bouton de sortie est proposé.
  if (window.TVBro) window.addEventListener('pointerdown', function () { setTimeout(function () { if (!parti) montrer('‹ Mes jeux', 0, 6000); }, 50); }, true);
  window.addEventListener('pageshow', function () {
    parti = false;
    depuis = 0;
  });
})();
