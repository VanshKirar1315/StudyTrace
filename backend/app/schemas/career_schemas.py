from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, StringConstraints

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Stage = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
# Only web addresses, so a saved link can never run a script.
Url = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500, pattern=r"^https?://\S+$")]


class RoadmapIn(BaseModel):
    title: Name
    target_date: date | None = None
    template: str | None = None


class SkillIn(BaseModel):
    stage: Stage
    name: Name


class SkillStatusIn(BaseModel):
    status: Literal["not_started", "learning", "completed"]


class ResourceIn(BaseModel):
    title: Title
    url: Url


class ProjectIn(BaseModel):
    title: Title
    url: Url | Literal[""] = ""


class ProjectStatusIn(BaseModel):
    status: Literal["planned", "building", "done"]


class LinkIn(BaseModel):
    linked: bool