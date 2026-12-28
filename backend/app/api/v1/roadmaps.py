import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import Project, Roadmap, Skill, SkillResource, StudySession, Task, TaskSkill
from app.schemas.career_schemas import (
    LinkIn, ProjectIn, ProjectStatusIn, ResourceIn, RoadmapIn, SkillIn, SkillStatusIn,
)
from app.schemas.collab_schemas import ShareIn
from app.services import collab_service as collab
from app.services.study_service import owned, session_seconds
from app.services.templates import TEMPLATES

router = APIRouter(prefix="/roadmaps", tags=["career roadmaps"])


def _skill(db: Session, skill_id: uuid.UUID, auth: Auth) -> Skill:
    skill = db.get(Skill, skill_id)
    if skill is None:
        raise HTTPException(404, "Not found.")
    owned(db, Roadmap, skill.roadmap_id, auth.user.id)
    return skill


def _project(db: Session, project_id: uuid.UUID, auth: Auth) -> Project:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(404, "Not found.")
    owned(db, Roadmap, project.roadmap_id, auth.user.id)
    return project


def _practice(db: Session, skill_ids: list[uuid.UUID]) -> dict[uuid.UUID, dict]:
    """Per skill: its linked tasks, how many are done and the time studied on them."""
    result = {i: {"tasks": [], "done": 0, "seconds": 0} for i in skill_ids}
    if not skill_ids:
        return result
    rows = db.execute(select(TaskSkill.skill_id, Task).join(Task, Task.id == TaskSkill.task_id)
                      .where(TaskSkill.skill_id.in_(skill_ids))).all()
    skill_of = {}
    for skill_id, task in rows:
        skill_of[task.id] = skill_id
        done = task.status == "completed"
        result[skill_id]["tasks"].append({"id": str(task.id), "title": task.title, "done": done})
        result[skill_id]["done"] += done
    if skill_of:
        for session in db.scalars(select(StudySession).where(StudySession.task_id.in_(skill_of))):
            result[skill_of[session.task_id]]["seconds"] += session_seconds(session)
    return result


def _out(db: Session, roadmap: Roadmap, own: bool) -> dict:
    # A partner sees names and statuses only, never tasks, study time or saved links.
    practice = _practice(db, [s.id for s in roadmap.skills]) if own else {}
    skills = []
    for s in roadmap.skills:
        item = {"id": str(s.id), "stage": s.stage, "name": s.name, "status": s.status}
        if own:
            p = practice[s.id]
            item.update(
                resources=[{"id": str(r.id), "title": r.title, "url": r.url} for r in s.resources],
                tasks=p["tasks"], tasks_done=p["done"], minutes=p["seconds"] // 60,
            )
        skills.append(item)
    total = len(skills)
    completed = sum(s["status"] == "completed" for s in skills)
    return {
        "id": str(roadmap.id), "title": roadmap.title, "target_date": roadmap.target_date,
        "shared": roadmap.shared, "percent": round(100 * completed / total) if total else 0,
        "completed": completed, "total": total, "skills": skills,
        "projects": [{"id": str(p.id), "title": p.title, "url": p.url if own else "", "status": p.status}
                     for p in roadmap.projects],
    }


@router.get("")
def overview(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    mine = db.scalars(select(Roadmap).where(Roadmap.user_id == auth.user.id).order_by(Roadmap.created_at))
    partner = collab.partner_of(db, auth.user.id)
    theirs = []
    if partner:
        theirs = db.scalars(select(Roadmap).where(
            Roadmap.user_id == partner.id, Roadmap.shared.is_(True)).order_by(Roadmap.created_at))
    return {
        "mine": [_out(db, r, True) for r in mine],
        "partner_name": partner.name if partner else None,
        "partner": [_out(db, r, False) for r in theirs],
        "templates": list(TEMPLATES),
    }


@router.post("", status_code=201)
def add_roadmap(data: RoadmapIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    if data.template and data.template not in TEMPLATES:
        raise HTTPException(422, "Unknown starter path.")
    roadmap = Roadmap(user_id=auth.user.id, title=data.title, target_date=data.target_date)
    position = 0
    for stage, names in TEMPLATES.get(data.template or "", {}).items():
        for name in names:
            roadmap.skills.append(Skill(stage=stage, name=name, position=position))
            position += 1
    db.add(roadmap)
    db.commit()
    return {"id": str(roadmap.id)}


@router.delete("/{roadmap_id}", status_code=204)
def delete_roadmap(roadmap_id: uuid.UUID, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    db.delete(owned(db, Roadmap, roadmap_id, auth.user.id))
    db.commit()


@router.put("/{roadmap_id}/sharing", status_code=204)
def share(roadmap_id: uuid.UUID, data: ShareIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    roadmap = owned(db, Roadmap, roadmap_id, auth.user.id)
    if data.shared:
        collab.need_partner(db, auth.user.id)
    roadmap.shared = data.shared
    db.commit()


@router.post("/{roadmap_id}/skills", status_code=201)
def add_skill(roadmap_id: uuid.UUID, data: SkillIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    roadmap = owned(db, Roadmap, roadmap_id, auth.user.id)
    position = max((s.position for s in roadmap.skills), default=-1) + 1
    roadmap.skills.append(Skill(stage=data.stage, name=data.name, position=position))
    db.commit()
    return {"ok": True}


@router.put("/skills/{skill_id}", status_code=204)
def set_status(skill_id: uuid.UUID, data: SkillStatusIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _skill(db, skill_id, auth).status = data.status
    db.commit()


@router.delete("/skills/{skill_id}", status_code=204)
def delete_skill(skill_id: uuid.UUID, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    db.delete(_skill(db, skill_id, auth))
    db.commit()


@router.post("/skills/{skill_id}/resources", status_code=201)
def add_resource(skill_id: uuid.UUID, data: ResourceIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    skill = _skill(db, skill_id, auth)  # keep a reference while changing its list
    skill.resources.append(SkillResource(title=data.title, url=data.url))
    db.commit()
    return {"ok": True}


@router.delete("/resources/{resource_id}", status_code=204)
def delete_resource(resource_id: uuid.UUID, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    resource = db.get(SkillResource, resource_id)
    if resource is None:
        raise HTTPException(404, "Not found.")
    _skill(db, resource.skill_id, auth)
    db.delete(resource)
    db.commit()


@router.put("/skills/{skill_id}/tasks/{task_id}", status_code=204)
def link_task(skill_id: uuid.UUID, task_id: uuid.UUID, data: LinkIn,
              auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _skill(db, skill_id, auth)
    owned(db, Task, task_id, auth.user.id)
    existing = db.get(TaskSkill, task_id)
    if data.linked:
        if existing:
            existing.skill_id = skill_id
        else:
            db.add(TaskSkill(task_id=task_id, skill_id=skill_id))
    elif existing and existing.skill_id == skill_id:
        db.delete(existing)
    db.commit()


@router.post("/{roadmap_id}/projects", status_code=201)
def add_project(roadmap_id: uuid.UUID, data: ProjectIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    roadmap = owned(db, Roadmap, roadmap_id, auth.user.id)
    roadmap.projects.append(Project(title=data.title, url=data.url))
    db.commit()
    return {"ok": True}


@router.put("/projects/{project_id}", status_code=204)
def project_status(project_id: uuid.UUID, data: ProjectStatusIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _project(db, project_id, auth).status = data.status
    db.commit()


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(project_id: uuid.UUID, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    db.delete(_project(db, project_id, auth))
    db.commit()