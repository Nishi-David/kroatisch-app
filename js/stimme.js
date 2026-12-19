// Vorlesen (Audiodateien, sonst Handy-Stimme), Spracherkennung, eigene Aufnahme.
import { normal, ohneZeichen, abstand } from "./pruefen.js";

let audioKarte = {};
export async function ladeAudioKarte() {
  try { audioKarte = await (await fetch("audio/index.json")).json(); } catch { audioKarte = {}; }
}
export const hatAudio = text => !!audioKarte[text.trim()];

// ALLE Töne laufen über Web Audio (AudioContext), nicht über <audio>-Elemente:
// Auf dem iPhone legt ein abgespieltes <audio>-Element die Spracherkennung danach
// stumm lahm (WebKit-Fehler 317741/321436). Mit Web Audio funktionieren beide nebeneinander.
let ctx = null, quellen = [], aktuelleU = null, spielEnde = null;
const pufferCache = new Map();
function audioKontext() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state !== "running") ctx.resume().catch(() => {});
  return ctx;
}
// Beim allerersten Antippen Ton freischalten (iOS)
const freischalten = () => {
  // iOS: Web Audio ist im Lautlos-Modus stumm. Nach der ersten Mikrofon-Nutzung schaltet iOS
  // in "play-and-record" – dann geht beides. Diesen Zustand stellen wir gleich zu Beginn her.
  try { if (navigator.audioSession && navigator.audioSession.type === "auto") navigator.audioSession.type = "play-and-record"; } catch {}
  const c = audioKontext();
  const q = c.createBufferSource(); q.buffer = c.createBuffer(1, 1, 22050); q.connect(c.destination); q.start(0);
};
document.addEventListener("touchend", freischalten, { once: true, capture: true });
document.addEventListener("click", freischalten, { once: true, capture: true });

function stoppeWebAudio() {
  quellen.forEach(q => { try { q.stop(); } catch {} }); quellen = [];
  if (spielEnde) { const f = spielEnde; spielEnde = null; f(); }
}
export function stopp() {
  stoppeWebAudio();
  if ("speechSynthesis" in window && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel();
}
function dekodiere(daten) {
  const c = audioKontext();
  return new Promise((res, rej) => c.decodeAudioData(daten, res, rej));
}
async function puffer(quelle) {
  if (typeof quelle === "string" && pufferCache.has(quelle)) return pufferCache.get(quelle);
  const daten = quelle instanceof Blob ? await quelle.arrayBuffer() : await (await fetch(quelle)).arrayBuffer();
  const b = await dekodiere(daten);
  if (typeof quelle === "string") { pufferCache.set(quelle, b); if (pufferCache.size > 60) pufferCache.delete(pufferCache.keys().next().value); }
  return b;
}
function spielePuffer(liste, pause = 0.35) {
  const c = audioKontext();
  stopp();
  let t = c.currentTime + 0.05;
  for (const b of liste) {
    const q = c.createBufferSource(); q.buffer = b; q.connect(c.destination); q.start(t);
    quellen.push(q); t += b.duration + pause;
  }
  return new Promise(res => {
    const timer = setTimeout(() => { spielEnde = null; res(); }, (t - c.currentTime) * 1000);
    spielEnde = () => { clearTimeout(timer); res(); };
  });
}

// Darf direkt im Klick aufgerufen werden: audioKontext() wird vor jedem await geweckt.
export async function sprich(text, langsam = false) {
  audioKontext();
  const datei = audioKarte[text.trim()];
  if (datei) {
    try { return await spielePuffer([await puffer(`audio/v/${datei}-${langsam ? "l" : "n"}.mp3`)]); }
    catch { /* weiter mit Handy-Stimme */ }
  }
  stopp();
  return sprichTTS(text, langsam);
}

async function sprichTTS(text, langsam) {
  if (!("speechSynthesis" in window)) return;
  await new Promise(r => setTimeout(r, 120));
  return new Promise(res => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "hr-HR"; u.rate = langsam ? 0.6 : 0.9;
    const v = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith("hr"));
    if (v) u.voice = v;
    u.onend = res; u.onerror = res;
    aktuelleU = u; speechSynthesis.speak(u);
  });
}

// ---------- Spracherkennung ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const kannErkennen = !!SR;
export const FEHLER = {
  "not-allowed": "Mikrofon nicht erlaubt. iPhone: Einstellungen → Apps → Safari → Mikrofon → „Erlauben“, und Diktierfunktion einschalten.",
  "service-not-allowed": "Spracherkennung blockiert. Öffne die App direkt in Safari (nicht vom Homescreen) und schalte die Diktierfunktion ein.",
  "no-speech": "Ich habe nichts gehört – sprich etwas lauter.",
  "network": "Für die Spracherkennung brauchst du Internet.",
  "audio-capture": "Kein Mikrofon verfügbar.",
  "language-not-supported": "Kroatisch wird hier nicht unterstützt.",
};

