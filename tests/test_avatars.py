"""Avatars: the generated pictures, uploaded photos, and the addresses that serve them."""

import io

import pytest
from PIL import Image
from starlette.testclient import TestClient

from project5 import avatars, store
from project5.project5 import api


def test_generated_avatars_are_drawn_from_their_name():
    specs = avatars.random_specs(33, seed=7)
    assert len(set(specs)) == 33
    assert specs == avatars.random_specs(33, seed=7)  # same seed, same set
    for spec in specs:
        assert avatars.valid(spec)
        picture = avatars.svg(spec)
        assert picture.startswith("<svg") and "<script" not in picture
        assert avatars.spec_of(avatars.url(spec)) == spec


@pytest.mark.parametrize("spec", ["nope-6b9bd2-faf7f2", "clover-xyz123-faf7f2", "clover-6b9bd2", "../etc/passwd", ""])
def test_a_made_up_avatar_name_is_refused(spec):
    assert avatars.svg(spec) is None
    assert avatars.spec_of(f"/avatar/gen/{spec}.svg") == ""


def _picture(size=(600, 300), mode="RGB", fmt="PNG"):
    out = io.BytesIO()
    Image.new(mode, size, "red").save(out, fmt)
    return out.getvalue()


def test_an_uploaded_photo_becomes_a_small_square_jpeg():
    jpeg = avatars.process_photo(_picture())
    image = Image.open(io.BytesIO(jpeg))
    assert image.format == "JPEG" and image.size == (avatars.PHOTO_PIXELS, avatars.PHOTO_PIXELS)
    assert len(jpeg) < 20_000
    assert Image.open(io.BytesIO(avatars.process_photo(_picture(mode="RGBA")))).mode == "RGB"  # transparent PNGs too


@pytest.mark.parametrize("data", [b"", b"not an image", b"GIF89a" + b"\x00" * 20,
                                  b"x" * (avatars.MAX_UPLOAD_BYTES + 1)])
def test_something_that_is_not_a_picture_is_refused(data):
    with pytest.raises(ValueError):
        avatars.process_photo(data)


def test_photos_are_kept_and_served_and_a_new_one_gets_a_new_address():
    user = store.create_user("Ada", "ada@example.com", "guitar2026")
    first = store.save_avatar_photo(user.id, avatars.process_photo(_picture()))
    assert first.startswith(f"/avatar/{user.id}.jpg?v=")
    client = TestClient(api)
    got = client.get(f"/avatar/{user.id}.jpg")
    assert got.status_code == 200 and got.headers["content-type"] == "image/jpeg"
    assert Image.open(io.BytesIO(got.content)).size[0] == avatars.PHOTO_PIXELS
    assert client.get("/avatar/nobody.jpg").status_code == 404


def test_generated_avatars_are_served_as_images():
    client = TestClient(api)
    spec = avatars.random_specs(1, seed=3)[0]
    got = client.get(avatars.url(spec))
    assert got.status_code == 200 and got.headers["content-type"] == "image/svg+xml" and "<svg" in got.text
    assert client.get("/avatar/gen/evil-000000-000000.svg").status_code == 404
