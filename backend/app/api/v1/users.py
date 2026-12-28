from datetime import datetime, timezone
from io import BytesIO

from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.core.security import hash_password, verify_password
from app.repositories import users
from app.schemas.user import PasswordIn, ProfileIn, UserOut

router = APIRouter(prefix="/users", tags=["users"])
MAX_UPLOAD = 2 * 1024 * 1024
MAX_PIXELS = 25_000_000


@router.get("/me", response_model=UserOut)
def me(auth: Auth = Depends(current_auth)):
    return auth.user


@router.put("/me", response_model=UserOut)
def update_me(data: ProfileIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    for field, value in data.model_dump().items():
        setattr(auth.user, field, value)
    db.commit()
    return auth.user


@router.put("/me/password", status_code=204)
def change_password(
    data: PasswordIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)
):
    if not verify_password(auth.user.password_hash, data.current_password):
        raise HTTPException(400, "Current password is incorrect.")
    auth.user.password_hash = hash_password(data.new_password)
    users.revoke_sessions(db, auth.user.id, datetime.now(timezone.utc), keep=auth.session_id)
    db.commit()


@router.put("/me/avatar", response_model=UserOut)
def upload_avatar(
    file: UploadFile, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)
):
    raw = file.file.read(MAX_UPLOAD + 1)
    if len(raw) > MAX_UPLOAD:
        raise HTTPException(413, "Choose an image under 2 MB.")
    try:
        # The real file content is checked, not the file name or declared type.
        image = Image.open(BytesIO(raw), formats=["PNG", "JPEG", "WEBP"])
        if image.width * image.height > MAX_PIXELS:
            raise HTTPException(413, "That image has too many pixels.")
        image = ImageOps.fit(ImageOps.exif_transpose(image).convert("RGB"), (256, 256))
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(415, "Use a PNG, JPEG or WebP image.") from None
    output = BytesIO()
    image.save(output, "WEBP", quality=85)  # re-encoding also drops metadata
    auth.user.avatar = output.getvalue()
    auth.user.avatar_version += 1
    db.commit()
    return auth.user


@router.get("/me/avatar")
def my_avatar(auth: Auth = Depends(current_auth)):
    if auth.user.avatar is None:
        raise HTTPException(404, "No profile picture yet.")
    return Response(auth.user.avatar, media_type="image/webp")
