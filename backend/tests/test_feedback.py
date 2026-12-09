from __future__ import annotations

from app.config import get_settings
from app.services import feedback as feedback_svc

BODY = {
    "category": "Bug / something is broken", "severity": "Major", "page": "Work packages",
    "summary": "Export fails",
    "contactEmail": "a@b.com", "url": "http://localhost:5179/x", "userAgent": "pytest",
}
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 32


def test_feedback_is_stored_and_emailed_with_screenshots(client, monkeypatch):
    sent = []
    monkeypatch.setattr(get_settings(), "smtp_host", "smtp.test")
    monkeypatch.setattr(feedback_svc, "_send", sent.append)
    r = client.post("/feedback", data=BODY, files=[("screenshots", ("shot.png", PNG, "image/png"))])
    assert r.status_code == 201 and r.json()["emailed"] is True
    msg = sent[0]
    assert msg["To"] == "sadhika.jain@maersk.com, piyush.phaske@maersk.com, yukta.shah@maersk.com"
    assert "Export fails" in msg["Subject"] and msg["Reply-To"] == "a@b.com"
    assert [p.get_filename() for p in msg.iter_attachments()] == ["shot.png"]


def test_feedback_without_smtp_is_still_saved(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "smtp_host", "")
    r = client.post("/feedback", data=BODY)
    assert r.status_code == 201 and r.json()["emailed"] is False


def test_feedback_rejects_bad_input(client):
    assert client.post("/feedback", data={**BODY, "summary": ""}).status_code == 422
    r = client.post("/feedback", data=BODY, files=[("screenshots", ("notes.exe", b"x", "application/octet-stream"))])
    assert r.status_code == 400