// erkenne({ zielWoerter, beiZwischenstand }) → Promise<{ texte: [..], fehler }>
let aktiv = null;
export function erkenne({ zielWoerter = [], beiZwischenstand = () => {} } = {}) {
  if (!SR) return Promise.resolve({ texte: [], fehler: "nicht-vorhanden" });
  if (aktiv) { aktiv.stoppen(); return Promise.resolve(null); }
  stopp();
  return new Promise(res => {
    const r = new SR();
    r.lang = "hr-HR"; r.interimResults = true; r.maxAlternatives = 5; r.continuous = false;
    let texte = [], fehler = null, stille = null, fertig = false;
    const ziel = zielWoerter.filter(w => normal(w));
    const ende = () => { if (fertig) return; fertig = true; clearTimeout(stille); clearTimeout(grenze); aktiv = null; res({ texte, fehler }); };
    const stoppen = () => { try { r.stop(); } catch {} setTimeout(() => { try { r.abort(); } catch {} ende(); }, 1500); };
    aktiv = { stoppen, abbrechen: () => { try { r.abort(); } catch {} ende(); } };
    r.onresult = e => {
      const erg = e.results[e.results.length - 1];
      texte = Array.from(erg).map(a => a.transcript);
      beiZwischenstand(texte[0]);
      clearTimeout(stille);
      if (erg.isFinal) return;
      const gehoert = gehoerteWoerter(texte);
      if (ziel.length && ziel.every(w => vergleicheWort(w, gehoert) !== "nein")) stoppen();
      else stille = setTimeout(stoppen, 1500);
    };
    r.onerror = e => { if (e.error !== "aborted") fehler = e.error; };
    r.onend = ende;
    const grenze = setTimeout(stoppen, 12000);
    try { r.start(); } catch (err) { fehler = err.message; ende(); }
  });
}
export const erkenntGerade = () => !!aktiv;

// Lautschlüssel: gleicht typische Schreibvarianten der Diktierfunktion an
// (ohne Häkchen, lj→l, nj→n, ije/je→e), z. B. "ljubav"≈"lubav", "Njemačka"≈"Nemačka".
const lautSchluessel = w => ohneZeichen(normal(w)).replace(/lj/g, "l").replace(/nj/g, "n").replace(/ije/g, "e").replace(/je/g, "e");
function gehoerteWoerter(texte) {
  const w = texte.flatMap(t => normal(t).split(" ")).filter(Boolean);
  const paare = texte.flatMap(t => { const x = normal(t).split(" "); return x.slice(1).map((v, i) => x[i] + v); });
  return [...new Set([...w, ...paare].map(lautSchluessel))];
}
function vergleicheWort(wort, gehoert) {
  const z = lautSchluessel(wort);
  if (!z) return "ja";
  if (gehoert.includes(z)) return "ja";
  const toleranz = z.length <= 3 ? 0 : z.length <= 6 ? 1 : 2;
  return gehoert.some(g => abstand(z, g) <= toleranz) ? "fast" : "nein";
}
// Welche Zielwörter kamen in der Erkennung vor? stufe: "ja" | "fast" | "nein"
export function markiereWoerter(ziel, texte) {
  const gehoert = gehoerteWoerter(texte);
  return ziel.split(/\s+/).filter(w => normal(w)).map(w => ({ wort: w, stufe: vergleicheWort(w, gehoert) }));
}

// ---------- Eigene Aufnahme ----------
let rec = null, strom = null, aufnahmeBlob = null;
export let aufnahmeUrl = null;
export const kannAufnehmen = !!(window.MediaRecorder && navigator.mediaDevices);

export async function aufnahmeUmschalten(beiFertig) {
  if (rec && rec.state === "recording") { rec.stop(); return false; }
  stopp();
  if (aktiv) aktiv.abbrechen();
  strom = await navigator.mediaDevices.getUserMedia({ audio: true });
  const typ = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find(t => MediaRecorder.isTypeSupported(t)) || "";
  rec = new MediaRecorder(strom, typ ? { mimeType: typ } : {});
  const stuecke = [];
  rec.ondataavailable = e => e.data.size && stuecke.push(e.data);
  rec.onstop = () => {
    strom.getTracks().forEach(t => t.stop());
    if (aufnahmeUrl) URL.revokeObjectURL(aufnahmeUrl);
    aufnahmeBlob = new Blob(stuecke, { type: rec.mimeType });
    aufnahmeUrl = URL.createObjectURL(aufnahmeBlob);
    beiFertig(aufnahmeUrl);
  };
  rec.start();
  return true;
}

// ---------- Vergleich: Original, dann ich ----------
// MUSS direkt im Klick aufgerufen werden (vor jedem await), damit iOS den Ton freigibt.
export function vergleiche(text, nurIch = false) {
  audioKontext();
  stopp();
  const datei = audioKarte[text.trim()];
  return (async () => {
    if (!aufnahmeBlob) return;
    const teile = [];
    if (!nurIch && datei) teile.push(puffer(`audio/v/${datei}-n.mp3`));
    teile.push(puffer(aufnahmeBlob));
    const b = await Promise.all(teile);
    if (!nurIch && !datei) await sprichTTS(text, false);
    await spielePuffer(b);
  })();
}
export function spieleAufnahme() { return vergleiche("", true); }
