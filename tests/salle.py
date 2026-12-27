"""Parcours complet de la salle de backtest dans un navigateur (ordinateur et téléphone).
Depuis la racine : python3 -m http.server 8000 &   python3 tests/salle.py [dossier_captures]   (pip install playwright)
Variable URL_SALLE : tester une autre adresse (par exemple l'aperçu)."""
import datetime, json, os, sys
from playwright.sync_api import sync_playwright
CAP = sys.argv[1] if len(sys.argv) > 1 else None; URL = os.environ.get("URL_SALLE", "http://localhost:8000/#backtest"); errs = []; n = 0
def ok(c, t):
    global n; assert c, t; n += 1; print("OK ", t, flush=True)
with sync_playwright() as p:
    nav = p.chromium.launch(channel="chrome", args=["--use-gl=swiftshader"])
    def entrer(g):
        g.wait_for_function("typeof window.ouvrirBacktest==='function'"); g.evaluate("document.getElementById('bt').hidden&&ouvrirBacktest()"); g.wait_for_function("document.querySelector('#btPrix').textContent!=='—'"); g.wait_for_timeout(200)
    def ouvrir(w, h, prep=None, **k):
        c = nav.new_context(viewport={"width": w, "height": h}, accept_downloads=True, **k); g = c.new_page()
        if prep: c.add_init_script("if(!sessionStorage.fait){sessionStorage.fait=1;" + prep + "}")
        g.route("**/*", lambda r: r.continue_() if "localhost" in r.request.url else r.abort())
        g.on("pageerror", lambda e: errs.append(e.stack[:400]) if "THREE" not in str(e) else None); g.on("dialog", lambda d: errs.append("fenêtre du navigateur : " + d.message) or d.dismiss())
        g.goto(URL, wait_until="domcontentloaded"); entrer(g); return g
    g = ouvrir(1440, 900); cap = lambda x, q=None: CAP and (q or g).screenshot(path=f"{CAP}/{x}.png")
    LS = lambda k, d="null": json.loads(g.evaluate(f"localStorage.getItem('{k}')||'{d}'")); des = lambda a="US30": LS("bt.dessins.v1", "{}").get(a, []); J = lambda: LS("bt.journal.v1", "[]")
    heure = lambda: g.inner_text("#btHeure"); msg = lambda: g.inner_text("#btMsg"); z = g.locator("#btGraph").bounding_box(); X = lambda f: z["x"] + z["width"] * f; Y = lambda f: z["y"] + z["height"] * f
    pixels = lambda: g.evaluate("document.querySelector('#btGraph').toDataURL().slice(-6000)"); num = lambda q: float(g.inner_text(q).replace("\u202f", "").replace("\xa0", "").replace(" ", "").replace(",", "."))
    pan = lambda k: g.locator(f"[data-pan={k}][aria-pressed=false]").count() and g.click(f"[data-pan={k}]")
    def bouton_dialogue(oui=True): g.click(".bt-voile [type=submit]" if oui else ".bt-voile [data-non]")
    def suivre(m=120):
        for _ in range(m):
            if g.is_enabled("#btAchat2"): return
            g.click("#btSuivante")
        raise AssertionError("trade jamais fermé")
    ok(g.locator("#btPrixOrdre").is_hidden(), "prix de l'ordre caché au marché"); ok("16h45" in heure() and "17h30" in msg(), "octobre : départ avancé d'une heure (heure d'été à New York)"); cap("1-salle")
    ok(g.locator("#btActif option").count() == 5 and g.locator("#btSeance option").count() > 45, "5 actifs, plus de 45 séances")
    ok(num("#btPrix") - num("#btPrixV") == 3, "le prix d'achat inclut le spread")
    h = heure(); g.keyboard.press("ArrowRight"); ok(heure() != h, "flèche droite : +15 min")
    for tf in ("30", "60", "240", "1440", "15"): a = pixels(); g.click(f"[data-tf='{tf}']"); ok(pixels() != a, f"unité {tf} min")
    for t in ("creuses", "barres", "ligne", "bougies"): g.click("#btType"); a = pixels(); g.click(f"[data-type={t}]"); ok(pixels() != a, f"type {t}")
    # 19 outils de dessin
    def tirer(o, a, b): g.click(f"[data-outil={o}]"); g.mouse.move(X(a[0]), Y(a[1])); g.mouse.down(); g.mouse.move(X(b[0]), Y(b[1]), steps=4); g.mouse.up()
    nb = 0
    for o in ("fleche", "ligne", "rect", "cercle", "regression", "fibo", "rayon", "dates", "pinceau", "plagePrix"): tirer(o, (.5, .3 + nb * .03), (.68, .4)); nb += 1; assert len(des()) == nb, o; g.keyboard.press("Escape")
    for o in ("hligne", "vligne", "hrayon"): g.click(f"[data-outil={o}]"); g.mouse.click(X(.3), Y(.5)); nb += 1; assert len(des()) == nb, o; g.keyboard.press("Escape")
    g.click("[data-outil=chemin]"); [g.mouse.click(X(x), Y(y)) for x, y in ((.4, .6), (.5, .55), (.6, .65))]; g.keyboard.press("Enter"); nb += 1; g.keyboard.press("Escape")
    for o in ("canal", "barres"): g.click(f"[data-outil={o}]"); [g.mouse.click(X(x), Y(y)) for x, y in ((.45, .6), (.6, .55), (.7, .45))]; nb += 1; assert len(des()) == nb, o; g.keyboard.press("Escape")
    g.click("[data-outil=texte]"); g.mouse.click(X(.6), Y(.6)); g.keyboard.type("Support <b>"); g.keyboard.press("Enter"); g.wait_for_timeout(50); nb += 1
    ok(len(des()) == nb == 17 and des()[-1]["texte"] == "Support <b>", "les 17 outils de tracé (texte compris)"); g.keyboard.press("Escape"); cap("2-dessins")
    g.click("#btUndo"); ok(len(des()) == 16, "annuler"); g.click("#btRedo"); ok(len(des()) == 17, "rétablir")
    g.click("[data-tf='60']"); cap("3-dessins-1h"); g.click("[data-tf='15']")
    g.click("[data-act=vider]"); bouton_dialogue(False); ok(len(des()) == 17, "effacement refusé"); g.click("[data-act=vider]"); bouton_dialogue(); g.wait_for_timeout(50); ok(len(des()) == 0, "tout effacer")
    g.click("[data-outil=ligne]"); g.mouse.move(X(.4), Y(.4)); g.mouse.down(); g.mouse.move(X(.5), Y(.5)); g.keyboard.press("Escape"); g.mouse.move(X(.6), Y(.5)); g.mouse.up(); ok(len(des()) == 0 and g.locator("#bt").is_visible(), "Échap pendant un tracé")
    g.click("[data-outil=ligne]"); g.click("#btAimant"); g.mouse.click(X(.6), Y(.5)); g.mouse.click(X(.7), Y(.45)); g.click("#btAimant"); ok(len(des()) == 1, "aimant"); g.keyboard.press("Delete"); ok(len(des()) == 0, "touche Suppr")
    # déplacement et zoom à travers le calque de dessin
    a = pixels(); g.mouse.move(X(.5), Y(.5)); g.mouse.wheel(0, -400); g.wait_for_timeout(50); ok(pixels() != a, "zoom molette"); a = pixels(); g.mouse.down(); g.mouse.move(X(.8), Y(.5), steps=3); g.mouse.up(); ok(pixels() != a, "glisser le graphique")
    g.mouse.move(X(.985), Y(.4)); g.mouse.down(); g.mouse.move(X(.985), Y(.6), steps=3); g.mouse.up(); ok(g.get_attribute("#btAuto", "aria-pressed") == "false", "échelle des prix à la main"); g.click("#btAuto"); g.click("#btFin")
    for q in ("5", "30", "0"): g.click(f"[data-periode='{q}']")
    g.click("[data-tf='15']")
    # aucune fuite de la suite par les dessins
    jours = g.eval_on_selector_all("#btSeance option", "o=>o.map(x=>x.value)"); g.select_option("#btSeance", jours[20]); g.click("[data-outil=hligne]"); g.mouse.click(X(.5), Y(.5)); g.keyboard.press("Escape"); vu = des()[0]["vu"]; g.select_option("#btSeance", jours[1]); g.wait_for_timeout(50)
    ok(g.is_disabled("#btUndo") and g.evaluate("vu=>vu > Date.parse(document.querySelector('#btSeance').value)/1e3+86400", vu), "dessin d'une séance future : gardé, mais daté d'après"); g.click(f"[data-act=vider]"); bouton_dialogue(); g.select_option("#btSeance", jours[30]); ok("17h45" in heure(), "hiver : départ à 17h45")
    # indicateurs
    a = pixels(); g.click("#btInd")
    for k in ("sma", "asie", "ob", "sessions", "taux"): g.check(f"[data-ind={k}]"); g.wait_for_timeout(120)
    ok(pixels() != a, "7 indicateurs"); g.fill("[data-n=ema1]", "12"); g.keyboard.press("Tab"); g.wait_for_timeout(60); ok("EMA 12" in g.inner_text("#btLegInd"), "période réglable"); g.keyboard.press("Escape"); ok(g.locator("#btMenuInd").is_hidden() and g.locator("#bt").is_visible(), "Échap ferme d'abord le menu"); cap("4-indicateurs")
    for k in ("sma", "asie", "ob", "sessions", "taux"): g.click(f"[data-voir={k}]")
    # plan
    pan("plan"); g.fill("#btPlanNom", "OPR"); g.keyboard.press("Tab"); g.fill("#btPlanRegles", "Entrée : cassure puis pullback\nStop : bas du rectangle"); cap("5-plan"); pan("ordre"); g.select_option("#btSetup", "OPR"); ok("pullback" in g.inner_text("#btSetupRegles"), "règles du setup rappelées à l'ordre")
    # marché, frais, stop déplacé
    g.click("#btAchat2"); ok("stop" in msg(), "sans stop : refus"); g.click("[data-stop=bas]"); g.check("#btRespect"); ask = num("#btPrix"); g.click("#btAchat2"); ok(f"{ask + 1:.0f}" in g.inner_text("#btPos").replace("\u202f", "") and g.is_disabled("#btVente2"), "achat au prix acheteur, plus le glissement")
    s0 = float(g.input_value("#btNvStop")); g.fill("#btNvStop", str(s0 + 10)); g.click("#btBougerStop"); ok(float(g.input_value("#btNvStop")) == s0 + 10, "stop déplacé au clavier"); g.fill("#btNvStop", "99999"); g.click("#btBougerStop"); ok("bon côté" in msg(), "stop impossible refusé")
    g.click("#btSuivante"); cap("6-position"); suivre(); t = J()[-1]; ok(t["setup"] == "OPR" and t["regles"] is True and t["frais"] > 0 and t["tFin"] >= t["t"], "trade noté avec setup, règles et frais")
    # ordre limite : ligne tirée à la souris, déclenchement
    g.click("[data-ordre=limite]"); b = num("#btPrixV"); g.fill("#btPrixOrdre", str(b + 50)); g.fill("#btStop", str(b - 80)); g.click("#btAchat"); ok("se place" in msg(), "limite du mauvais côté refusée"); g.fill("#btPrixOrdre", str(b - 30)); g.click("#btAchat"); ok("en attente" in g.inner_text("#btPos"), "ordre limite en attente"); cap("7-limite")
    g.click("#btAnnulerOrdre"); ok("Aucune position" in g.inner_text("#btPos"), "ordre annulé"); g.fill("#btStop", str(b - 80)); g.click("#btAchat")
    trouve = None
    for k in range(10, 90):
        g.mouse.move(X(.88), Y(k / 100))
        if g.evaluate("document.querySelector('#btCalque').style.cursor") == "ns-resize": trouve = k / 100; break
    avant = g.inner_text("#btPos"); g.mouse.down(); g.mouse.move(X(.88), Y(trouve + .015), steps=3); g.mouse.up(); ok(trouve and g.inner_text("#btPos") != avant, "ligne tirée sur le graphique")
    for _ in range(150):
        if "en attente" not in g.inner_text("#btPos"): break
        g.click("#btSuivante")
    ok("en attente" not in g.inner_text("#btPos"), "ordre limite déclenché"); suivre(); k = len(J())
    g.click("[data-ordre=marche]"); g.click("[data-stop=haut]"); g.click("#btVente2"); g.click("#btCloturer"); ok(len(J()) == k + 1 and J()[-1]["r"] < 0, "vente clôturée aussitôt : les frais coûtent")
    # position dessinée → ordre
    g.click("[data-outil=long]"); g.mouse.click(X(.62), Y(.45)); g.click("[data-s=ordre]"); ok(g.input_value("#btPrixOrdre") != "" and abs(float(g.input_value("#btObjR")) - 2) < .1, "position dessinée envoyée dans l'ordre"); g.click("#btGraph", position={"x": 300, "y": 600}, force=True); g.click("[data-act=vider]"); bouton_dialogue(); g.click("[data-ordre=marche]")
    # journal
    pan("journal"); ok(g.locator("#btTab tbody tr").count() == len(J()) and "OPR" in g.inner_text("#btGroupes"), "journal par setup"); g.select_option("#btGroupe", "sens"); ok("Vente" in g.inner_text("#btGroupes"), "journal par sens"); g.select_option("#btGroupe", "setup"); g.locator("[data-regles]").first.click(); ok(J()[-1]["regles"] is True, "règles corrigées dans le journal"); cap("8-journal")
    with g.expect_download() as d: g.click("#btExport")
    ok("setup" in open(d.value.path(), encoding="utf-8").read(), "export CSV")
    g.locator("[data-revoir]").last.click(); g.wait_for_timeout(200); ok("Trade du" in msg(), "revoir un trade"); cap("9-revoir")
    g.click("[data-pan=solidite]"); g.select_option("#btSolSource", "regles"); g.click("#btSolidite"); g.wait_for_timeout(400); ok("trades testés" in g.inner_text("#btSolRes").lower(), "test de solidité : " + g.inner_text("#btSolRes .bt-tuile b >> nth=0") + " trades")
    # hasard et périodes
    g.click("#btHasard"); ok(g.locator("#btSeance").is_hidden() and "/" not in heure(), "séance au hasard, date cachée"); pan("ordre"); g.click("[data-stop=bas]"); g.click("#btAchat"); g.click("#btCloturer"); pan("journal"); ok("Date cachée" in g.locator("#btTab tbody tr").first.inner_text(), "le journal ne dévoile pas la date"); cap("10-hasard"); g.click("#btMystere"); ok("/" in heure(), "date révélée")
    pan("plan"); g.click("[data-mode=construire]"); a = g.locator("#btSeance option").count(); g.select_option("#btSeance", index=a - 1); pan("ordre"); g.click("[data-ordre=limite]"); g.fill("#btPrixOrdre", "100"); g.fill("#btStop", "50"); g.click("#btAchat"); h = heure()
    for _ in range(60): g.click("#btSuivante")
    ok("01h00" in heure() and "Fin de la séance" in msg() and "Aucune position" in g.inner_text("#btPos"), "fin de séance à la clôture de New York, ordre annulé"); g.click("[data-ordre=marche]"); pan("plan"); g.click("[data-mode=verifier]"); b = g.locator("#btSeance option").count(); ok(a + b == len(jours) and a > b and g.get_attribute("#btPlanRegles", "readonly") is not None, f"périodes séparées ({a} + {b}), règles figées")
    pan("ordre"); g.select_option("#btSetup", ""); g.click("[data-stop=bas]"); g.click("#btAchat"); ok("setup" in msg(), "vérification : setup obligatoire"); pan("plan"); g.click("[data-mode=tout]")
    # compte simulé
    pan("compte"); g.fill("#btPfJour", "1"); g.keyboard.press("Tab"); g.click("#btDefiGo"); cap("11-compte"); ok("Compte en cours" in g.inner_text("#btDefi"), "compte simulé démarré")
    for _ in range(12):
        if "perdu" in g.inner_text("#btDefi") or "réussi" in g.inner_text("#btDefi"): break
        pan("ordre"); g.click("[data-stop=bas]"); g.click("#btAchat"); suivre(); g.click("#btSeanceSuiv")
    pan("compte"); ok("perdu" in g.inner_text("#btDefi"), "limite du jour : compte perdu"); g.fill("#btRisque", "0.1"); g.keyboard.press("Tab"); ok("perdu" in g.inner_text("#btDefi"), "changer le risque ne ressuscite pas le compte"); g.fill("#btRisque", "1"); g.keyboard.press("Tab"); pan("ordre"); g.click("[data-stop=bas]"); g.click("#btAchat"); ok("Compte simulé perdu" in msg(), "plus d'ordre après la limite"); pan("compte"); cap("12-perdu"); g.click("#btDefiStop"); g.fill("#btPfJour", "5"); g.keyboard.press("Tab")
    # forex
    g.select_option("#btActif", "EURUSD"); g.wait_for_function("document.querySelector('#btNom').textContent.includes('EURUSD')"); ok("pip" in g.inner_text("#btFrais") and abs(num("#btPrix") - num("#btPrixV") - .00012) < 1e-6, "EURUSD : frais en pips"); pan("ordre"); g.click("[data-ordre=marche]"); g.click("[data-stop=bas]"); g.click("#btAchat"); g.click("#btSuivante"); cap("13-eurusd")
    if g.is_disabled("#btAchat2"):
        g.select_option("#btActif", "USDJPY"); bouton_dialogue(False); ok(g.input_value("#btActif") == "EURUSD", "changement d'actif annulé"); g.click("#btCloturer")
    # chargement lent : ni ordre perdu, ni dessins d'un autre actif effacés
    pan("ordre"); g.select_option("#btActif", "US30"); g.wait_for_timeout(200); g.route("**/USDCAD.json*", lambda q: None); g.select_option("#btActif", "USDCAD"); g.wait_for_timeout(150); ok(g.is_disabled("#btAchat2") and g.is_disabled("#btSuivante"), "ordres bloqués pendant le chargement"); g.unroute("**/USDCAD.json*"); g.select_option("#btActif", "US30"); g.wait_for_timeout(300); ok(g.is_enabled("#btAchat2"), "et débloqués ensuite")
    # imports
    t0 = datetime.datetime(2026, 6, 1); L = []; v = 1.27
    for i in range(3000):
        d = t0 + datetime.timedelta(minutes=15 * i); w = v + (((i * 7919) % 13) - 6) / 1e5; L.append(f"{d:%Y.%m.%d}\t{d:%H:%M}:00\t{v:.5f}\t{max(v,w)+.0001:.5f}\t{min(v,w)-.0001:.5f}\t{w:.5f}\t10"); v = w
    def importer(nom, lignes): g.set_input_files("#btFichier", {"name": nom, "mimeType": "text/csv", "buffer": "\n".join(lignes).encode()}); g.wait_for_timeout(700)
    importer("GBPUSD_M15.csv", L); ok("GBPUSD" in g.inner_text("#btNom") and "16h45" in heure(), "import MT5, heure d'été automatique"); importer("X_H1.csv", L[::4]); ok("M15" in msg() and "GBPUSD" in g.inner_text("#btNom"), "import H1 refusé clairement"); importer("<img src=x onerror=window.pirate=1>.csv", L); ok(g.evaluate("window.pirate") is None, "nom de fichier piégé sans effet")
    g.reload(wait_until="domcontentloaded"); entrer(g); ok(g.locator("#btActif option").count() == 7, "imports gardés après rechargement")
    g.click("#btX"); ok(g.locator("#bt").is_hidden(), "fermeture")
    # téléphone
    m = ouvrir(390, 844, has_touch=True, is_mobile=True); ok(m.evaluate("document.documentElement.scrollWidth<=innerWidth") and m.locator("#btGraph").bounding_box()["height"] > 450, "téléphone : pas de débordement"); m.tap("#btSuivante"); cap("14-tel", m)
    m.tap("[data-outil=ligne]"); q = m.locator("#btGraph").bounding_box(); m.touchscreen.tap(q["x"] + 60, q["y"] + 400); m.touchscreen.tap(q["x"] + 200, q["y"] + 330); ok(len(json.loads(m.evaluate("localStorage.getItem('bt.dessins.v1')||'{}'")).get("US30", [])) == 1, "dessin au doigt"); m.tap("[data-pan=ordre]"); cap("15-tel-ordre", m)
    # anciens réglages, ancien journal, dessins de la version en ligne, stockage abîmé
    v = ouvrir(1200, 800, """localStorage.setItem('bt.dessins.v1','{"US30":[null,{"vu":1},{"type":"hligne","pts":[{"t":1792500000,"p":48000}],"couleur":"#4d8dff","vu":1792500000}]}');localStorage.setItem('bt.affichage.v1','{"tf":7,"type":"x","ind":{"ema1":null}}');localStorage.setItem('bt.indicateurs.v1','{"ema1":null,"ob":{"actif":true}}');
      localStorage.setItem('bt.journal.v1','[{"id":1,"actif":"US30","seance":"2026-11-12","heure":"18h45","sens":1,"entree":47000,"stop":46900,"gestion":"opr","sortie":"stop","r":-1,"dec":0,"raison":"<img src=x onerror=window.pirate=1>"}]')"""); v.click("[data-pan=journal]"); ok(v.locator("#btTab tbody tr").count() == 1 and v.evaluate("window.pirate") is None and "actif" in v.evaluate("localStorage.getItem('bt.indicateurs.v1')"), "ancien journal lisible, stockage abîmé supporté")
    c = ouvrir(1024, 700); cap("16-petit", c)
    print("erreurs :", errs); ok(not errs, "aucune erreur"); print(n, "contrôles réussis"); nav.close()
