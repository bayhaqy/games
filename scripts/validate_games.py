"""Validate games.json. Stdlib only; exit 1 on any error."""
import json, pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
data = json.loads((root / "games.json").read_text(encoding="utf-8"))
playlists = {p["id"] for p in data["playlists"]}
errors, seen = [], set()
required = ("slug", "title", "type", "url", "genres", "emoji", "accent", "description",
            "playlists", "developer", "source", "addedAt")
for i, g in enumerate(data["games"]):
    name = g.get("slug", f"#{i}")
    errors += [f"{name}: missing {k}" for k in required if not g.get(k)]
    if not re.fullmatch(r"[a-z0-9-]+", g.get("slug", "")):
        errors.append(f"{name}: bad slug")
    if name in seen:
        errors.append(f"{name}: duplicate slug")
    seen.add(name)
    if not g.get("description", {}).get("en"):
        errors.append(f"{name}: missing English description")
    if not g.get("developer", {}).get("name"):
        errors.append(f"{name}: missing developer name")
    errors += [f"{name}: unknown playlist {p}" for p in g.get("playlists", []) if p not in playlists]
    if not re.fullmatch(r"#[0-9A-Fa-f]{6}", g.get("accent", "")):
        errors.append(f"{name}: bad accent colour")
    if g.get("type") == "external":
        if not g.get("url", "").startswith("https://"):
            errors.append(f"{name}: external url must be https")
    elif g.get("type") == "hosted":
        if g.get("url") != f"{name}/" or not (root / name / "index.html").is_file():
            errors.append(f"{name}: hosted game folder missing")
    else:
        errors.append(f"{name}: type must be hosted or external")
    for url in (g.get("source"), g.get("license"), g.get("video"), g.get("developer", {}).get("url")):
        if url and not url.startswith("https://"):
            errors.append(f"{name}: link must be https: {url}")
for g in data["games"]:
    image = g.get("image", "")
    if image and not image.startswith("https://") and not (root / image).is_file():
        errors.append(f"{g.get('slug')}: image not found: {image}")
print("\n".join(errors) or f"OK: {len(seen)} games")
sys.exit(1 if errors else 0)
