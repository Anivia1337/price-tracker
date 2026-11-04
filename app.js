// Price Tracker - holt die Liste von tracker.php (neben diesem Skript) und
// zeichnet sie in #liste. Laeuft eigenstaendig (index.php) oder eingebunden
// in eine andere Seite (teil.php + dieses Skript).
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const API = new URL("tracker.php", document.currentScript.src).pathname;

  // Hell/Dunkel nur auf der eigenen Seite - eingebunden macht das die Gastseite
  const thema = $("tracker-thema");
  if (thema) {
    try { const t = localStorage.getItem("deals-thema"); if (t) document.documentElement.dataset.theme = t; } catch (e) {}
    thema.addEventListener("click", () => {
      const dunkel = matchMedia("(prefers-color-scheme: dark)").matches;
      const jetzt = document.documentElement.dataset.theme || (dunkel ? "dark" : "light");
      const neu = jetzt === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = neu;
      try { localStorage.setItem("deals-thema", neu); } catch (e) {}
    });
  }

  const liste = $("liste");
  if (!liste) return;

  const leer = $("leer"), meldung = $("meldung"), form = $("neu"), anzahl = $("anzahl-ca");
  const vorlage = $("vorlage").content.firstElementChild;
  const SHOPS = {
    bestbuy: "Best Buy", cc: "Canada Computers", amazon: "Amazon.ca", amazon_us: "Amazon.com", amazon_mx: "Amazon.com.mx", amazon_br: "Amazon.com.br",
    amazon_de: "Amazon.de", amazon_fr: "Amazon.fr", amazon_it: "Amazon.it", amazon_nl: "Amazon.nl", amazon_be: "Amazon.com.be", amazon_se: "Amazon.se",
    ee_euronics: "Euronics", ee_arvutitark: "Arvutitark", ee_klick: "Klick", ee_photopoint: "Photopoint", ee_bauhof: "Bauhof", ee_apollo: "Apollo", ee_barbora: "Barbora",
  };
  const LAND = {
    bestbuy: "ca", cc: "ca", amazon: "ca", amazon_us: "us", amazon_mx: "mx", amazon_br: "br",
    amazon_de: "de", amazon_fr: "fr", amazon_it: "it", amazon_nl: "nl", amazon_be: "be", amazon_se: "se",
    ee_euronics: "ee", ee_arvutitark: "ee", ee_klick: "ee", ee_photopoint: "ee", ee_bauhof: "ee", ee_apollo: "ee", ee_barbora: "ee",
  };
  // Eintraege ohne "waehrung" sind aus der Zeit, als es nur kanadische Shops gab
  const formate = {};
  const geld = (e) => formate[e.waehrung || "CAD"] ||= new Intl.NumberFormat("en-CH", { style: "currency", currency: e.waehrung || "CAD" });
  const rel = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  function vor(ts) {
    const s = Math.round(ts - Date.now() / 1000);
    if (s > -3600) return rel.format(Math.round(s / 60), "minute");
    if (s > -86400) return rel.format(Math.round(s / 3600), "hour");
    return rel.format(Math.round(s / 86400), "day");
  }

  const tag = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
  const datum = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

  // Preisverlauf als Treppe auf echter Zeitachse: ein Preis gilt, bis der
  // naechste kommt. Die Achse reicht vom ersten Eintrag bis heute. Die Spanne
  // ist mindestens 2 % des Preises, sonst fuellen ein paar Cent die volle Hoehe.
  // Linie und Raster liegen im gestreckten SVG (0-100), alles Beschriftete ist
  // HTML und wird in % darueber gesetzt - so verzerrt die Breite keine Schrift.
  function kurve(fig, e, cad) {
    const v = e.verlauf || [];
    if (!v.length) { fig.remove(); return; }
    const q = (s) => fig.querySelector(s);
    const start = v[0][0], dauer = Math.max(Date.now() / 1000 - start, 1);
    const preise = v.map((s) => s[1]);
    const min = Math.min(...preise), max = Math.max(...preise);
    const spanne = Math.max(max - min, max * 0.02), lo = (min + max) / 2 - spanne / 2;
    const x = (t) => (t - start) / dauer * 100;
    const y = (p) => 88 - (p - lo) / spanne * 76;

    let d = "M0 " + y(v[0][1]).toFixed(2);
    v.slice(1).forEach((s) => { d += " H" + x(s[0]).toFixed(2) + " V" + y(s[1]).toFixed(2); });
    q(".linie").setAttribute("d", d + " H100");
    q(".kurve-punkt").style.top = y(v[v.length - 1][1]) + "%";

    const flach = min === max;
    fig.classList.toggle("flach", flach);
    q(".von").textContent = tag.format(start * 1000);
    q(".oben").textContent = cad.format(max);
    q(".unten").textContent = flach ? "" : cad.format(min);
    // Liegen die Werte fast gleich auf, ruecken nur die Beschriftungen auseinander
    q(".oben").style.top = (flach ? 50 : Math.min(y(max), 38)) + "%";
    q(".unten").style.top = Math.max(y(min), 62) + "%";
    fig.setAttribute("aria-label", flach
      ? "Price " + cad.format(max) + ", unchanged since " + datum.format(start * 1000)
      : "Price history since " + datum.format(start * 1000) + ": lowest " + cad.format(min) + ", highest " + cad.format(max) + ", now " + cad.format(preise[preise.length - 1]));

    const flaeche = q(".kurve-flaeche"), kreuz = q(".kurve-kreuz"), tip = q(".kurve-tip");
    flaeche.addEventListener("pointermove", (ev) => {
      const r = flaeche.getBoundingClientRect();
      const f = Math.min(Math.max((ev.clientX - r.left) / r.width, 0), 1);
      const t = start + f * dauer;
      const preis = v.filter((s) => s[0] <= t).pop()[1];
      kreuz.hidden = tip.hidden = false;
      kreuz.style.left = f * 100 + "%";
      tip.style.left = f * 100 + "%";
      tip.classList.toggle("links", f > 0.5);
      tip.querySelector("b").textContent = cad.format(preis);
      tip.querySelector("span").textContent = datum.format(t * 1000);
    });
    flaeche.addEventListener("pointerleave", () => { kreuz.hidden = tip.hidden = true; });
  }

  function zeile(e) {
    const li = vorlage.cloneNode(true);
    const cad = geld(e);
    const q = (s) => li.querySelector(s);
    li.dataset.land = LAND[e.shop] || "";
    li.dataset.search = ((e.titel || "") + " " + (SHOPS[e.shop] || "") + " " + e.ref).toLowerCase();
    q(".bild").href = q(".titel").href = e.url;
    if (e.bild) q("img").src = e.bild; else q("img").remove();
    q(".shop").textContent = SHOPS[e.shop] || e.shop;
    q(".titel").textContent = e.titel || e.ref;
    q(".stand").textContent = e.fehler ? e.fehler + " · showing last known price" : "checked " + vor(e.geprueft);
    if (e.fehler) { q(".stand").classList.add("fehler"); li.classList.add("veraltet"); }

    const v = e.verlauf || [];
    q(".jetzt").textContent = e.preis == null ? "–" : cad.format(e.preis);
    if (v.length) {
      const erster = v[0][1], d = e.preis - erster;
      const tief = Math.min(...v.map((x) => x[1]));
      q(".tief").textContent = "Lowest " + cad.format(tief);
      q(".diff").textContent = d === 0 ? "no change"
        : (d < 0 ? "▼ " : "▲ ") + cad.format(Math.abs(d)) + " (" + Math.round(Math.abs(d) / erster * 100) + "%)";
      q(".diff").classList.add(d < 0 ? "runter" : d > 0 ? "rauf" : "gleich");
      if (e.preis <= tief && v.length > 1) li.classList.add("tiefststand");
    }
    if (e.regulaer && e.preis && e.regulaer > e.preis) {
      const s = document.createElement("s");
      s.className = "regulaer";
      s.textContent = cad.format(e.regulaer);
      q(".jetzt").append(" ", s);
    }
    kurve(q(".kurve"), e, cad);
    q(".weg").addEventListener("click", () => entfernen(e, li));
    return li;
  }

  // Gastseite (z. B. die Laenderauswahl auf /deals) ueber Aenderungen informieren
  function melde(land) {
    document.dispatchEvent(new CustomEvent("tracker-geladen", { detail: { land } }));
  }

  function zaehlen() {
    leer.hidden = liste.children.length > 0;
    anzahl.textContent = liste.children.length || "";
  }

  function melden(text, fehler) {
    meldung.textContent = text;
    meldung.classList.toggle("fehler", !!fehler);
    meldung.hidden = !text;
  }

  async function api(daten) {
    const r = await fetch(API, daten ? { method: "POST", body: new URLSearchParams(daten) } : {});
    const j = await r.json().catch(() => ({ fehler: "Server did not answer (" + r.status + ")" }));
    if (!r.ok || j.fehler) throw new Error(j.fehler || r.status);
    return j;
  }

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const knopf = form.querySelector("button");
    knopf.disabled = true;
    melden("Fetching price …");
    try {
      const { eintrag, hinweis } = await api({ aktion: "neu", eingabe: form.eingabe.value, email: form.email.value });
      if (eintrag) { liste.prepend(zeile(eintrag)); zaehlen(); melde(LAND[eintrag.shop]); }
      form.reset();
      melden(hinweis || "");
    } catch (x) { melden(x.message, true); }
    knopf.disabled = false;
  });

  async function entfernen(e, li) {
    if (!confirm("Remove “" + (e.titel || e.ref) + "” from the list?")) return;
    try { await api({ aktion: "weg", id: e.id }); li.remove(); zaehlen(); melde(); }
    catch (x) { melden(x.message, true); }
  }

  api().then((j) => {
    liste.replaceChildren(...j.produkte.map(zeile));
    zaehlen();
    melde();
  }).catch((x) => melden(x.message, true));
})();
