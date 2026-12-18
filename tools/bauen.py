#!/usr/bin/env python3
"""Erzeugt Audiodateien (Stimme Vesna) für alle kroatischen Texte der Lektionen,
schreibt audio/index.json, dateien.json (Offline-Liste) und setzt die Version in sw.js.

Aufruf (im Repository-Ordner):  python3 tools/bauen.py
Braucht: pip install edge-tts  – in der Cloud-Umgebung zusätzlich den Proxy:
  SSL_CERT_FILE=/root/.ccr/ca-bundle.crt python3 tools/bauen.py
"""
import asyncio, glob, hashlib, json, os, re, sys, unicodedata

STIMME = "bs-BA-VesnaNeural"
TEMPO = {"n": "+0%", "l": "-35%"}
WURZEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(WURZEL)

# ---------- Muster erweitern (wie js/pruefen.js) ----------
def teile_oben(s):
    teile, tiefe, start = [], 0, 0
    for i, c in enumerate(s):
        if c in "([": tiefe += 1
        elif c in ")]": tiefe -= 1
        elif c == "|" and tiefe == 0: teile.append(s[start:i]); start = i + 1
    teile.append(s[start:]); return teile

def erweitere(m):
    i = next((k for k, c in enumerate(m) if c in "(["), -1)
    if i < 0: return [m]
    tiefe = 0
    for j in range(i, len(m)):
        if m[j] in "([": tiefe += 1
        elif m[j] in ")]":
            tiefe -= 1
            if tiefe == 0: break
    vor, innen, nach = m[:i], m[i + 1:j], m[j + 1:]
    optionen = [innen, ""] if m[i] == "(" else teile_oben(innen)
    return [vor + e + r for o in optionen for e in erweitere(o) for r in erweitere(nach)]

def huebsch(s):
    s = re.sub(r"\s+", " ", s); s = re.sub(r"\s+([,.!?])", r"\1", s); s = re.sub(r"^[\s,]+", "", s).strip()
    return s[:1].upper() + s[1:]

KLITIKA = {"sam", "si", "je", "smo", "ste", "su", "se"}
def klitik_anfang(s):
    w = re.sub(r"[^\w\s]", " ", s.lower()).split()
    return bool(w) and w[0] in KLITIKA and not (w[0] == "je" and len(w) > 1 and w[1] in ("li", "l"))

# ---------- Texte sammeln ----------
def texte_sammeln():
    texte = set()
    def add(t):
        if t and "{name}" not in t: texte.add(t.strip())
    def loesungen(muster):
        alle = []
        for m in muster:
            ex = [huebsch(e) for e in erweitere(m) if not klitik_anfang(huebsch(e))]
            alle.append(ex)
        anzahl = sum(len(e) for e in alle)
        for ex in alle:
            for e in (ex if anzahl <= 8 else ex[:1]): add(e)
    for datei in sorted(glob.glob("lektionen/*.json")):
        if datei.endswith("index.json"): continue
        lek = json.load(open(datei, encoding="utf-8"))
        for w in lek.get("woerter", []):
            add(w["hr"]); add(w.get("std"))
            for b in w.get("beispiele", []): add(b["hr"])
        for b in lek.get("buchstaben", []): add(b["bsp"])
        for p in lek.get("pruefliste", []): add(p.get("hr"))
        for s in lek["schritte"]:
            add(s.get("hr")); add(s.get("std"))
            for h in re.findall(r"data-sag='([^']+)'", s.get("html", "")): add(h)
            if s["typ"] == "schreiben": loesungen(s["loesungen"])
            for z in s.get("zeilen", []):
                if z["wer"] == "du": loesungen(z["loesungen"])
                else: add(z["hr"])
    return sorted(texte)

def slug(text):
    a = unicodedata.normalize("NFD", text.replace("đ", "dj").replace("Đ", "Dj"))
    a = re.sub(r"[^a-zA-Z0-9]+", "-", a.encode("ascii", "ignore").decode()).strip("-").lower()[:40]
    return f"{a}-{hashlib.sha1(text.encode()).hexdigest()[:6]}"

# ---------- Audio erzeugen ----------
async def erzeuge(text, datei, tempo, sperre):
    import edge_tts
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    async with sperre:
        for versuch in range(4):
            try:
                kw = {"proxy": proxy} if proxy else {}
                await edge_tts.Communicate(text.replace("…", "").strip(), STIMME, rate=TEMPO[tempo], **kw).save(datei)
                if os.path.getsize(datei) > 0: return
            except Exception as e:
                fehler = e
            await asyncio.sleep(2 * (versuch + 1))
        print("FEHLER:", text, fehler, file=sys.stderr)

async def main():
    texte = texte_sammeln()
    os.makedirs("audio/v", exist_ok=True)
    karte = {t: slug(t) for t in texte}
    sperre = asyncio.Semaphore(6)
    auftraege = []
    for t, s in karte.items():
        for tempo in TEMPO:
            d = f"audio/v/{s}-{tempo}.mp3"
            if not os.path.exists(d) or os.path.getsize(d) == 0:
                auftraege.append(erzeuge(t, d, tempo, sperre))
    print(f"{len(texte)} Texte, {len(auftraege)} neue Audiodateien …")
    await asyncio.gather(*auftraege)
    # verwaiste Dateien entfernen
    gueltig = {f"{s}-{tp}.mp3" for s in karte.values() for tp in TEMPO}
    for f in os.listdir("audio/v"):
        if f not in gueltig: os.remove(f"audio/v/{f}")
    json.dump(karte, open("audio/index.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)

    # Offline-Liste und Version
    dateien = ["./", "index.html", "manifest.webmanifest", "audio/index.json"]
    for muster in ["css/*.css", "js/*.js", "icons/*", "lektionen/*.json", "audio/v/*.mp3"]:
        dateien += sorted(glob.glob(muster))
    h = hashlib.sha1()
    for d in dateien[1:]:
        if d == "js/version.js": continue
        h.update(d.encode()); h.update(open(d, "rb").read())
    json.dump(dateien, open("dateien.json", "w"), indent=0)
    datum = __import__("datetime").date.today().strftime("%d.%m.%Y")
    open("js/version.js", "w").write(f'export const VERSION = "{datum} · {h.hexdigest()[:6]}";\n')
    sw = open("sw.js", encoding="utf-8").read()
    sw = re.sub(r'const VERSION = "[^"]*";', f'const VERSION = "{h.hexdigest()[:10]}";', sw)
    open("sw.js", "w", encoding="utf-8").write(sw)
    groesse = sum(os.path.getsize(d) for d in dateien[1:]) / 1e6
    print(f"fertig: {len(dateien)} Dateien offline ({groesse:.1f} MB), Version {h.hexdigest()[:10]}")

asyncio.run(main())
