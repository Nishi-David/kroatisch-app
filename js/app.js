import * as D from "./daten.js";
import * as S from "./stimme.js";
import { VERSION } from "./version.js";
import { pruefe, loesungsListe, markiereUnterschiede } from "./pruefen.js";

const $ = (sel, el = document) => el.querySelector(sel);
const app = $("#app");
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const mischen = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);

// ---------- Vorlese-Knöpfe überall ----------
document.addEventListener("click", e => {
  const k = e.target.closest("[data-sag]");
  if (k) { e.preventDefault(); S.sprich(k.dataset.sag, k.hasAttribute("data-langsam")); }
});
const lautKnoepfe = text => `<span class="laut-gruppe"><button class="laut" data-sag="${esc(text)}" aria-label="Vorlesen">🔊</button><button class="laut" data-sag="${esc(text)}" data-langsam aria-label="Langsam vorlesen">🐢</button></span>`;

function wortKarte(w) {
  const std = w.std && w.std !== w.hr ? `<div class="std">Standard: <b>${esc(w.std)}</b> ${lautKnoepfe(w.std)}</div>` : "";
  const region = w.split ? `<div class="region">🌊 <b>Split/Dalmatien:</b> ${w.split}</div>` : "";
  const unsicher = w.unsicher ? `<div class="unsicher">⚠️ Unsicher – bitte nachfragen: ${esc(w.unsicher === true ? "" : w.unsicher)}</div>` : "";
  const notiz = w.notiz ? `<div class="notiz">${w.notiz}</div>` : "";
  const bsp = (w.beispiele || []).map(b => `<div class="beispiel">${lautKnoepfe(b.hr)} <b>${esc(b.hr)}</b> <span class="de">${esc(b.de)}</span></div>`).join("");
  return `<div class="karte wort">
    <div class="hr-gross">${esc(w.hr)}</div>
    <div class="knopfreihe">${lautKnoepfe(w.hr)}</div>
    ${std}<div class="de-gross">${esc(w.de)}</div>${notiz}${bsp}${region}${unsicher}</div>`;
}

// =====================================================================
// Router
// =====================================================================
window.addEventListener("hashchange", zeige);
async function zeige() {
  S.stopp();
  const [seite, arg] = location.hash.slice(1).split("/");
  document.body.dataset.seite = seite || "pfad";
  try {
    if (seite === "lektion") return await lektionStarten(arg);
    if (seite === "wiederholen") return await wiederholen();
    if (seite === "woerter") return await woerterSeite();
    if (seite === "mehr") return mehrSeite();
    if (seite === "pruefliste") return await prueflisteSeite();
    return await pfadSeite();
  } catch (err) {
    app.innerHTML = `<div class="karte fehler">❌ Fehler: ${esc(err.message)}<br><a href="#">Zurück</a></div>`;
    console.error(err);
  }
}

function navLeiste() {
  const n = D.faellige().length;
  return `<nav class="unten">
    <a href="#" class="${document.body.dataset.seite === "pfad" ? "an" : ""}">🗺️<span>Lernen</span></a>
    <a href="#wiederholen">🔁<span>Wiederholen</span>${n ? `<i class="badge">${n}</i>` : ""}</a>
    <a href="#woerter" class="${document.body.dataset.seite === "woerter" ? "an" : ""}">📖<span>Wörter</span></a>
    <a href="#mehr" class="${document.body.dataset.seite === "mehr" ? "an" : ""}">⚙️<span>Mehr</span></a>
  </nav>`;
}
function kopf(titel) {
  return `<header class="kopf"><div class="titel">${titel}</div>
    <div class="werte"><span title="Tage am Stück">🔥 ${D.streak()}</span><span title="Punkte">⭐ ${D.stand.xp}</span></div></header>`;
}

