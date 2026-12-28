"""Starter paths. Choosing one copies it into your own roadmap, where you can change anything.
They are suggestions, not an official syllabus."""

TEMPLATES: dict[str, dict[str, list[str]]] = {
    "Data Analyst": {
        "Basics": ["Excel", "Statistics", "SQL queries"],
        "Core": ["SQL joins and window functions", "Python with Pandas", "Data cleaning"],
        "Show it": ["Power BI or Tableau", "Portfolio dashboard", "Interview practice"],
    },
    "Backend Developer": {
        "Basics": ["Python", "Git", "HTTP and REST"],
        "Core": ["FastAPI", "PostgreSQL", "Authentication", "Testing"],
        "Show it": ["Deployment", "Data structures and algorithms", "System design basics"],
    },
    "Machine Learning Engineer": {
        "Basics": ["Python", "Linear algebra", "Probability and statistics"],
        "Core": ["NumPy and Pandas", "scikit-learn", "Model evaluation", "Deep learning"],
        "Show it": ["End-to-end project", "Model deployment", "Paper reading"],
    },
    "Embedded Systems Engineer": {
        "Basics": ["C programming", "Digital electronics", "Microcontrollers"],
        "Core": ["Timers and interrupts", "UART, SPI and I2C", "RTOS basics", "PCB design"],
        "Show it": ["Hardware project", "Debugging with instruments", "Interview practice"],
    },
}