"""Small, optional questions for two study partners. The questions live here; only answers are stored."""

# (key, group, emoji, question, choices)
QUESTIONS = [
    ("chai_coffee", "Foodie", "☕", "Chai or coffee?", ["Chai, always", "Coffee", "Both", "Neither"]),
    ("foodie", "Foodie", "🍕", "How foodie are you?", ["Full foodie", "Depends on mood", "Food is just fuel"]),
    ("comfort", "Foodie", "🍜", "Your comfort food?", ["Maggi", "Momos", "Ghar ka khana", "Pizza"]),
    ("sweet", "Foodie", "🍨", "Sweet or spicy?", ["Sweet", "Spicy", "Both at once"]),
    ("golgappa", "Foodie", "🥟", "Golgappe: how many before you stop?", ["6 and done", "10 to 15", "Who is counting"]),
    ("morning", "Daily life", "🌅", "Early bird or night owl?", ["Early bird", "Night owl", "Always sleepy"]),
    ("alarm", "Daily life", "⏰", "How many alarms in the morning?", ["Just one", "Three or four", "A whole orchestra"]),
    ("weekend", "Daily life", "🛋️", "Ideal Sunday?", ["Sleeping in", "Going out", "Binge watching", "Learning something"]),
    ("phone", "Daily life", "📱", "First thing you open on your phone?", ["Instagram", "WhatsApp", "YouTube", "Nothing, I am a saint"]),
    ("trip", "Vibes", "🏔️", "Mountains or beach?", ["Mountains", "Beach", "My own bed"]),
    ("music", "Vibes", "🎧", "What is on your playlist?", ["Bollywood", "Lo-fi", "Punjabi", "A bit of everything"]),
    ("rain", "Vibes", "🌧️", "It is raining. You...", ["Want chai and pakode", "Stay under a blanket", "Go get wet"]),
    ("mood", "Vibes", "🔋", "What recharges you?", ["Alone time", "Friends", "Food", "Sleep"]),
    ("gift", "Vibes", "🎁", "Best kind of gift?", ["Something useful", "Handmade", "Food", "A surprise"]),
    ("hobby", "Hobbies", "🎨", "Free hour. You pick?", ["Games", "Music", "Sketching or craft", "Sports"]),
    ("watch", "Hobbies", "🎬", "What do you watch most?", ["Series", "Movies", "Reels and shorts", "Tech videos"]),
    ("game", "Hobbies", "🎮", "Games: your level?", ["Pro", "Casual", "I only watch"]),
    ("read", "Hobbies", "📚", "Books?", ["Love them", "Only for exams", "I own them, that counts"]),
    ("study_style", "Study", "✏️", "How do you learn best?", ["Videos", "Notes", "Doing problems", "Teaching someone"]),
    ("exam", "Study", "😅", "The night before an exam?", ["Calm revision", "Full panic", "Sleep and hope"]),
    ("stuck", "Study", "🧩", "When you are stuck, what helps?", ["A hint", "Explain it fully", "A short break", "Just encouragement"]),
    ("cheer", "Study", "📣", "How should I cheer you up?", ["Send a meme", "Send food", "Say you can do it", "Leave me be for a bit"]),
    ("dream", "Study", "🚀", "Dream right now?", ["A great job", "My own startup", "Higher studies", "Still figuring out"]),
]
KEYS = {q[0] for q in QUESTIONS}


def view(mine: dict[str, str], theirs: dict[str, str]) -> list[dict]:
    """A partner's answer is shown only once you have answered the same question."""
    return [{"key": key, "group": group, "emoji": emoji, "text": text, "choices": choices,
             "mine": mine.get(key), "partner_answered": key in theirs,
             "theirs": theirs.get(key) if key in mine else None}
            for key, group, emoji, text, choices in QUESTIONS]