// =====================================================================
// Lernpfad
// =====================================================================
async function pfadSeite() {
  const idx = await D.ladeIndex();
  const n = D.faellige().length;
  let offen = true;
  const knoten = idx.lektionen.map((l, i) => {
    const fertig = !!D.stand.erledigt[l.id];
    const status = fertig ? "fertig" : offen ? "aktuell" : "gesperrt";
    if (!fertig) offen = false;
    const begonnen = D.stand.fortschritt[l.id] ? `<small>angefangen</small>` : "";
    return `<a class="knoten ${status}" style="--x:${[0, 60, 0, -60][i % 4]}px; --farbe:${l.farbe}" href="${status === "gesperrt" ? "#" : "#lektion/" + l.id}" data-gesperrt="${status === "gesperrt"}">
      <span class="kreis">${fertig ? "✓" : status === "gesperrt" ? "🔒" : l.icon}</span>
      <span class="name">${esc(l.titel)}${begonnen}</span></a>`;
  }).join("");
  app.innerHTML = `${kopf("Kroatisch")}
    <main>
      <div class="karte heute">
        <div class="heute-zeile">${D.heuteGelernt() ? "🎉 Heute schon gelernt!" : "📅 Heute noch nicht gelernt"}</div>
        ${n ? `<a class="btn gruen" href="#wiederholen">🔁 ${n} ${n === 1 ? "Wort" : "Wörter"} fällig – wiederholen</a>`
            : `<div class="hinweis">✅ Keine Wörter fällig. Mach mit der nächsten Lektion weiter.</div>`}
      </div>
      <div class="pfad">${knoten}</div>
      <p class="hinweis mitte">Weitere Lektionen folgen.</p>
    </main>${navLeiste()}`;
  app.querySelectorAll('[data-gesperrt="true"]').forEach(a => a.onclick = e => {
    e.preventDefault(); toast("🔒 Schließ zuerst die Lektion davor ab – jede Lektion baut auf der vorherigen auf.");
  });
}

function toast(text) {
  const t = document.createElement("div"); t.className = "toast"; t.textContent = text;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
}

// =====================================================================
// Lektion
// =====================================================================
async function lektionStarten(id) {
  const lek = await D.ladeLektion(id);
  const fp = D.stand.fortschritt[id];
  const reihe = lek.schritte.map((_, i) => i);
  const zustand = { lek, reihe, pos: fp && fp.pos < reihe.length ? fp.pos : 0, extra: [], fehler: 0 };
  schrittZeigen(zustand);
}

function rahmen(zustand, inhalt, titel) {
  const gesamt = zustand.reihe.length + zustand.extra.length;
  const pct = Math.round((zustand.pos / Math.max(gesamt, 1)) * 100);
  app.innerHTML = `<header class="lektion-kopf"><a href="#" class="zu" aria-label="Schließen">✕</a>
      <div class="balken"><div style="width:${pct}%"></div></div></header>
    <main class="buehne">${titel ? `<h2 class="aufgabe">${titel}</h2>` : ""}${inhalt}</main>
    <footer class="fuss" id="fuss"></footer>`;
  window.scrollTo(0, 0);
}
function fuss(html) { $("#fuss").innerHTML = html; return $("#fuss"); }

function weiter(zustand) {
  zustand.pos++;
  const alle = [...zustand.reihe, ...zustand.extra];
  if (zustand.pos >= alle.length) return lektionFertig(zustand);
  if (zustand.pos <= zustand.reihe.length) { D.stand.fortschritt[zustand.lek.id] = { pos: Math.min(zustand.pos, zustand.reihe.length) }; D.speichern(); }
  schrittZeigen(zustand);
}
function weiterKnopf(zustand, text = "Weiter") {
  const f = fuss(`<button class="btn" id="weiter">${text}</button>`);
  $("#weiter", f).onclick = () => weiter(zustand);
}

function schrittZeigen(zustand) {
  const alle = [...zustand.reihe, ...zustand.extra];
  const s = zustand.lek.schritte[alle[zustand.pos]];
  const wort = id => zustand.lek.woerter.find(w => w.id === id) || (() => { throw new Error("Wort fehlt: " + id); })();
  switch (s.typ) {
    case "info": case "grammatik":
      rahmen(zustand, `<div class="karte ${s.typ}">${s.typ === "grammatik" ? '<div class="etikett">📐 Grammatik</div>' : ""}<h3>${s.titel}</h3>${s.html}</div>`);
      return weiterKnopf(zustand);
    case "alphabet":
      rahmen(zustand, alphabetHtml(zustand.lek, s), s.titel);
      return weiterKnopf(zustand);
    case "neu": {
      const w = wort(s.wort);
      rahmen(zustand, wortKarte(w), "Neues Wort");
      S.sprich(w.hr);
      return weiterKnopf(zustand);
    }
    case "hoeren": return hoerenSchritt(zustand, s);
    case "schreiben": return schreibSchritt(zustand, s);
    case "sprechen": return sprechSchritt(zustand, s);
    case "dialog": return dialogSchritt(zustand, s);
    default: rahmen(zustand, `Unbekannter Schritt: ${esc(s.typ)}`); weiterKnopf(zustand);
  }
}

function wiederholenSpaeter(zustand) {
  const alle = [...zustand.reihe, ...zustand.extra];
  const idx = alle[zustand.pos];
  if (zustand.extra.filter(x => x === idx).length < 1) zustand.extra.push(idx);
  zustand.fehler++;
}

