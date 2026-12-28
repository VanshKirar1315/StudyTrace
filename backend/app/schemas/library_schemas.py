from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from app.schemas.career_schemas import Title, Url

Tag = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=24)]
ChatText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class ResourceFields(BaseModel):
    title: Title
    body: str = Field(default="", max_length=20_000)
    url: Url | Literal[""] = ""
    tags: list[Tag] = Field(default_factory=list, max_length=8)
    shared: bool = False


class NewResource(ResourceFields):
    kind: Literal["note", "link"]


class MessageIn(BaseModel):
    body: ChatText


class StickerIn(BaseModel):
    sticker: Literal["nice", "done", "focus", "break", "streak", "help", "gm", "gn"]


class GifIn(BaseModel):
    # Only GIPHY's own media addresses, so the other person's browser is never sent anywhere else.
    url: str = Field(max_length=2000, pattern=r"^https://(media[0-9]*|i)\.giphy\.com/[^\s\"'<>\\]+$")


class SignalIn(BaseModel):
    """One step of setting up a call. The server only passes it to the partner."""

    kind: Literal["offer", "answer", "ice", "end", "decline", "busy"]
    call_id: str = Field(min_length=8, max_length=40)
    video: bool = False
    data: str = Field(default="", max_length=20_000)