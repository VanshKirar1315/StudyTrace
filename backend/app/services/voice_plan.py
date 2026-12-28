"""Turns a spoken or typed sentence into a study plan. Plain rules, no model."""

import re

WORDS = {
    "one": "1", "two": "2", "three": "3", "four": "4", "five": "5", "six": "6", "an": "1",
    "ek": "1", "teen": "3", "char": "4", "chaar": "4", "paanch": "5", "panch": "5", "chhe": "6",
    "aadha": "0.5", "adha": "0.5", "dedh": "1.5", "derh": "1.5", "dhai": "2.5", "sava": "1.25", "half": "0.5",
    "एक": "1", "दो": "2", "तीन": "3", "चार": "4", "पांच": "5", "आधा": "0.5", "डेढ़": "1.5", "ढाई": "2.5",
}
HOURS = r"(?:ghante|ghanta|ghnta|hours?|hrs?|घंटे|घंटा)"
MINUTES = r"(?:minutes?|mins?|minat|मिनट)"
DURATION = re.compile(rf"(\d+(?:\.\d+)?)\s*(?:({HOURS})|({MINUTES}))(?![a-z])")
STRONG = r"\b(?:phir|fir|then|uske baad|uske bad|after that)\b|उसके बाद|फिर|[,;।]|\.(?!\d)"
WEAK = r"(\band\b|\baur\b| और )"
FILLER = set(
    "aaj aj today i ill i'll will would am be going to study studying padhunga padhungi padhna padhenge padhai "
    "karunga karungi karna karenge kar lunga lungi doonga dunga hai hu hoon ke ki ka liye ko me mein main for of "
    "this my the a subject on at pe par first pehle sabse next also want wanna gonna have revise revision "
    "आज पढूंगा पढ़ूंगा पढ़ना करूंगा के लिए को में".split()
)
ACRONYMS = {"dsa", "dbms", "os", "cn", "sql", "ml", "dl", "oops", "oop", "ai", "coa", "toc", "html", "css", "ece"}
DEFAULT_MINUTES = 30


def _normal(text: str) -> str:
    text = text.lower().replace("’", "'")
    text = re.sub(r"\b(?:paune)\s+do\b", "1.75", text)
    # "do" is a number only when a unit follows it.
    text = re.sub(rf"\bdo(?=\s+(?:{HOURS}|{MINUTES}))", "2", text)
    text = re.sub(rf"\bhalf(?: an?)? (?={HOURS})", "0.5 ", text)
    words = [WORDS.get(w, w) for w in text.split()]
    text = " ".join(words)
    text = re.sub(rf"(\d+) ({HOURS}) (?:and a 0\.5|and a half|aur 0\.5)", lambda m: f"{int(m[1]) + 0.5} {m[2]}", text)
    return text.translate(str.maketrans("०१२३४५६७८९", "0123456789"))


def _minutes(piece: str) -> int | None:
    found = DURATION.findall(piece)
    if not found:
        return None
    total = sum(float(n) * (60 if hours else 1) for n, hours, _ in found)
    return max(5, min(480, round(total)))


def _title(piece: str, subjects: list[str]) -> str:
    for name in sorted(subjects, key=len, reverse=True):
        if re.search(rf"(?<!\w){re.escape(name.lower())}(?!\w)", piece):
            return name
    words = [w.strip("!?\"'") for w in DURATION.sub(" ", piece).split()]
    kept = [w for w in words if w and w not in FILLER]
    while kept and kept[0] in ("and", "aur", "do"):
        kept.pop(0)
    while kept and kept[-1] in ("and", "aur", "do"):
        kept.pop()
    return " ".join(w.upper() if w in ACRONYMS else w.capitalize() for w in kept)[:60]


def _pieces(text: str) -> list[str]:
    out = []
    for chunk in re.split(STRONG, text):
        parts = re.split(WEAK, chunk)
        if not DURATION.search(chunk):
            out += parts[::2]
            continue
        # Keep "data structures and algorithms" together: split at "and" only when a time
        # sits right before it or somewhere in what follows.
        held = parts[0]
        for i in range(1, len(parts), 2):
            after = parts[i + 1]
            ends_timed = re.search(rf"(?:{HOURS}|{MINUTES})\s*$", held)
            if ends_timed or (DURATION.search(held) and DURATION.search(after)):
                out.append(held)
                held = after
            else:
                held += parts[i] + after
        out.append(held)
    return [p.strip() for p in out if p.strip()]


def parse(text: str, subjects: list[str], current: list[dict]) -> dict:
    """Returns {items, note}. With a plan already there, "DSA ko 30 minute karo" edits it."""
    clean = _normal(text)
    if current:
        for i, item in enumerate(current):
            name = re.escape(item["title"].lower())
            if not re.search(rf"(?<!\w){name}(?!\w)", clean):
                continue
            if re.search(r"\b(hata|hatao|remove|delete|cancel)\b", clean):
                return {"items": current[:i] + current[i + 1:], "note": f"Removed {item['title']}."}
            if _minutes(clean) and re.search(r"\b(ko|change|make|karo|kardo|kar do|instead)\b", clean):
                changed = {**item, "minutes": _minutes(clean)}
                return {"items": current[:i] + [changed] + current[i + 1:],
                        "note": f"{item['title']} is now {changed['minutes']} minutes."}
    items, guessed, waiting = [], False, None
    for piece in _pieces(clean):
        title, minutes = _title(piece, subjects), _minutes(piece)
        if not title:
            # A time said on its own belongs to the subject beside it.
            if minutes and items and items[-1].pop("guessed", False):
                items[-1]["minutes"] = minutes
            elif minutes:
                waiting = minutes
            continue
        item = {"title": title, "minutes": minutes or waiting or DEFAULT_MINUTES}
        if not (minutes or waiting):
            item["guessed"] = True
        waiting = None
        items.append(item)
    for item in items:
        guessed = item.pop("guessed", False) or guessed
    note = ""
    if not items:
        note = "I could not find a subject in that. Try: 1 hour probability, then 45 minutes DSA."
    elif guessed:
        note = f"Where you gave no time I put {DEFAULT_MINUTES} minutes. Change it if you like."
    return {"items": items[:10], "note": note}