// ---------- Alphabet-Tafel ----------
function alphabetHtml(lek, s) {
  const gruppen = s.gruppen || lek.gruppen;
  const zeichen = lek.buchstaben.filter(b => !s.nur || s.nur.includes(b.gruppe));
  const legende = Object.entries(gruppen).filter(([k]) => !s.nur || s.nur.includes(k))
    .map(([k, g]) => `<span class="leg g-${k}">${esc(g)}</span>`).join("");
  return `${s.html || ""}<div class="legende">${legende}</div>
    <div class="abc">${zeichen.map(b => `<button class="buchstabe g-${b.gruppe}" data-sag="${esc(b.bsp)}">
      <span class="b">${esc(b.b)}</span><span class="laut-text">${esc(b.laut)}</span>
      <span class="bsp">${esc(b.bsp)} <i>${esc(b.de)}</i></span></button>`).join("")}</div>
    <p class="hinweis">Tippe auf einen Buchstaben, um das Beispielwort zu hören.</p>`;
}

// ---------- Hören & auswählen ----------
function hoerenSchritt(zustand, s) {
  const opts = mischen(s.optionen.map((o, i) => ({ o, richtig: i === 0 })));
  rahmen(zustand, `<div class="karte mitte">
      <button class="riesen-laut" data-sag="${esc(s.hr)}">🔊</button>
      <button class="laut klein" data-sag="${esc(s.hr)}" data-langsam>🐢 langsam</button>
      ${s.de ? `<p class="bedeutung">Bedeutung: <b>${esc(s.de)}</b></p>` : ""}
    </div>
    <div class="optionen">${opts.map((x, i) => `<button class="option" data-i="${i}">${esc(x.o)}</button>`).join("")}</div>
    <div id="rueck"></div>`, s.frage || "Was hörst du?");
  S.sprich(s.hr);
  let versuche = 0;
  fuss("");
  app.querySelectorAll(".option").forEach(b => b.onclick = () => {
    const x = opts[b.dataset.i];
    if (x.richtig) {
      b.classList.add("richtig");
      $("#rueck").innerHTML = `<div class="rueck gut">✅ Richtig! ${s.erklaerung || ""}</div>`;
      app.querySelectorAll(".option").forEach(o => o.disabled = true);
      return weiterKnopf(zustand);
    }
    versuche++; b.classList.add("falsch"); b.disabled = true;
    if (versuche < 2) {
      $("#rueck").innerHTML = `<div class="rueck mittel">🟠 Nicht ganz. ${s.hinweis || "Hör noch einmal genau hin – auch langsam."}</div>`;
      S.sprich(s.hr, true);
    } else {
      const r = [...app.querySelectorAll(".option")].find(o => opts[o.dataset.i].richtig);
      r.classList.add("richtig");
      app.querySelectorAll(".option").forEach(o => o.disabled = true);
      $("#rueck").innerHTML = `<div class="rueck schlecht">💡 Richtig ist: <b>${esc(s.optionen[0])}</b>. ${s.erklaerung || ""} Kommt am Ende noch einmal.</div>`;
      wiederholenSpaeter(zustand); weiterKnopf(zustand);
    }
  });
}

// ---------- Selbst formulieren (tippen oder sprechen) ----------
function eingabeHtml() {
  return `<div class="eingabe">
    <textarea id="antwort" rows="2" lang="hr" autocapitalize="sentences" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Auf Kroatisch schreiben …"></textarea>
    <div class="sonder">${["č", "ć", "đ", "dž", "š", "ž"].map(z => `<button data-z="${z}">${z}</button>`).join("")}
      ${S.kannErkennen ? `<button class="mikro" id="mikro" aria-label="Sprechen">🎤</button>` : ""}</div>
    <div id="mikroStatus" class="hinweis"></div>
  </div><div id="rueck"></div>`;
}

