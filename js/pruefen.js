// Antworten prüfen.
// Muster-Syntax in den Lektionen:
//   (x)      → x ist optional              z. B. "(Ja) sam iz Njemačke."
//   [a|b]    → a oder b                    z. B. "[Bok|Ćao], kako si?"
//   {name}   → ein beliebiger Name (1–2 Wörter)
// Satzzeichen und Groß-/Kleinschreibung spielen keine Rolle.

const MAX = 400;
// Kurzformen (Enklitika), die nie am Satzanfang stehen dürfen
const KLITIKA = new Set(["sam", "si", "je", "smo", "ste", "su", "se"]);
export function beginntMitKlitikon(norm) {
  const w = norm.split(" ");
  return KLITIKA.has(w[0]) && !(w[0] === "je" && (w[1] === "li" || w[1] === "l"));
}

function teileOben(s, zeichen) {
  const teile = []; let tiefe = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "(" || c === "[") tiefe++;
    else if (c === ")" || c === "]") tiefe--;
    else if (c === zeichen && tiefe === 0) { teile.push(s.slice(start, i)); start = i + 1; }
  }
  teile.push(s.slice(start));
  return teile;
}

export function erweitere(muster) {
  const i = muster.search(/[(\[]/);
  if (i < 0) return [muster];
  let tiefe = 0, j = i;
  for (; j < muster.length; j++) {
    if (muster[j] === "(" || muster[j] === "[") tiefe++;
    else if (muster[j] === ")" || muster[j] === "]") { tiefe--; if (tiefe === 0) break; }
  }
  const vor = muster.slice(0, i), innen = muster.slice(i + 1, j), nach = muster.slice(j + 1);
  const optionen = muster[i] === "(" ? [innen, ""] : teileOben(innen, "|");
  const rest = erweitere(nach), aus = [];
  for (const o of optionen) for (const e of erweitere(o)) for (const r of rest) {
    if (aus.length >= MAX) return aus;
    aus.push(vor + e + r);
  }
  return aus;
}

// Für die Anzeige: doppelte Leerzeichen und Leerzeichen vor Satzzeichen entfernen, ersten Buchstaben groß.
export function huebsch(s) {
  s = s.replace(/\s+/g, " ").replace(/\s+([,.!?])/g, "$1").replace(/^[\s,]+/, "").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function normal(s) {
  return s.toLowerCase().replace(/[.,!?;:"„“”'’`´…–—\-]/g, " ").replace(/\s+/g, " ").trim();
}

export function ohneZeichen(s) {
  return s.replace(/dž/g, "dz").replace(/đ/g, "d").replace(/dj/g, "d")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function alsRegex(norm) {
  const teile = norm.split("{name}").map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp("^" + teile.join("([\\p{L}]+(?: [\\p{L}]+)?)") + "$", "u");
}

export function abstand(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
  {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

// Alle Lösungen eines Schritts als Liste {anzeige, norm, regex}
export function loesungsListe(muster) {
  const liste = [], gesehen = new Set();
  for (const m of muster) for (const e of erweitere(m)) {
    const n = normal(e);
    if (gesehen.has(n) || beginntMitKlitikon(n)) continue;
    gesehen.add(n);
    liste.push({ anzeige: huebsch(e), norm: n, re: alsRegex(n), reOhne: alsRegex(ohneZeichen(n)) });
  }
  return liste;
}

// Ergebnis: { status: "richtig" | "fast" | "falsch", loesung, grund, name }
export function pruefe(eingabe, muster) {
  const liste = loesungsListe(muster);
  const ein = normal(eingabe);
  if (!ein) return { status: "leer" };
  for (const l of liste) {
    const m = ein.match(l.re);
    if (m) return { status: "richtig", loesung: mitName(l.anzeige, m[1]) };
  }
  const einOhne = ohneZeichen(ein);
  for (const l of liste) {
    const m = einOhne.match(l.reOhne);
    if (m) return { status: "fast", grund: "zeichen", loesung: mitName(l.anzeige, eingabeName(eingabe, m[1])) };
  }
  for (const l of liste) {
    if (l.norm.includes("{name}")) continue;
    if (l.norm.length >= 4 && abstand(einOhne, ohneZeichen(l.norm)) === 1)
      return { status: "fast", grund: "tippfehler", loesung: l.anzeige };
  }
  return { status: "falsch", klitikon: beginntMitKlitikon(ein) ? ein.split(" ")[0] : null, naechste: naechste(ein, liste) };
}

function eingabeName(eingabe, name) {
  if (!name) return name;
  const treffer = eingabe.split(/\s+/).find(w => ohneZeichen(normal(w)) === name.split(" ")[0]);
  return treffer ? treffer.replace(/[.,!?]/g, "") : name;
}
function mitName(anzeige, name) {
  if (!name) return anzeige.replace("{name}", "…");
  return anzeige.replace(/\{name\}/i, name.split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" "));
}

// Nächstliegende Lösung + welche Wörter schon stimmen (für den Hinweis)
function naechste(ein, liste) {
  const einW = ein.split(" ").map(ohneZeichen);
  let beste = null, besteWert = -1;
  for (const l of liste) {
    const ziel = l.norm.split(" ");
    const wert = ziel.filter(w => w === "{name}" || einW.includes(ohneZeichen(w))).length / ziel.length;
    if (wert > besteWert) { besteWert = wert; beste = l; }
  }
  const woerter = huebsch(beste.anzeige).replace(/[.,!?]/g, "").split(/\s+/).map(w => ({
    wort: w, ok: w === "{name}" || einW.includes(ohneZeichen(normal(w))),
  }));
  return { anzeige: beste.anzeige, woerter, anteil: besteWert };
}

// Markiert Zeichen, die sich nur durch Häkchen unterscheiden (für "fast richtig")
export function markiereUnterschiede(eingabe, loesung) {
  const a = eingabe.trim(), b = loesung;
  let i = 0, aus = "";
  for (const c of b) {
    const e = a[i] || "";
    const anders = /[čćšžđČĆŠŽĐ]/.test(c) && e !== c;
    aus += anders ? `<mark>${c}</mark>` : c;
    i++;
  }
  return aus;
}
