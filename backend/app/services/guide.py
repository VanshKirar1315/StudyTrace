"""Ask Trace: a small intent classifier, answers from the step lists, and knowledge tracing.

It only answers from guide_content. It is not a language model and does not make text up.
"""

import re
from functools import lru_cache

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import GuideAnswer, GuideTask, Task, User
from app.services.guide_content import NEEDS, ROLES, STEPS

# Bayesian Knowledge Tracing. These four values are chosen by hand, not learned from data.
P_START, P_LEARN, P_SLIP, P_GUESS = 0.2, 0.15, 0.1, 0.25
MASTERED = 0.85

EXAMPLES = {
    "start": [
        "where do i start", "where should i start with machine learning", "how do i become a data analyst",
        "how to prepare for sde role", "i want to learn ml", "roadmap for data analyst", "give me the learning path",
        "kahan se start karun", "ml seekhna hai kaise shuru karun", "data analyst banna hai kya karun",
        "sde ki preparation kaise karu", "mujhe machine learning seekhni hai", "कहाँ से शुरू करूँ", "मशीन लर्निंग कैसे सीखें",
    ],
    "order": [
        "should i do maths or python first", "probability or statistics first", "dsa or projects first",
        "which comes first sql or python", "do i need maths before coding", "what is the right order",
        "maths se start karun ya python se", "pehle probability karu ya statistics", "dsa pehle ya projects",
        "maths zaroori hai kya pehle", "पहले गणित या पायथन",
    ],
    "next": [
        "what after python", "what should i learn next", "i finished sql what now", "next step",
        "after statistics what do i do", "python ho gaya ab kya", "iske baad kya karun", "ab aage kya padhu",
        "agla step kya hai", "इसके बाद क्या करूँ",
    ],
    "week": [
        "what should i study this week", "plan my week", "give me tasks", "what do i do today",
        "suggest something to study now", "is hafte kya padhu", "aaj kya karun", "mujhe tasks do",
        "week ka plan banao", "इस हफ्ते क्या पढ़ूँ",
    ],
    "ready": [
        "am i ready for ml", "sawaal poocho", "ask me questions", "test me", "check my level", "can i move to the next step", "quiz me on python",
        "kya main ready hoon", "mera level check karo", "test lo mera", "kya ab ml shuru kar sakta hoon",
        "क्या मैं तैयार हूँ",
    ],
    "why": [
        "why this first", "what is the point of this", "ye kyu padhna hai", "iski kya zarurat hai", "why should i learn maths", "why do we learn sql", "why should i study this", "why do i need probability", "why is this step important", "explain the reason",
        "ye pehle kyun", "statistics kyun chahiye", "iska kya fayda", "यह पहले क्यों",
    ],
    "hello": ["hi", "hello", "hey trace", "namaste", "good morning", "thanks", "thank you", "shukriya"],
    "other": [
        "what is the weather", "tell me a joke", "who won the match", "book a ticket", "play a song",
        "what is the capital of france", "order food", "aaj mausam kaisa hai", "koi gana sunao", "movie batao",
    ],
}

ROLE_WORDS = {
    "da": r"data analy|analyst|डेटा एनालिस्ट|power ?bi|tableau",
    "sde": r"\bsde\b|software|developer|\bdsa\b|coding round|डेवलपर",
    "ml": r"\bml\b|machine ?learning|\bai\b|deep learning|data scien|मशीन लर्निंग",
}
STEP_WORDS = {
    "python": r"python|पायथन", "desc_stats": r"descriptive", "probability": r"probability",
    "inferential": r"inferential|hypothesis", "linalg": r"linear algebra|calculus|gradient|matri",
    "excel": r"excel", "sql": r"\bsql\b", "dashboards": r"dashboard|power ?bi|tableau",
    "dsa": r"\bdsa\b|algorithm", "core_cs": r"\bdbms\b|\bos\b|network|core", "projects": r"project",
}
HINDI = r"[\u0900-\u097F]|\b(hai|kya|karu|karun|kaise|kahan|kab|se|ke|ki|mujhe|hafte|seekhna|pehle|baad|abhi|aaj|padhu|karo|hoon|kyun|batao)\b"


@lru_cache
def classifier():
    texts = [t for phrases in EXAMPLES.values() for t in phrases]
    labels = [intent for intent, phrases in EXAMPLES.items() for _ in phrases]
    model = make_pipeline(TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4)),
                          LogisticRegression(C=12, max_iter=3000))
    return model.fit(texts, labels)


def understand(text: str) -> str:
    model = classifier()
    probabilities = model.predict_proba([text.lower().strip()])[0]
    best = int(probabilities.argmax())
    return model.classes_[best] if probabilities[best] >= 0.3 else "other"


def role_in(text: str) -> str | None:
    return next((role for role, words in ROLE_WORDS.items() if re.search(words, text.lower())), None)


def mastery(db: Session, user: User) -> dict[str, dict]:
    """Probability each step is known, from quiz answers and finished guide tasks, in time order."""
    events: dict[str, list] = {}
    for a in db.scalars(select(GuideAnswer).where(GuideAnswer.user_id == user.id)):
        events.setdefault(a.step, []).append((a.created_at.replace(tzinfo=None), a.correct))
    rows = db.execute(select(GuideTask.step, Task.completed_at).join(Task, Task.id == GuideTask.task_id)
                      .where(Task.user_id == user.id, Task.completed_at.is_not(None)))
    for step, at in rows:
        events.setdefault(step, []).append((at.replace(tzinfo=None), None))
    out = {}
    for step in STEPS:
        p = P_START
        for _, correct in sorted(events.get(step, []), key=lambda e: e[0]):
            if correct is True:
                p = p * (1 - P_SLIP) / (p * (1 - P_SLIP) + (1 - p) * P_GUESS)
            elif correct is False:
                p = p * P_SLIP / (p * P_SLIP + (1 - p) * (1 - P_GUESS))
            p = p + (1 - p) * P_LEARN
        out[step] = {"p": p, "seen": bool(events.get(step))}
    return out