// Bindet Tippen/Sprechen/Prüfen an. fertig(ergebnis: {gewusst, loesung}) wird nach Abschluss aufgerufen.
function eingabeBinden(s, ziel, fertig) {
  const feld = $("#antwort", ziel);
  let versuche = 0, erledigt = false;
  const liste = loesungsListe(s.loesungen);
  ziel.querySelectorAll("[data-z]").forEach(b => b.onclick = () => {
    const p = feld.selectionStart ?? feld.value.length;
    feld.value = feld.value.slice(0, p) + b.dataset.z + feld.value.slice(feld.selectionEnd ?? p);
    feld.focus(); feld.selectionStart = feld.selectionEnd = p + b.dataset.z.length;
  });
  const mikro = $("#mikro", ziel);
  if (mikro) mikro.onclick = async () => {
    if (S.erkenntGerade()) { S.erkenne(); return; }
    mikro.classList.add("an"); $("#mikroStatus", ziel).textContent = "👂 Ich höre zu … (nochmal tippen = Stopp)";
    const zielWoerter = liste[0].anzeige.replace(/\{name\}/g, "").split(/\s+/);
    const erg = await S.erkenne({ zielWoerter, beiZwischenstand: t => feld.value = t });
    mikro.classList.remove("an");
    if (!erg) return;
    if (erg.fehler && !erg.texte.length) { $("#mikroStatus", ziel).textContent = "❌ " + (S.FEHLER[erg.fehler] || erg.fehler); return; }
    const passend = erg.texte.find(t => pruefe(t, s.loesungen).status === "richtig");
    feld.value = passend || erg.texte[0] || "";
    $("#mikroStatus", ziel).textContent = erg.texte.length ? "Erkannt – prüfe oder korrigiere den Text." : "Nichts verstanden – versuch es nochmal.";
  };

  const knopf = (html) => { const f = fuss(html); return f; };
  const zeigeLoesung = (text, klasse, kopfzeile, gewusst) => {
    erledigt = true; feld.disabled = true;
    const andere = liste.filter(l => !l.norm.includes("{name}") && l.anzeige !== text).slice(0, 3).map(l => esc(l.anzeige));
    $("#rueck", ziel).innerHTML = `<div class="rueck ${klasse}">${kopfzeile}
      <div class="loesung">${lautKnoepfe(text.replace(/…/g, ""))} <b>${klasse === "mittel" && s._fastHtml ? s._fastHtml : esc(text)}</b></div>
      ${andere.length ? `<div class="auch">Auch richtig: ${andere.join(" · ")}</div>` : ""}
      ${s.audio && s.de ? `<div class="erkl">📖 ${esc(text)} = ${esc(s.de)}</div>` : ""}
      ${s.erklaerung ? `<div class="erkl">${s.erklaerung}</div>` : ""}</div>`;
    S.sprich(text.replace(/…/g, ""));
    fertig({ gewusst, loesung: text });
  };
  const pruefen = () => {
    if (erledigt) return;
    const erg = pruefe(feld.value, s.loesungen);
    if (erg.status === "leer") { feld.focus(); return; }
    versuche++;
    if (erg.status === "richtig") return zeigeLoesung(erg.loesung, "gut", "✅ Richtig!", versuche === 1);
    if (erg.status === "fast") {
      s._fastHtml = erg.grund === "zeichen" ? markiereUnterschiede(feld.value, erg.loesung) : null;
      return zeigeLoesung(erg.loesung, "mittel", erg.grund === "zeichen" ? "🟡 Fast richtig! Achte auf die Häkchen:" : "🟡 Fast – nur ein kleiner Tippfehler:", versuche === 1);
    }
    if (versuche >= 2) return zeigeLoesung(liste[0].anzeige, "schlecht", "💡 So geht's:", false);
    // erster Fehler → nur Hinweis
    const nae = erg.naechste;
    const geruest = nae.woerter.map(w => w.wort === "{name}" ? "<i>(Name)</i>" : w.ok ? `<span class="ok">${esc(w.wort)}</span>` : `<span class="luecke">${"＿".repeat(Math.min(Math.max(w.wort.length, 2), 6))}</span>`).join(" ");
    const klitik = erg.klitikon ? `<div>⚠️ „${esc(erg.klitikon)}“ darf nie am Satzanfang stehen. Stell etwas davor (z. B. „ja“) oder schieb es nach hinten.</div>` : "";
    $("#rueck", ziel).innerHTML = `<div class="rueck mittel">🟠 Noch nicht ganz. ${klitik}
      ${s.hinweis ? `<div>💡 ${s.hinweis}</div>` : ""}
      ${nae.anteil >= 1 ? `<div>🔀 Deine Wörter stimmen – nur die <b>Reihenfolge</b> nicht.</div>`
        : nae.anteil > 0 ? `<div class="geruest">Diese Wörter hast du schon richtig: ${geruest}</div>` : `<div>Probier es mit den Wörtern aus dieser Lektion.</div>`}</div>`;
    const f = knopf(`<div class="reihe"><button class="btn hell" id="loesungZeigen">Lösung zeigen</button><button class="btn" id="pruefen">Nochmal prüfen</button></div>`);
    $("#pruefen", f).onclick = pruefen;
    $("#loesungZeigen", f).onclick = () => { versuche = 2; zeigeLoesung(liste[0].anzeige, "schlecht", "💡 So geht's:", false); };
  };
  const f = knopf(`<button class="btn" id="pruefen">Prüfen</button>`);
  $("#pruefen", f).onclick = pruefen;
  feld.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); pruefen(); } });
}

