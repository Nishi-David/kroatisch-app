// Vorlesen (Audiodateien, sonst Handy-Stimme), Spracherkennung, eigene Aufnahme.
import { normal, ohneZeichen } from "./pruefen.js";

let audioKarte = {};
export async function ladeAudioKarte() {
  try { audioKarte = await (await fetch("audio/index.json")).json(); } catch { audioKarte = {}; }
}
export const hatAudio = text => !!audioKarte[text.trim()];

let laufend = null, aktuelleU = null;
export function stopp() {
  if (laufend) { laufend.pause(); laufend = null; }
  if ("speechSynthesis" in window && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel();
}

export async function sprich(text, langsam = false) {
  stopp();
  const datei = audioKarte[text.trim()];
  if (datei) {
    return new Promise(res => {
      const a = new Audio(`audio/v/${datei}-${langsam ? "l" : "n"}.mp3`);
      laufend = a; a.onended = res; a.onerror = () => { laufend = null; res(sprichTTS(text, langsam)); };
      a.play().catch(() => res());
    });
  }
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
    const ziel = zielWoerter.map(w => ohneZeichen(normal(w))).filter(Boolean);
    const ende = () => { if (fertig) return; fertig = true; clearTimeout(stille); clearTimeout(grenze); aktiv = null; res({ texte, fehler }); };
    const stoppen = () => { try { r.stop(); } catch {} setTimeout(() => { try { r.abort(); } catch {} ende(); }, 1500); };
    aktiv = { stoppen };
    r.onresult = e => {
      const erg = e.results[e.results.length - 1];
      texte = Array.from(erg).map(a => a.transcript);
      beiZwischenstand(texte[0]);
      clearTimeout(stille);
      if (erg.isFinal) return;
      const gehoert = new Set(normal(texte.join(" ")).split(" ").map(ohneZeichen));
      if (ziel.length && ziel.every(w => gehoert.has(w))) stoppen();
      else stille = setTimeout(stoppen, 1500);
    };
    r.onerror = e => { if (e.error !== "aborted") fehler = e.error; };
    r.onend = ende;
    const grenze = setTimeout(stoppen, 12000);
    try { r.start(); } catch (err) { fehler = err.message; ende(); }
  });
}
export const erkenntGerade = () => !!aktiv;

// Welche Zielwörter kamen in der Erkennung vor?
export function markiereWoerter(ziel, texte) {
  const gehoert = new Set(texte.flatMap(t => normal(t).split(" ")).map(ohneZeichen));
  return ziel.split(/\s+/).map(w => ({ wort: w, ok: gehoert.has(ohneZeichen(normal(w))) }));
}

// ---------- Eigene Aufnahme ----------
let rec = null, strom = null;
export let aufnahmeUrl = null;
export const kannAufnehmen = !!(window.MediaRecorder && navigator.mediaDevices);
export async function aufnahmeUmschalten(beiFertig) {
  if (rec && rec.state === "recording") { rec.stop(); return false; }
  stopp();
  strom = await navigator.mediaDevices.getUserMedia({ audio: true });
  const typ = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find(t => MediaRecorder.isTypeSupported(t)) || "";
  rec = new MediaRecorder(strom, typ ? { mimeType: typ } : {});
  const stuecke = [];
  rec.ondataavailable = e => e.data.size && stuecke.push(e.data);
  rec.onstop = () => {
    strom.getTracks().forEach(t => t.stop());
    if (aufnahmeUrl) URL.revokeObjectURL(aufnahmeUrl);
    aufnahmeUrl = URL.createObjectURL(new Blob(stuecke, { type: rec.mimeType }));
    beiFertig(aufnahmeUrl);
  };
  rec.start();
  return true;
}
export function spieleAufnahme() {
  return new Promise(res => {
    if (!aufnahmeUrl) return res();
    stopp(); const a = new Audio(aufnahmeUrl); laufend = a;
    a.onended = res; a.onerror = res; a.play().catch(res);
  });
}