def path(db: Session, user: User, role: str) -> dict:
    known = mastery(db, user)
    name, keys = ROLES[role]
    done = {k for k in keys if known[k]["p"] >= MASTERED}
    steps, current = [], None
    for key in keys:
        needs = NEEDS[role].get(key, [])
        unlocked = all(n in done for n in needs)
        state = "done" if key in done else ("open" if unlocked else "locked")
        if state == "open" and current is None:
            state, current = "now", key
        steps.append({"key": key, "name": STEPS[key]["name"], "state": state,
                      "percent": round(100 * known[key]["p"]) if known[key]["seen"] else None,
                      "needs": [STEPS[n]["name"] for n in needs], "quiz": bool(STEPS[key]["questions"])})
    return {"role": role, "role_name": name, "steps": steps, "current": current}


def next_question(db: Session, user: User, step: str) -> dict:
    """The question answered fewest times, so checks rotate."""
    asked = [a.question for a in db.scalars(select(GuideAnswer).where(
        GuideAnswer.user_id == user.id, GuideAnswer.step == step))]
    questions = STEPS[step]["questions"]
    index = min(range(len(questions)), key=lambda i: (asked.count(i), i))
    text, options, _ = questions[index]
    return {"step": step, "question": index, "text": text, "options": options,
            "repeat": asked.count(index) > 0}


def answer(db: Session, user: User, text: str, role: str | None) -> dict:
    hindi = bool(re.search(HINDI, text.lower()))
    say = lambda english, hinglish: hinglish if hindi else english
    intent = understand(text)
    role = role_in(text) or role
    base = {"intent": intent, "role": role}
    if intent == "hello":
        return {**base, "text": say("Hi! Tell me the role you want, or ask what to study next.",
                                    "Hi! Batao kaunsa role chahiye, ya poochho ab kya padhna hai.")}
    if intent == "other":
        return {**base, "text": say("I can only help with learning paths: where to start, what comes next, "
                                    "this week's work and level checks.",
                                    "Main sirf learning path mein help karta hoon: kahan se start karein, aage kya, "
                                    "is hafte ka kaam aur level check.")}
    if role is None:
        return {**base, "text": say("Which role are you preparing for?", "Kaunse role ke liye prepare kar rahe ho?"),
                "roles": [{"key": k, "name": v[0]} for k, v in ROLES.items()], "ask": text}
    found = path(db, user, role)
    keys = ROLES[role][1]
    named = next((k for k in keys if re.search(STEP_WORDS.get(k, r"$^"), text.lower())), None)
    current = found["current"]
    if current is None:
        return {**base, "text": say("Your checks show every step on this path. Time to build and apply.",
                                    "Is path ke saare steps ho gaye. Ab projects banao aur apply karo.")}
    step = STEPS[current]
    source = f"{found['role_name']} path"
    reply = {**base, "source": source, "step": current, "quiz": bool(step["questions"])}
    order = " → ".join(STEPS[k]["name"] for k in keys)
    if intent in ("start", "order"):
        reply["text"] = say(f"Start with {step['name']}. The order I suggest: {order}.",
                            f"Pehle {step['name']} karo. Mera suggested order: {order}.")
    elif intent == "why":
        key = named or current
        reply.update(step=key, quiz=bool(STEPS[key]["questions"]))
        reply["text"] = f"{STEPS[key]['name']}: {STEPS[key]['why']} " + say(
            f"You're ready to move on when: {STEPS[key]['ready']}", f"Aage tab badho jab: {STEPS[key]['ready']}")
    elif intent == "next":
        after = named or current
        following = keys[keys.index(after) + 1:]
        if named and following:
            reply.update(step=named, quiz=bool(STEPS[named]["questions"]))
            reply["text"] = say(f"After {STEPS[named]['name']} comes {STEPS[following[0]]['name']}. "
                                f"Check yourself on {STEPS[named]['name']} first.",
                                f"{STEPS[named]['name']} ke baad {STEPS[following[0]]['name']}. "
                                f"Pehle {STEPS[named]['name']} ka check de do.")
        else:
            reply["text"] = say(f"Your current step is {step['name']}. You're ready to move on when: {step['ready']}",
                                f"Abhi tumhara step {step['name']} hai. Aage tab badho jab: {step['ready']}")
    elif intent == "week":
        reply["text"] = say(f"This week, stay on {step['name']}. These two tasks are enough:",
                            f"Is hafte {step['name']} par raho. Ye do kaam kaafi hain:")
        reply["tasks"] = [{"title": t, "minutes": m} for t, m in step["tasks"]]
    else:  # ready
        quizzed = next((k for k in keys if k == named), current)
        reply.update(step=quizzed, quiz=bool(STEPS[quizzed]["questions"]))
        reply["text"] = (say(f"Let's check {STEPS[quizzed]['name']}. Answer a few short questions.",
                             f"Chalo {STEPS[quizzed]['name']} check karte hain. Kuch chhote sawaal.")
                         if reply["quiz"] else say(f"No quiz here. You're ready when: {STEPS[quizzed]['ready']}",
                                                   f"Iska quiz nahi hai. Ready tab ho jab: {STEPS[quizzed]['ready']}"))
    return reply