function schreibSchritt(zustand, s) {
  const aufgabe = s.audio
    ? `<div class="karte mitte"><button class="riesen-laut" data-sag="${esc(s.hr)}">🔊</button><button class="laut klein" data-sag="${esc(s.hr)}" data-langsam>🐢 langsam</button>${s.de ? `<p class="bedeutung">Bedeutung: <b>${esc(s.de)}</b></p>` : ""}<p class="hinweis">Schreib auf, was du hörst.</p></div>`
    : `<div class="karte aufgabe-karte"><div class="de-gross">${esc(s.de)}</div>${s.tipp ? `<div class="hinweis">${s.tipp}</div>` : ""}</div>`;
  rahmen(zustand, aufgabe + eingabeHtml(), s.audio ? "Diktat" : "Sag es auf Kroatisch");
  if (s.audio) S.sprich(s.hr);
  eingabeBinden(s, app, erg => {
    if (!erg.gewusst) wiederholenSpaeter(zustand);
    else D.aktivHeute(2);
    weiterKnopf(zustand);
  });
}

// ---------- Nachsprechen ----------
function sprechSchritt(zustand, s) {
  rahmen(zustand, `<div class="karte mitte">
      <div class="hr-gross">${esc(s.hr)}</div>${s.std ? `<div class="std">Standard: ${esc(s.std)}</div>` : ""}
      <div class="de-gross">${esc(s.de || "")}</div>
      <div class="knopfreihe">${lautKnoepfe(s.hr)}</div></div>
    ${S.kannErkennen ? `<button class="btn gruen" id="nachsprechen">🎤 Nachsprechen</button>` : `<p class="hinweis">Spracherkennung geht nur in Safari mit Internet. Sprich trotzdem laut nach!</p>`}
    <div id="woerter" class="woerter-markiert"></div>
    <p class="hinweis">Die Erkennung prüft nur, ob man dich <b>versteht</b> – nicht deinen Akzent. Vergleiche dafür deine Aufnahme:</p>
    ${S.kannAufnehmen ? `<div class="reihe"><button class="btn hell" id="aufnahme">⏺ Aufnehmen</button><button class="btn hell" id="nurIch" disabled>▶︎ Nur ich</button></div>
      <button class="btn hell" id="vergleich" disabled>🔁 Original, dann ich</button>` : ""}`,
    "Sprich nach");
  S.sprich(s.hr);
  const nk = $("#nachsprechen");
  if (nk) nk.onclick = async () => {
    if (S.erkenntGerade()) { S.erkenne(); return; }
    nk.textContent = "👂 Ich höre zu … (Stopp)"; nk.classList.add("pulsiert");
    const erg = await S.erkenne({ zielWoerter: s.hr.split(/\s+/), beiZwischenstand: t => $("#woerter").textContent = t });
    nk.textContent = "🎤 Nochmal"; nk.classList.remove("pulsiert");
    if (!erg) return;
    if (erg.fehler && !erg.texte.length) { $("#woerter").innerHTML = `<div class="rueck schlecht">❌ ${esc(S.FEHLER[erg.fehler] || erg.fehler)}</div>`; return; }
    const m = S.markiereWoerter(s.hr, erg.texte);
    const alle = m.every(x => x.stufe !== "nein"), exakt = m.every(x => x.stufe === "ja");
    const symbol = { ja: "✓", fast: "≈", nein: "✗" };
    const gehoert = erg.texte.length ? `<div class="hinweis">Gehört wurde: „${esc(erg.texte[0])}“</div>` : "";
    $("#woerter").innerHTML = m.map(x => `<span class="wortchip ${x.stufe}">${symbol[x.stufe]} ${esc(x.wort)}</span>`).join("") + gehoert
      + `<div class="hinweis">${exakt ? "🎉 Alles verstanden!"
        : alle ? "🎉 Verstanden! ≈ heißt: Die Erkennung hat eine ähnliche Schreibweise notiert – das ist normal."
        : "Rot = nicht verstanden. Hör dir das Wort langsam an und versuch es nochmal.<br>💡 Einzelne Wörter sind für die Erkennung schwer, weil der Satzzusammenhang fehlt. Wenn eine Muttersprachlerin sagt, dass es passt, ist es richtig."}</div>`
      + (alle ? "" : `<button class="btn hell klein" id="selbst">👍 Ich habe es richtig gesagt</button>`);
    if (alle) D.aktivHeute(2);
    const sb = $("#selbst");
    if (sb) sb.onclick = () => { D.aktivHeute(2); sb.outerHTML = `<div class="rueck gut">👍 Notiert. Weiter so!</div>`; };
  };
  const ak = $("#aufnahme");
  if (ak) ak.onclick = async () => {
    try {
      const laeuft = await S.aufnahmeUmschalten(() => { ak.textContent = "⏺ Neu aufnehmen"; ak.classList.remove("pulsiert"); $("#vergleich").disabled = false; $("#nurIch").disabled = false; });
      if (laeuft) { ak.textContent = "⏹ Stopp"; ak.classList.add("pulsiert"); }
    } catch (e) { toast("Kein Mikrofon-Zugriff: " + e.name); }
  };
  const vg = $("#vergleich");
  if (vg) vg.onclick = () => S.vergleiche(s.hr).catch(e => toast("Abspielen fehlgeschlagen: " + e.message));
  const ni = $("#nurIch");
  if (ni) ni.onclick = () => S.spieleAufnahme().catch(e => toast("Abspielen fehlgeschlagen: " + e.message));
  weiterKnopf(zustand);
}

