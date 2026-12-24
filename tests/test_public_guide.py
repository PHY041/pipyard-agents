"""Check public and loopback guide navigation without starting a server."""

from html.parser import HTMLParser
from pathlib import Path
import re
import unittest
from urllib.parse import urljoin, urlsplit
import xml.etree.ElementTree as ET

import village

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
BASE = "https://phy041.github.io/pipyard-agents/"
ROUTE = r"(?:practice|farm)(?:-zh)?|(?:bridge|discuss)/(en|zh)|(?:farm-)?card/(en|zh)/[1-8]/(day|sunset|night)(/mint|/coral)?"


class Page(HTMLParser):
    def __init__(self, name):
        super().__init__()
        self.ids, self.links, self.canonical = set(), set(), []
        self.named_anchors = set()
        self.feed((DOCS / name).read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.add(a["id"])
        if tag == "a" and a.get("name"):
            self.named_anchors.add(a["name"])
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical.append(a["href"])
        self.links.update(a[k] for k in ("href", "src") if a.get(k))


class PublicGuideTest(unittest.TestCase):
    def test_practice_links_to_read_only_setup_in_both_languages(self):
        guide = Page("guide.html")
        self.assertTrue({"view", "view-zh"} <= guide.ids)
        commands = re.findall(
            r"<pre><code>(.*?)</code></pre>", (DOCS / "guide.html").read_text(encoding="utf-8")
        )
        active = [re.sub(r"</?span>", "", cmd) for cmd in commands if "--active-codex" in cmd]
        self.assertCountEqual(
            active,
            [
                f"{launcher} pipyard.py serve --live --active-codex --open"
                for launcher in ("python3", "py -3")
            ]
            * 2,
        )

    def test_discussion_links_use_only_fixed_demo_locales(self):
        guide = Page("guide.html")
        article = Page("roll-call.html")
        for name, lang in [("README.md", "en"), ("README.zh-CN.md", "zh")]:
            intro = (ROOT / name).read_text(encoding="utf-8").partition("![")[0]
            self.assertIn(f"]({BASE}#discuss/{lang})", intro)
            suffix = "-zh" if lang == "zh" else ""
            self.assertIn(f"./guide.html#view{suffix}", article.links)
            self.assertIn(f"demo-{lang}", guide.ids)
            self.assertIn(f"./#discuss/{lang}", article.links)
            self.assertIn(f"./#discuss/{lang}", guide.links)
        self.assertIsNone(re.fullmatch(ROUTE, "discuss/zh/other"))

    def test_demo_routes_do_not_target_html_elements(self):
        # A matching fragment target can scroll the header out of view and
        # move keyboard focus before the visitor has done anything.
        page = Page("index.html")
        targets = page.ids | page.named_anchors
        self.assertEqual({name for name in targets if re.fullmatch(ROUTE, name)}, set())

    def test_farm_routes_and_local_modules(self):
        self.assertTrue(
            {"theme-farm", "village", "farm-mail"} <= Page("index.html").ids
        )
        for module in DOCS.glob("*.js"):
            for child in re.findall(r'from "\./([^"]+)"', module.read_text(encoding="utf-8")):
                with self.subTest(module=module.name, dependency=child):
                    self.assertIn(child, village.ASSETS)
                    self.assertTrue((DOCS / child).is_file())
        for name, suffix in [("README.md", ""), ("README.zh-CN.md", "-zh")]:
            content = (ROOT / name).read_text(encoding="utf-8")
            self.assertIn(f"]({BASE}#farm{suffix})", content)
            for fragment in re.findall(re.escape(BASE) + r"#(farm[^)]+)\)", content):
                self.assertRegex(fragment, f"^(?:{ROUTE})$")

    def test_roll_call_discovery(self):
        self.assertIn("roll-call.html", village.ASSETS)
        url = BASE + "roll-call.html"
        sitemap = ET.parse(DOCS / "sitemap.xml")
        locations = {node.text for node in sitemap.findall(".//{*}loc")}
        self.assertTrue({BASE, BASE + "guide.html", url} <= locations)
        for name, suffix in [("README.md", ""), ("README.zh-CN.md", "#zh")]:
            intro = (ROOT / name).read_text(encoding="utf-8").partition("![")[0]
            self.assertIn(f"]({url}{suffix})", intro)
        guide = Page("guide.html")
        self.assertTrue({"./roll-call.html", "./roll-call.html#zh"} <= guide.links)
        page = Page("roll-call.html")
        self.assertEqual(page.canonical, [url])
        self.assertIn("zh", page.ids)

    def test_local_links_and_anchors(self):
        pages = {name: Page(name) for name in ("index.html", "guide.html", "roll-call.html")}
        for name, page in pages.items():
            for link in page.links:
                if urlsplit(link).scheme or urlsplit(link).netloc:
                    continue
                with self.subTest(page=name, link=link):
                    target = urlsplit(urljoin(BASE + name, link))
                    path = target.path.removeprefix(urlsplit(BASE).path) or "index.html"
                    self.assertIn(path, village.ASSETS)
                    self.assertTrue((DOCS / path).is_file())
                    route = path == "index.html" and re.fullmatch(ROUTE, target.fragment)
                    if target.fragment and not route:
                        self.assertIn(target.fragment, pages[path].ids)
