// Lernstand (lokal im Browser), Wiederholung in Abständen, Streak, Export/Import.
const SCHLUESSEL = "kroatisch-v1";
const ABSTAENDE = [0, 1, 2, 4, 8, 16, 35, 70]; // Tage je Fach

const leer = () => ({
  version: 1, erledigt: {}, fortschritt: {}, woerter: {}, tage: [], xp: 0, pruefliste: {}, einstellungen: {},
});

export let stand = laden();
function laden() {
  try { return Object.assign(leer(), JSON.parse(localStorage.getItem(SCHLUESSEL)) || {}); }
  catch { return leer(); }
}
export function speichern() { localStorage.setItem(SCHLUESSEL, JSON.stringify(stand)); }

export function heute(versatz = 0) {
  const d = new Date(); d.setDate(d.getDate() + versatz);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ---------- Streak ----------
export function aktivHeute(xp = 0) {
  const h = heute();
  if (!stand.tage.includes(h)) stand.tage.push(h);
  stand.xp += xp; speichern();
}
export function streak() {
  const tage = new Set(stand.tage);
  let n = 0, versatz = tage.has(heute()) ? 0 : -1;
  while (tage.has(heute(versatz))) { n++; versatz--; }
  return n;
}
export const heuteGelernt = () => stand.tage.includes(heute());

// ---------- Wiederholung ----------
export const wortSchluessel = (lektion, wort) => `${lektion}:${wort}`;
export function wortAufnehmen(schluessel) {
  if (!stand.woerter[schluessel]) stand.woerter[schluessel] = { fach: 1, faellig: heute(1), richtig: 0, falsch: 0 };
}
export function wortBewerten(schluessel, gewusst) {
  const w = stand.woerter[schluessel] || (stand.woerter[schluessel] = { fach: 1, richtig: 0, falsch: 0 });
  if (gewusst) { w.fach = Math.min(w.fach + 1, ABSTAENDE.length - 1); w.richtig++; }
  else { w.fach = 1; w.falsch++; }
  w.faellig = heute(ABSTAENDE[w.fach]);
  speichern();
}
export const faellige = () => Object.keys(stand.woerter).filter(k => stand.woerter[k].faellig <= heute());

// ---------- Lektionen ----------
const cache = {};
export async function ladeIndex() {
  if (!cache.index) cache.index = await (await fetch("lektionen/index.json")).json();
  return cache.index;
}
export async function ladeLektion(id) {
  if (!cache[id]) cache[id] = await (await fetch(`lektionen/${id}.json`)).json();
  return cache[id];
}
export async function alleLektionen() {
  const idx = await ladeIndex();
  return Promise.all(idx.lektionen.map(l => ladeLektion(l.id)));
}
export function lektionAbschliessen(lektion) {
  stand.erledigt[lektion.id] = heute();
  delete stand.fortschritt[lektion.id];
  for (const w of lektion.woerter || []) if (!w.keinTraining) wortAufnehmen(wortSchluessel(lektion.id, w.id));
  aktivHeute(20);
}

// ---------- Sicherung ----------
export function exportieren() {
  const blob = new Blob([JSON.stringify(stand, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `kroatisch-lernstand-${heute()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function importieren(datei) {
  const neu = JSON.parse(await datei.text());
  if (!neu || neu.version !== 1 || typeof neu.woerter !== "object") throw new Error("Das ist keine Lernstand-Datei dieser App.");
  stand = Object.assign(leer(), neu); speichern();
}
export function zuruecksetzen() { stand = leer(); speichern(); }