// ---------- Dialog ----------
function dialogSchritt(zustand, s) {
  rahmen(zustand, `<div class="karte"><div class="hinweis">${s.situation || ""}</div><div id="chat" class="chat"></div></div><div id="aktuell"></div>`, s.titel || "Dialog");
  const chat = $("#chat"), aktuell = $("#aktuell");
  let i = 0, fehlerImDialog = false;
  const gesprochen = [];
  const naechste = async () => {
    if (i >= s.zeilen.length) {
      aktuell.innerHTML = `<button class="btn hell" id="nochmal">▶︎ Ganzen Dialog anhören</button>`;
      $("#nochmal").onclick = async () => { for (const t of gesprochen) { await S.sprich(t); await new Promise(r => setTimeout(r, 350)); } };
      if (fehlerImDialog) wiederholenSpaeter(zustand);
      return weiterKnopf(zustand);
    }
    const z = s.zeilen[i++];
    if (z.wer !== "du") {
      chat.insertAdjacentHTML("beforeend", `<div class="blase links"><div class="wer">${esc(z.wer)}</div>${lautKnoepfe(z.hr)} <b>${esc(z.hr)}</b><div class="de">${esc(z.de)}</div></div>`);
      gesprochen.push(z.hr);
      fuss("");
      await S.sprich(z.hr);
      return naechste();
    }
    aktuell.innerHTML = `<div class="karte aufgabe-karte"><div class="etikett">Du bist dran</div><div class="de-gross klein">${esc(z.de)}</div></div>${eingabeHtml()}`;
    eingabeBinden(z, aktuell, erg => {
      if (!erg.gewusst) fehlerImDialog = true;
      const f = fuss(`<button class="btn" id="dweiter">Weiter im Dialog</button>`);
      $("#dweiter", f).onclick = () => {
        chat.insertAdjacentHTML("beforeend", `<div class="blase rechts"><div class="wer">Du</div><b>${esc(erg.loesung)}</b></div>`);
        if (!erg.loesung.includes("…")) gesprochen.push(erg.loesung);
        aktuell.innerHTML = ""; naechste();
      };
    });
  };
  naechste();
}

// ---------- Ende der Lektion ----------
function lektionFertig(zustand) {
  const lek = zustand.lek;
  D.lektionAbschliessen(lek);
  const videos = (lek.videos || []).map(v => `<a class="video" href="${esc(v.url)}" target="_blank" rel="noopener">▶️ ${esc(v.titel)}<small>${esc(v.hinweis || "")}</small></a>`).join("");
  app.innerHTML = `<main class="buehne fertig-seite">
    <div class="konfetti">🎉</div><h2>Lektion geschafft!</h2>
    <p>${esc(lek.titel)} – ${zustand.fehler ? `${zustand.fehler}× nachgeübt, gut gemacht.` : "ohne Fehler! 💪"}</p>
    <div class="karte">⭐ +20 Punkte · 🔥 ${D.streak()} ${D.streak() === 1 ? "Tag" : "Tage"} am Stück
      ${lek.woerter?.length ? `<div class="hinweis">${lek.woerter.filter(w => !w.keinTraining).length} Wörter kommen ab morgen in die Wiederholung.</div>` : ""}</div>
    ${videos ? `<div class="karte"><h3>Zum Vertiefen</h3>${videos}</div>` : ""}
    <a class="btn" href="#">Zum Lernpfad</a></main>`;
}

