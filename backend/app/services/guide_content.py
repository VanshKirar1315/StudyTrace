"""What Ask Trace knows: the order of steps for three roles, and short checks for each step.

Question format: (question, four options, index of the right one).
"""

ROLES = {
    "ml": ("Machine Learning", ["python", "desc_stats", "probability", "inferential", "linalg", "ml_models"]),
    "da": ("Data Analyst", ["excel", "sql", "desc_stats", "inferential", "dashboards", "python"]),
    "sde": ("Software Developer (SDE)", ["language", "dsa", "core_cs", "projects"]),
}

# What each step needs first, per role.
NEEDS = {
    "ml": {"desc_stats": ["python"], "probability": ["desc_stats"], "inferential": ["probability"],
           "linalg": ["python"], "ml_models": ["inferential", "linalg"]},
    "da": {"sql": ["excel"], "desc_stats": ["excel"], "inferential": ["desc_stats"],
           "dashboards": ["sql", "desc_stats"], "python": ["sql"]},
    "sde": {"dsa": ["language"], "core_cs": ["language"], "projects": ["dsa"]},
}

STEPS = {
    "python": {
        "name": "Python basics", "why": "Every later step is practised in code, so this comes first.",
        "ready": "You can load a CSV with Pandas and clean it.",
        "tasks": [("Practise Python functions and lists", 45), ("Clean one CSV file with Pandas", 60)],
        "questions": [
            ("What is len([1, [2, 3], 4])?", ["3", "4", "2", "An error"], 0),
            ("Which of these can be changed after it is created?", ["A tuple", "A string", "A list", "An integer"], 2),
            ("What does a function return if it has no return statement?", ["0", "None", "False", "An empty string"], 1),
        ]},
    "desc_stats": {
        "name": "Descriptive statistics", "why": "You need to describe data before you can model it.",
        "ready": "You can explain the mean, spread and correlation of a dataset.",
        "tasks": [("Find mean, median and spread of one dataset", 45), ("Plot and explain one correlation", 45)],
        "questions": [
            ("Which is least affected by one very large value?", ["Mean", "Median", "Range", "Variance"], 1),
            ("Standard deviation measures", ["the middle value", "the most common value", "how spread out values are", "the number of values"], 2),
            ("A correlation of -0.9 means", ["no relationship", "a strong negative linear relationship", "a weak positive relationship", "one variable causes the other"], 1),
        ]},
    "probability": {
        "name": "Probability", "why": "Models express uncertainty as probability.",
        "ready": "You can use conditional probability and Bayes' rule.",
        "tasks": [("Solve 10 conditional probability questions", 60), ("Work through Bayes' rule with an example", 45)],
        "questions": [
            ("Two fair coins are tossed. P(both heads) is", ["1/2", "1/3", "1/4", "3/4"], 2),
            ("If A and B are independent, P(A and B) equals", ["P(A) + P(B)", "P(A) x P(B)", "P(A) / P(B)", "P(A) - P(B)"], 1),
            ("P(A given B) equals", ["P(A and B) / P(B)", "P(B) / P(A)", "P(A) x P(B)", "P(A and B) x P(B)"], 0),
        ]},
    "inferential": {
        "name": "Inferential statistics", "why": "It tells you whether a difference could be chance.",
        "ready": "You can say what a p-value does and does not tell you.",
        "tasks": [("Study confidence intervals with one example", 45), ("Run one hypothesis test and explain it", 60)],
        "questions": [
            ("A small p-value means the data would be", ["unlikely if the null hypothesis were true", "proof the null is false", "very likely under the null", "free of errors"], 0),
            ("With a larger sample, a confidence interval usually becomes", ["wider", "narrower", "unchanged", "negative"], 1),
            ("A Type I error is", ["missing a real effect", "rejecting a true null hypothesis", "using a small sample", "a typing mistake in data"], 1),
        ]},
    "linalg": {
        "name": "Linear algebra and gradients", "why": "Models store data as matrices and learn by following gradients.",
        "ready": "You can code linear regression with gradient descent.",
        "tasks": [("Practise matrix multiplication by hand and in NumPy", 45), ("Code gradient descent for a straight line", 75)],
        "questions": [
            ("A 2x3 matrix times a 3x4 matrix gives a matrix of size", ["3x3", "2x4", "4x2", "It is not defined"], 1),
            ("The derivative of x squared is", ["x", "2x", "x cubed", "2"], 1),
            ("Gradient descent moves the weights", ["along the gradient", "against the gradient", "at random", "only upwards"], 1),
        ]},
    "ml_models": {
        "name": "ML models and evaluation", "why": "Now the maths and code come together.",
        "ready": "Your model beats a simple baseline on data it has not seen.",
        "tasks": [("Train logistic regression and compare with a baseline", 75), ("Write what precision and recall mean for your model", 30)],
        "questions": [
            ("Overfitting means the model", ["does well on training data but poorly on new data", "does poorly on training data only", "has too little training accuracy", "cannot be trained"], 0),
            ("The test set should be used to", ["train the model", "tune every setting", "estimate performance on unseen data", "create features"], 2),
            ("On data with 99% one class, accuracy alone is", ["enough", "misleading", "always zero", "the same as recall"], 1),
        ]},
    "excel": {
        "name": "Excel", "why": "Most analyst work still starts in a spreadsheet.",
        "ready": "You can summarise a messy sheet with a pivot table.",
        "tasks": [("Practise lookups and pivot tables", 45), ("Clean and summarise one messy sheet", 60)],
        "questions": [
            ("Which tool groups and totals rows without writing formulas?", ["Pivot table", "Freeze panes", "Spell check", "Wrap text"], 0),
            ("In $A$1, the dollar signs", ["format it as money", "keep the reference fixed when copied", "hide the cell", "add one"], 1),
            ("Which function looks up a value in another column?", ["SUM", "XLOOKUP", "LEN", "TODAY"], 1),
        ]},
    "sql": {
        "name": "SQL", "why": "Company data lives in databases.",
        "ready": "You can answer a question using joins and GROUP BY.",
        "tasks": [("Solve 10 questions on joins", 60), ("Practise GROUP BY and HAVING", 45)],
        "questions": [
            ("Which join keeps every row of the left table?", ["INNER JOIN", "LEFT JOIN", "CROSS JOIN", "None of these"], 1),
            ("HAVING filters", ["rows before grouping", "groups after grouping", "columns", "table names"], 1),
            ("COUNT(column) counts", ["all rows", "only rows where the column is not NULL", "only distinct values", "columns"], 1),
        ]},
    "dashboards": {
        "name": "Dashboards", "why": "Your results need to be understood by other people.",
        "ready": "Someone else can read your dashboard without help.",
        "tasks": [("Build one dashboard with three charts", 90), ("Ask a friend to read it and fix what confuses them", 30)],
        "questions": [
            ("To show a trend over months, the best chart is usually a", ["line chart", "pie chart", "single number", "word cloud"], 0),
            ("A bar chart's value axis should normally start at", ["the smallest value", "zero", "any number", "the average"], 1),
            ("To compare sales across many categories, use", ["a sorted bar chart", "a 3D pie chart", "one gauge", "a line between categories"], 0),
        ]},
    "language": {
        "name": "One programming language", "why": "Learn one well before adding more.",
        "ready": "You can write a small program without copying.",
        "tasks": [("Practise loops, functions and collections", 45), ("Write a small program from scratch", 60)],
        "questions": [
            ("A loop that never ends is usually caused by", ["a condition that never becomes false", "too many comments", "a short variable name", "using a function"], 0),
            ("Array index numbering in Python, Java and C++ starts at", ["0", "1", "-1", "any number"], 0),
            ("A function is mainly used to", ["reuse a block of logic", "make code slower", "store files", "avoid variables"], 0),
        ]},
    "dsa": {
        "name": "Data structures and algorithms", "why": "It is what coding rounds test.",
        "ready": "You can solve easy problems and explain their complexity.",
        "tasks": [("Solve 3 array problems", 60), ("Solve 2 hashing problems", 45)],
        "questions": [
            ("Binary search needs the data to be", ["sorted", "unique", "small", "numbers only"], 0),
            ("A stack removes items in this order", ["first in, first out", "last in, first out", "random", "smallest first"], 1),
            ("Average lookup time in a hash table is", ["O(1)", "O(n squared)", "O(n log n)", "O(2 to the n)"], 0),
        ]},
    "core_cs": {
        "name": "Core CS subjects", "why": "OS, DBMS and networks come up in interviews.",
        "ready": "You can explain a process, a transaction and an HTTP request.",
        "tasks": [("Revise processes and threads", 45), ("Revise DBMS transactions", 45)],
        "questions": [
            ("Threads of one process share", ["the same memory space", "nothing", "only the screen", "separate address spaces"], 0),
            ("In ACID, the A stands for", ["Atomicity", "Availability", "Access", "Automation"], 0),
            ("HTTP status 404 means", ["server error", "not found", "success", "redirect"], 1),
        ]},
    "projects": {
        "name": "Projects", "why": "They show you can build something that works.",
        "ready": "One project is deployed and you can explain every choice.",
        "tasks": [("Plan one small project and its features", 45), ("Build the first working version", 120)],
        "questions": []},
}