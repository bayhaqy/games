"""Write the crawlable game list, JSON-LD, sitemap dates and llms.txt from games.json.

Search and AI crawlers often skip JavaScript, so the list must exist in the HTML.
Run after editing games.json. With --check, exit 1 if the files are out of date.
"""
import datetime, html, json, pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
base = "https://bayhaqy.my.id/games/"
games = json.loads((root / "games.json").read_text(encoding="utf-8"))["games"]
link = lambda g: g["url"] if g["type"] == "external" else base + g["url"]
text = lambda g: g["description"]["en"]

items = "".join(
    f'\n        <article><h3><a href="{html.escape(link(g))}">{html.escape(g["title"])}</a></h3>'
    f'<p>{html.escape(text(g))} By {html.escape(g["developer"]["name"])}.</p></article>'
    for g in games)
ld = json.dumps({
    "@context": "https://schema.org", "@type": "ItemList", "name": "Bayhaqy Arcade Games", "url": base,
    "itemListElement": [{"@type": "ListItem", "position": i, "name": g["title"], "url": link(g)}
                        for i, g in enumerate(games, 1)],
}, ensure_ascii=False, indent=1).replace("</", "<\\/")

index = root / "index.html"
page = index.read_text(encoding="utf-8")
page, a = re.subn(r'(<div class="games-grid" id="gamesGrid">).*?(<!--/list--></div>|</div>)',
                  lambda m: m[1] + items + "\n      <!--/list--></div>", page, count=1, flags=re.S)
page, b = re.subn(r'<script type="application/ld\+json">(?:(?!</script>).)*?"ItemList".*?</script>',
                  lambda m: '<script type="application/ld+json">\n' + ld + "\n  </script>", page, flags=re.S)
if a != 1 or b != 1:
    sys.exit(f"index.html markers not found (grid={a}, jsonld={b})")

llms = ("# Bayhaqy Arcade\n\n> Free browser games, no install needed: original mini games plus community "
        "picks and game portals, credited to their creators. By Achmad Bayhaqy.\n\n## Games\n\n" +
        "".join(f'- [{g["title"]}]({link(g)}): {text(g)} By {g["developer"]["name"]}.\n' for g in games))

outputs = {index: page, root / "llms.txt": llms}
if "--check" in sys.argv:
    stale = [p.name for p, v in outputs.items() if not p.is_file() or p.read_text(encoding="utf-8") != v]
    print("Out of date: " + ", ".join(stale) + " (run scripts/build_seo.py)" if stale else "SEO files OK")
    sys.exit(1 if stale else 0)
for p, v in outputs.items():
    p.write_text(v, encoding="utf-8")
sitemap = root / "sitemap.xml"
today = datetime.date.today().isoformat()
sitemap.write_text(re.sub(r"(<loc>" + re.escape(base) + r"</loc>\s*<lastmod>)[^<]*", r"\g<1>" + today,
                          sitemap.read_text(encoding="utf-8")), encoding="utf-8")
print("SEO files written")