// =====================================================================
// Wiederholen (Spaced Repetition)
// =====================================================================
async function wiederholen() {
  const lektionen = await D.alleLektionen();
  const finde = schluessel => {
    const [lid, wid] = schluessel.split(":");
    const l = lektionen.find(l => l.id === lid);
    return l && l.woerter.find(w => w.id === wid);
  };
  const reihe = mischen(D.faellige()).slice(0, 20).filter(finde);
  if (!reihe.length) {
    app.innerHTML = `${kopf("Wiederholen")}<main><div class="karte mitte"><div class="konfetti">✅</div>
      <h3>Heute ist nichts fällig.</h3><p class="hinweis">Wörter aus abgeschlossenen Lektionen tauchen hier in wachsenden Abständen wieder auf (1, 2, 4, 8 … Tage).</p>
      <a class="btn" href="#">Zum Lernpfad</a></div></main>${navLeiste()}`;
    return;
  }
  const zustand = { reihe, pos: 0, nochmal: [], ergebnisse: {} };
  const frage = () => {
    const alle = [...zustand.reihe, ...zustand.nochmal];
    if (zustand.pos >= alle.length) {
      D.aktivHeute(5);
      app.innerHTML = `<main class="buehne fertig-seite"><div class="konfetti">💪</div><h2>Wiederholung fertig!</h2>
        <p>${Object.values(zustand.ergebnisse).filter(Boolean).length} von ${zustand.reihe.length} auf Anhieb gewusst.</p>
        <a class="btn" href="#">Zum Lernpfad</a></main>`;
      return;
    }
    const k = alle[zustand.pos], w = finde(k);
    const pct = Math.round(zustand.pos / alle.length * 100);
    app.innerHTML = `<header class="lektion-kopf"><a href="#" class="zu">✕</a><div class="balken"><div style="width:${pct}%"></div></div></header>
      <main class="buehne"><h2 class="aufgabe">Wie heißt das auf Kroatisch?</h2>
      <div class="karte aufgabe-karte"><div class="de-gross">${esc(w.de)}</div>${w.trainingsTipp ? `<div class="hinweis">${esc(w.trainingsTipp)}</div>` : ""}</div>
      ${eingabeHtml()}</main><footer class="fuss" id="fuss"></footer>`;
    const loesungen = [w.hr, w.std, ...(w.akzeptiert || [])].filter(Boolean);
    const schritt = { loesungen, hinweis: `Es beginnt mit „${w.hr.slice(0, 2)}…“.`, erklaerung: w.std && w.std !== w.hr ? `Alltag: <b>${esc(w.hr)}</b> · Standard: <b>${esc(w.std)}</b>` : "" };
    eingabeBinden(schritt, app, erg => {
      if (!(k in zustand.ergebnisse)) { zustand.ergebnisse[k] = erg.gewusst; D.wortBewerten(k, erg.gewusst); }
      if (!erg.gewusst && !zustand.nochmal.includes(k)) zustand.nochmal.push(k);
      const f = fuss(`<button class="btn" id="weiter">Weiter</button>`);
      $("#weiter", f).onclick = () => { zustand.pos++; frage(); };
    });
  };
  frage();
}

// =====================================================================
// Wörter
// =====================================================================
async function woerterSeite() {
  const lektionen = await D.alleLektionen();
  const teile = lektionen.filter(l => D.stand.erledigt[l.id] && l.woerter?.length).map(l => `
    <h3>${esc(l.titel)}</h3>${l.woerter.map(w => {
      const st = D.stand.woerter[D.wortSchluessel(l.id, w.id)];
      const punkte = st ? "●".repeat(Math.min(st.fach, 7)) + "○".repeat(Math.max(0, 7 - st.fach)) : "";
      return `<div class="wortzeile">${lautKnoepfe(w.hr)}<div class="wz-text"><b>${esc(w.hr)}</b>${w.std && w.std !== w.hr ? ` <small>(${esc(w.std)})</small>` : ""}${w.unsicher ? " ⚠️" : ""}<div class="de">${esc(w.de)}</div></div><span class="fach" title="Lernstufe">${punkte}</span></div>`;
    }).join("")}`).join("");
  app.innerHTML = `${kopf("Meine Wörter")}<main>${teile || `<div class="karte hinweis">Hier erscheinen die Wörter aus abgeschlossenen Lektionen.</div>`}
    <p class="hinweis">● = Lernstufe. Je mehr Punkte, desto seltener kommt das Wort in der Wiederholung. ⚠️ = Form unsicher, bitte nachfragen.</p></main>${navLeiste()}`;
}

