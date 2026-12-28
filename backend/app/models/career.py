"""Career roadmaps: skills grouped into stages, resources, projects and task links."""

import uuid
from datetime import date

from sqlalchemy import Date, ForeignKey, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.user import Timestamps


def pk() -> Mapped[uuid.UUID]:
    return mapped_column(Uuid, primary_key=True, default=uuid.uuid4)


def link(target: str, **kw) -> Mapped[uuid.UUID]:
    return mapped_column(ForeignKey(target, ondelete="CASCADE"), **kw)


class Roadmap(Timestamps, Base):
    __tablename__ = "roadmaps"

    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = link("users.id", index=True)
    title: Mapped[str] = mapped_column(String(80))
    target_date: Mapped[date | None] = mapped_column(Date)
    shared: Mapped[bool] = mapped_column(default=False)

    skills: Mapped[list["Skill"]] = relationship(
        cascade="all, delete-orphan", order_by="Skill.position", lazy="selectin"
    )
    projects: Mapped[list["Project"]] = relationship(
        cascade="all, delete-orphan", order_by="Project.created_at", lazy="selectin"
    )


class Skill(Timestamps, Base):
    __tablename__ = "skills"

    id: Mapped[uuid.UUID] = pk()
    roadmap_id: Mapped[uuid.UUID] = link("roadmaps.id", index=True)
    stage: Mapped[str] = mapped_column(String(60))
    name: Mapped[str] = mapped_column(String(80))
    status: Mapped[str] = mapped_column(String(20), default="not_started")
    position: Mapped[int] = mapped_column(default=0)

    resources: Mapped[list["SkillResource"]] = relationship(
        cascade="all, delete-orphan", order_by="SkillResource.created_at", lazy="selectin"
    )


class SkillResource(Timestamps, Base):
    __tablename__ = "skill_resources"

    id: Mapped[uuid.UUID] = pk()
    skill_id: Mapped[uuid.UUID] = link("skills.id", index=True)
    title: Mapped[str] = mapped_column(String(120))
    url: Mapped[str] = mapped_column(String(500))


class Project(Timestamps, Base):
    __tablename__ = "projects"

    id: Mapped[uuid.UUID] = pk()
    roadmap_id: Mapped[uuid.UUID] = link("roadmaps.id", index=True)
    title: Mapped[str] = mapped_column(String(120))
    url: Mapped[str] = mapped_column(String(500), default="")
    status: Mapped[str] = mapped_column(String(20), default="planned")


class TaskSkill(Base):
    """A task practises at most one skill."""

    __tablename__ = "task_skills"

    task_id: Mapped[uuid.UUID] = link("tasks.id", primary_key=True)
    skill_id: Mapped[uuid.UUID] = link("skills.id", index=True)