// =====================================================================
// Prüfliste (für Muttersprachler)
// =====================================================================
async function prueflisteSeite() {
  const lektionen = await D.alleLektionen();
  const eintraege = [];
  for (const l of lektionen) {
    for (const w of l.woerter || []) if (w.unsicher) eintraege.push({ id: `${l.id}:${w.id}`, hr: w.hr, std: w.std, de: w.de, frage: w.unsicher === true ? "" : w.unsicher });
    for (const p of l.pruefliste || []) eintraege.push({ id: `${l.id}:p:${p.id}`, hr: p.hr, de: p.de || "", frage: p.frage });
  }
  const pl = D.stand.pruefliste;
  app.innerHTML = `${kopf("Prüfliste")}<main>
    <div class="karte hinweis">Diese Formen konnte ich nicht sicher belegen. Zeig die Liste jemandem, der so spricht, und trag die Antwort ein. Danach: „Ergebnis kopieren“ und an Claude schicken, damit die Lektionen angepasst werden.</div>
    ${eintraege.map(e => {
      const st = pl[e.id] || {};
      return `<div class="karte pruef" data-id="${esc(e.id)}">
        <div>${e.hr ? lautKnoepfe(e.hr) : ""} <b>${esc(e.hr || "")}</b> ${e.std && e.std !== e.hr ? `<small>(Standard: ${esc(e.std)})</small>` : ""}</div>
        <div class="de">${esc(e.de)}</div><div class="frage">❓ ${esc(e.frage)}</div>
        <div class="reihe"><button class="btn klein ${st.status === "ok" ? "gruen" : "hell"}" data-st="ok">✅ So sagt man das</button>
        <button class="btn klein ${st.status === "anders" ? "rot" : "hell"}" data-st="anders">✏️ Anders</button></div>
        <textarea placeholder="Wie sagt man es stattdessen? (optional)" rows="2">${esc(st.notiz || "")}</textarea></div>`;
    }).join("")}
    <button class="btn" id="kopieren">📋 Ergebnis kopieren</button></main>${navLeiste()}`;
  app.querySelectorAll(".pruef").forEach(k => {
    const id = k.dataset.id;
    k.querySelectorAll("[data-st]").forEach(b => b.onclick = () => { pl[id] = { ...(pl[id] || {}), status: b.dataset.st }; D.speichern(); prueflisteSeite(); });
    $("textarea", k).onchange = e => { pl[id] = { ...(pl[id] || {}), notiz: e.target.value }; D.speichern(); };
  });
  $("#kopieren").onclick = async () => {
    const text = eintraege.map(e => `${e.hr} → ${(pl[e.id] || {}).status || "offen"}${(pl[e.id] || {}).notiz ? ": " + pl[e.id].notiz : ""}`).join("\n");
    try { await navigator.clipboard.writeText("Prüfliste:\n" + text); toast("📋 Kopiert!"); } catch { toast("Kopieren nicht möglich."); }
  };
}

// =====================================================================
// Mehr / Einstellungen
// =====================================================================
function mehrSeite() {
  app.innerHTML = `${kopf("Mehr")}<main>
    <div class="karte"><h3>⏰ Tägliche Erinnerung</h3>
      <p>Tippe auf den Knopf und dann auf „Zum Kalender hinzufügen“. Du bekommst jeden Tag um 15:00 eine Erinnerung mit Link zur App.</p>
      <a class="btn" href="erinnerung.ics">📅 Erinnerung in Kalender übernehmen</a></div>
    <div class="karte"><h3>💾 Sicherung</h3>
      <p class="hinweis">Dein Lernstand ist nur auf diesem Handy gespeichert (in Safari). Sichere ihn ab und zu, z. B. in iCloud Drive.</p>
      <button class="btn" id="export">⬇️ Lernstand sichern</button>
      <label class="btn hell">⬆️ Sicherung laden<input type="file" id="import" accept="application/json,.json" hidden></label></div>
    <div class="karte"><h3>🗣️ Für Muttersprachler</h3><a class="btn hell" href="#pruefliste">✔️ Prüfliste unsicherer Formen</a></div>
    <div class="karte"><h3>🎤 Technik</h3>
      <p class="hinweis">Nutze die App in <b>Safari</b> – als Homescreen-App funktioniert auf dem iPhone die Spracherkennung oft nicht. Vorlesen und Lektionen funktionieren auch offline.</p>
      <a class="btn hell" href="test.html">Mikrofon- &amp; Stimmen-Test</a>
      <p class="hinweis">Stimme der Audiodateien: „Vesna“ (Microsoft-Neuralstimme, bosnisch), einmalig mit edge-tts erzeugt.</p>
      <p class="hinweis" id="offline">Offline-Speicher: wird geprüft …</p>
      <p class="hinweis">App-Version: <b>${VERSION}</b></p></div>
    <div class="karte"><button class="btn rot" id="reset">Lernstand löschen</button></div>
  </main>${navLeiste()}`;
  $("#export").onclick = D.exportieren;
  $("#import").onchange = async e => {
    try { await D.importieren(e.target.files[0]); toast("✅ Lernstand geladen."); mehrSeite(); } catch (err) { toast("❌ " + err.message); }
  };
  $("#reset").onclick = () => { if (confirm("Wirklich den gesamten Lernstand löschen? Sichere ihn vorher!")) { D.zuruecksetzen(); location.hash = ""; } };
  if ("caches" in window) caches.keys().then(k => $("#offline").textContent = k.length ? "✅ Offline-Speicher aktiv – Lektionen gehen auch ohne Netz." : "⏳ Offline-Speicher noch nicht bereit (einmal mit WLAN öffnen).");
}

// =====================================================================
// Start
// =====================================================================
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js");
S.ladeAudioKarte().then(zeige);
