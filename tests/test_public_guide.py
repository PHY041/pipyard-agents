"""Check public and loopback guide navigation without starting a server."""

from html.parser import HTMLParser
from pathlib import Path
import re
import struct
import unittest
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser
import xml.etree.ElementTree as ET

import codex_inbound
import village

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
BASE = "https://pipyard.dev/"
HANDOFF = "claude-code-codex.html"
PUBLIC_PAGES = ("index.html", "guide.html", "roll-call.html", HANDOFF)
ROUTE = r"(?:practice|farm)(?:-zh)?|(?:bridge|discuss|village)/(en|zh)|(?:farm-)?card/(en|zh)/[1-8]/(day|sunset|night)(/mint|/coral)?"


class Page(HTMLParser):
    def __init__(self, name):
        super().__init__()
        self.ids, self.links, self.canonical = set(), set(), []
        self.meta = {}
        self.buttons = {}
        self.anchors = []
        self.named_anchors = set()
        self.feed((DOCS / name).read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.add(a["id"])
            if tag == "button":
                self.buttons[a["id"]] = a
        if tag == "a":
            self.anchors.append(a)
            if a.get("name"):
                self.named_anchors.add(a["name"])
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical.append(a["href"])
        if tag == "meta" and "content" in a:
            key = a.get("property") or a.get("name")
            self.meta.setdefault(key, []).append(a["content"])
        self.links.update(a[k] for k in ("href", "src") if a.get(k))


class PublicGuideTest(unittest.TestCase):
    def test_live_paths_use_main_and_keep_release_downloads_offline(self):
        archive = "https://github.com/PHY041/pipyard-agents/archive/refs/"
        main, stable = archive + "heads/main.zip", archive + "tags/v0.2.0.zip"
        home = (DOCS / "index.html").read_text(encoding="utf-8")
        shared, practice = home.split('<div id="launch-practice">')
        self.assertIn(main, shared)
        self.assertNotIn(stable, shared)
        self.assertNotIn("--branch v0.2.0", shared)
        self.assertIn(stable, practice.split("</details>")[0])
        app = (DOCS / "app.js").read_text(encoding="utf-8")
        self.assertIn('$("#launch-practice").hidden = view', app)
        guide = (DOCS / "guide.html").read_text(encoding="utf-8")
        roll = (DOCS / "roll-call.html").read_text(encoding="utf-8")
        self.assertNotIn(stable, roll)
        for suffix, name in (("", "README.md"), ("-zh", "README.zh-CN.md")):
            with self.subTest(language=name):
                readme = (ROOT / name).read_text(encoding="utf-8")
                for key in ("folder", "view", "view-registered", "view-working", "team", "join", "skills", "check-reply"):
                    start = guide.split(f'id="{key}{suffix}"', 1)[1].split("</p>", 1)
                    block = start[0] if key != "skills" else start[1].split("</li>", 1)[0]
                    self.assertIn(main, block, key)
                    self.assertIn("pipyard-agents-main", block, key)
                    self.assertNotIn(stable, block, key)
                history = guide.split(f'id="check-reply{suffix}"', 1)[1].split(f'id="first-help{suffix}"', 1)[0]
                skills = guide.split(f'id="skills{suffix}"', 1)[1].split("</li>", 1)[0]
                for flag in ("--enable", "--disable", "--clear"):
                    self.assertIn(flag, history)
                    self.assertIn(flag, readme)
                for launcher in ("python3", "py -3"):
                    command = launcher + " pipyard.py doctor --skills"
                    self.assertIn(command, skills)
                    self.assertIn(command, readme)
                for source in (home, guide, readme):
                    self.assertLess(source.index(main), source.index(stable))
                    for branch, folder in (("main", "pipyard-agents-main"), ("v0.2.0", "pipyard-agents-0.2.0")):
                        self.assertIn(f"--branch {branch} --depth 1 https://github.com/PHY041/pipyard-agents.git {folder}", source)
                        self.assertIn(f"cd {folder}", source)

    def test_claude_receipt_distinguishes_terminal_history_and_reply(self):
        guide = (DOCS / "guide.html").read_text(encoding="utf-8")
        for suffix, name, heading in (("", "README.md", "**Already sent?**"),
                                      ("-zh", "README.zh-CN.md", "**问题已发出？**")):
            readme = (ROOT / name).read_text(encoding="utf-8")
            receipt = readme.split(heading, 1)[1].splitlines()[0]
            paragraph = guide.split(f'id="check-reply{suffix}"', 1)[1].split("</p>", 1)[0]
            for source, block in ((name, receipt), ("guide" + suffix, paragraph)):
                with self.subTest(source=source):
                    self.assertRegex(block, r"Claude Code.*ask.*wait.*unconfirmed.*logged: true")
                    self.assertRegex(block, r"logged: true.*(?:Saved history|历史).*observed.*(?:Only |只有 )[^ ]*answered")

    def test_roll_call_separates_skills_from_read_only_setup_in_each_language(self):
        article = (DOCS / "roll-call.html").read_text(encoding="utf-8")
        guide = Page("guide.html")
        for lang, suffix in (("en", ""), ("zh", "-zh")):
            with self.subTest(lang=lang):
                section = article.split(f'<section id="{lang}"', 1)[1].split("</section>", 1)[0]
                for target in ("skills", "view-registered"):
                    self.assertIn(f'href="./guide.html#{target}{suffix}"', section)
                    self.assertIn(target + suffix, guide.ids)

    def test_skill_setup_links_to_both_offline_checks_before_registration(self):
        guide = (DOCS / "guide.html").read_text(encoding="utf-8")
        for suffix, name, slug in (
            ("", "README.md", "install-the-pipyard-skills"),
            ("-zh", "README.zh-CN.md", "安装-pipyard-技能"),
        ):
            with self.subTest(name=name):
                block = guide.partition(f'id="skills{suffix}"')[2].partition("</ol>")[0]
                installer = block.split("pipyard.py install", 1)[0]
                self.assertIn('href="https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip"', installer)
                self.assertIn("<code>pipyard-agents-main</code>", installer)
                self.assertNotIn(f'href="#folder{suffix}"', installer)
                self.assertNotIn("v0.2.0.zip", installer)
                for python in ("python3", "py -3"):
                    self.assertIn(f"<code>{python} pipyard.py install</code>", block)
                link = f"https://github.com/PHY041/pipyard-agents/blob/main/{name}#{slug}"
                self.assertIn(f'href="{link}"', block)
                self.assertIn(f'href="#team{suffix}"', block.split(link)[1])
                target = next(a for a in Page("guide.html").anchors if a.get("href") == link)
                self.assertIn("noreferrer", target.get("rel", "").split())
                readme = (ROOT / name).read_text(encoding="utf-8")
                for client in ("claude", "codex"):
                    self.assertIn(f'/.{client}/skills/pipyard/pipyard.py" ask --practice', readme)

    def test_missing_reply_help_distinguishes_automatic_and_manual_codex_checks(self):
        guide = (DOCS / "guide.html").read_text(encoding="utf-8")
        article = Page("roll-call.html")
        recent, history = codex_inbound._RECENT_PAGES, codex_inbound._HISTORY_PAGES
        for suffix, automatic, manual, saved in (
            ("", f"Automatic checks read up to {recent} pages", f"up to {history} pages", "Check this reply"),
            ("-zh", f"自动查收最多查 {recent} 页", f"最多查 {history} 页", "单独查收"),
        ):
            with self.subTest(suffix=suffix):
                target = f"check-reply{suffix}"
                self.assertIn(f"./guide.html#{target}", article.links)
                section, _, help_list = guide.partition(f'id="first-help{suffix}"')
                self.assertIn(f'href="#{target}"', help_list.partition("</ul>")[0])
                advice = section.partition(f'id="{target}"')[2]
                self.assertIn(automatic, advice)
                self.assertIn(manual, advice)
                self.assertIn(saved, advice)

    def test_team_setup_offers_a_help_only_check_before_enabling_messages(self):
        guide = (DOCS / "guide.html").read_text(encoding="utf-8")
        for suffix in ("", "-zh"):
            with self.subTest(suffix=suffix):
                section = guide.split(f'id="team{suffix}"', 1)[1].split(f'id="enable{suffix}"', 1)[0]
                anchor = f"check-codex{suffix}"
                self.assertEqual(guide.count(f'id="{anchor}"'), 1)
                check = section.split(f'id="{anchor}"', 1)[1].split("</p>", 1)[0]
                self.assertIn(f'href="./roll-call.html#{anchor}"', check)
                for term in ("python3 pipyard.py doctor --codex-cli", "py -3", "queue", "app-server", "flags_listed"):
                    self.assertIn(term, check)
                self.assertNotIn("--send", check)
                self.assertNotIn("pipyard.py bind", check)

    def test_codex_help_check_comes_before_discovery_in_both_languages(self):
        article = (DOCS / "roll-call.html").read_text(encoding="utf-8")
        guide = Page("guide.html")
        for lang, suffix in (("en", ""), ("zh", "-zh")):
            with self.subTest(lang=lang):
                anchor = "check-codex" + suffix
                self.assertIn("./roll-call.html#" + anchor, guide.links)
                section = article.split(f'<section id="{lang}"', 1)[1].split("</section>", 1)[0]
                before = section.split("python3 pipyard.py discover", 1)[0]
                snippet = before.split(f'id="{anchor}"', 1)[1]
                commands = re.findall(r"<pre><code>(.*?)</code></pre>", snippet)
                self.assertEqual([re.sub(r"</?span>", "", c) for c in commands], ["python3 pipyard.py doctor --codex-cli"])
                for item in ("py -3", "flags_listed", "cli_missing", "check_help", "help_unavailable",
                             "codex queue --help", "--thread", "--message", "codex app-server --help", "--stdio"):
                    self.assertIn(f"<code>{item}</code>", snippet)

    def test_missing_thread_help_between_discovery_and_registration(self):
        article = (DOCS / "roll-call.html").read_text(encoding="utf-8")
        for lang, suffix in (("en", ""), ("zh", "-zh")):
            section = article.split(f'<section id="{lang}"', 1)[1].split("</section>", 1)[0]
            gap = section.split("python3 pipyard.py discover", 1)[1].split("python3 pipyard.py bind", 1)[0]
            with self.subTest(lang=lang):
                self.assertIn(f'id="find-codex{suffix}"', gap)
                self.assertIn(f'href="./guide.html#view-working{suffix}"', gap)
                self.assertIn("20", gap)
                self.assertIn("by default" if lang == "en" else "默认", gap)
                self.assertIn("python3 pipyard.py discover --limit 50", re.sub(r"<[^>]+>", "", gap))
                self.assertIn("<code>py -3</code>", gap)
                self.assertIn("1–100", gap)
                self.assertNotIn("--send", gap)

    def test_first_chat_help_links_to_a_public_form_without_sending_session_data(self):
        guide = Page("guide.html")
        for readme, suffix in (("README.md", ""), ("README.zh-CN.md", "-zh")):
            target = "first-help" + suffix
            self.assertIn(target, guide.ids)
            self.assertIn("#" + target, guide.links)
            self.assertIn(f"]({BASE}guide.html#{target})", (ROOT / readme).read_text(encoding="utf-8"))
        self.assertIn("./guide.html#first-help", Page(HANDOFF).links)

        # This guide is also served from a private loopback URL.
        issues = "https://github.com/PHY041/pipyard-agents/issues/new"
        links = [a for a in guide.anchors if a.get("href", "").startswith(issues)]
        self.assertEqual(len(links), 2)
        for link in links:
            self.assertEqual(link["href"], issues + "?template=first-run.yml")
            self.assertEqual(link["target"], "_blank")
            self.assertTrue({"noreferrer", "noopener"} <= set(link["rel"].split()))
        form = (ROOT / ".github/ISSUE_TEMPLATE/first-run.yml").read_text(encoding="utf-8")
        self.assertEqual(re.findall(r"^\s*- type: (\w+)", form, re.M), ["markdown", "dropdown", "dropdown"])

    def test_local_setup_checks_match_the_selected_platform_and_both_guides(self):
        index = (DOCS / "index.html").read_text(encoding="utf-8")
        guide = (DOCS / "guide.html").read_text(encoding="utf-8")
        for platform, check, version in (
            ("posix", "ls ./pipyard.py", "python3 --version"),
            ("windows", r"dir .\pipyard.py", "py -3 --version"),
        ):
            with self.subTest(platform=platform):
                panel = index.split(f'<div id="folder-{platform}"', 1)[1].split("</div>", 1)[0]
                self.assertEqual(re.findall(r"<code>(.*?)</code>", panel), [check, version])
                for section in guide.split('<h3 id="folder-zh">'):
                    self.assertIn(f"<code>{check}</code>", section)
                    self.assertIn(f"<code>{version}</code>", section)

        article = Page("roll-call.html")
        setup = Page("guide.html")
        for readme, suffix in (("README.md", ""), ("README.zh-CN.md", "-zh")):
            anchor = "folder" + suffix
            self.assertIn(anchor, setup.ids)
            self.assertIn("#" + anchor, setup.links)
            self.assertIn("#view" + suffix, setup.links)
            self.assertIn("./guide.html#" + anchor, article.links)
            self.assertIn(f"]({BASE}guide.html#{anchor})", (ROOT / readme).read_text(encoding="utf-8"))

    def test_share_previews_are_static_and_point_to_public_assets(self):
        # A preview crawler sees the same HTML for both languages and every fragment.
        titles = set()
        for name in PUBLIC_PAGES:
            with self.subTest(name=name):
                page = Page(name)
                meta = page.meta
                self.assertEqual(page.canonical, [BASE if name == "index.html" else BASE + name])
                self.assertEqual(meta["og:url"], page.canonical)
                image = "review.png" if name == HANDOFF else "village.png"
                self.assertEqual(meta["og:image"], [BASE + image])
                with (DOCS / image).open("rb") as png:
                    header = png.read(24)
                self.assertEqual(header[:8], b"\x89PNG\r\n\x1a\n")
                width, height = struct.unpack(">II", header[16:24])
                self.assertEqual(meta["og:image:width"], [str(width)])
                self.assertEqual(meta["og:image:height"], [str(height)])
                self.assertEqual(meta["twitter:card"], ["summary_large_image"])
                for key in ("og:title", "og:description", "og:image:alt", "description"):
                    self.assertEqual(len(meta[key]), 1)
                    self.assertTrue(meta[key][0].strip())
                title = meta["og:title"][0]
                self.assertIn("Claude Code", title)
                self.assertIn("Codex", title)
                self.assertNotIn(title, titles)
                titles.add(title)
                if name == HANDOFF:
                    self.assertNotIn(image, village.ASSETS)
                    for term in ("Claude Code", "Codex", "6"):
                        self.assertIn(term, meta["og:image:alt"][0])
                if name == "index.html":
                    self.assertIn("group discussion", title.lower())
                    self.assertIn("scripted", meta["og:description"][0].lower())

    def test_readme_and_guide_offer_separate_demo_and_read_only_paths(self):
        guide = (DOCS / "guide.html").read_text(encoding="utf-8")
        entries = re.findall(r'<div class="start-paths">(.*?)</div>', guide, re.S)
        self.assertEqual(len(entries), 2)
        for entry, name, lang, suffix in (
            (entries[0], "README.md", "en", ""),
            (entries[1], "README.zh-CN.md", "zh", "-zh"),
        ):
            with self.subTest(lang=lang):
                intro = (ROOT / name).read_text(encoding="utf-8").partition("![")[0]
                demo, view = f"#discuss/{lang}", "#view" + suffix
                self.assertEqual(
                    re.findall(r"\]\((https?://[^)]+)\)", intro)[:2],
                    [BASE + demo, BASE + "guide.html" + view],
                )
                self.assertEqual(re.findall(r'href="([^"]+)"', entry), ["./" + demo, view])

    def test_registered_only_search_links_to_read_only_lookup_before_retrying(self):
        guide = (DOCS / "guide.html").read_text(encoding="utf-8")
        for suffix, registered, retry in (
            ("", "Registered only", "Include all Codex for this search"),
            ("-zh", "仅已登记", "仅本次搜索全部 Codex"),
        ):
            with self.subTest(suffix=suffix):
                team = guide.split(f'id="team{suffix}"', 1)[1].split(f'id="enable{suffix}"', 1)[0]
                steps = team.split(retry, 1)
                self.assertEqual(len(steps), 2)
                self.assertIn(registered, steps[0])
                self.assertIn(f'href="#view-working{suffix}"', steps[0])
                self.assertNotIn("--send", team)

    def test_each_read_only_entry_has_both_launchers_and_local_next_steps(self):
        guide = (DOCS / "guide.html").read_text(encoding="utf-8")
        for suffix, readme in (("", "README.md"), ("-zh", "README.zh-CN.md")):
            with self.subTest(suffix=suffix):
                marker = f'<section id="view{suffix}"'
                self.assertEqual(guide.count(marker), 1)
                panel = guide.split(marker)[1].split("</section>")[0]
                self.assertIn(f'href="#folder{suffix}"', panel)
                self.assertIn(f'href="#team{suffix}"', panel)
                before_download = panel.split(f'href="#folder{suffix}"')[0]
                for term in ("Claude Code", "Codex", "原生 Windows" if suffix else "native Windows"):
                    self.assertIn(term, before_download)
                self.assertNotIn("--send", panel)
                self.assertEqual(panel.count("<pre>"), 6)
                source = (ROOT / readme).read_text(encoding="utf-8")
                for scope, anchor, flag in (
                    ("registered", "view-registered", ""),
                    ("working", "view-working", " --working-codex"),
                    ("recent", "view", " --active-codex"),
                ):
                    with self.subTest(scope=scope):
                        target = anchor + suffix
                        self.assertEqual(guide.count(f'id="{target}"'), 1)
                        self.assertIn(f'class="{scope}-link" href="#{target}"', panel)
                        self.assertIn(f"]({BASE}guide.html#{target})", source)
                        block = panel.partition(f'<div class="{scope}-commands">')[2].partition("</div>")[0]
                        commands = re.findall(r"<pre><code>(.*?)</code></pre>", block)
                        self.assertEqual(
                            [re.sub(r"</?span>", "", cmd) for cmd in commands],
                            [f"{launcher} pipyard.py serve --live{flag} --open" for launcher in ("python3", "py -3")],
                        )

    def test_busy_team_help_links_to_the_draft_path_in_both_languages(self):
        guide = (DOCS / "guide.html").read_text(encoding="utf-8")
        for suffix, draft, discuss, caution in (
            ("", "Pin and draft", "Pin and discuss", "Nothing is sent automatically"),
            ("-zh", "先建群写草稿", "建群并开始讨论", "不会自动发送"),
        ):
            with self.subTest(suffix=suffix):
                intro = guide.partition(f'id="team{suffix}"')[2].partition(f'id="check-codex{suffix}"')[0]
                self.assertIn(f'href="#busy-team{suffix}"', intro)
                anchor = f'id="busy-team{suffix}"'
                self.assertEqual(guide.count(anchor), 1)
                steps = guide.partition(anchor)[2].partition("</p>")[0]
                self.assertIn(f"<strong>{draft}</strong>", steps)
                self.assertIn(f"<strong>{discuss}</strong>", steps)
                self.assertIn(caution, steps)

    def test_add_reviewer_help_connects_pins_to_the_matching_live_setup(self):
        guide = (DOCS / "guide.html").read_text(encoding="utf-8")
        for suffix, file, add, branch in (
            ("", "README.md", "+ Add", "Start new team"),
            ("-zh", "README.zh-CN.md", "＋加人", "另开小队"),
        ):
            with self.subTest(suffix=suffix):
                anchor = f"add-reviewer{suffix}"
                readme = (ROOT / file).read_text(encoding="utf-8")
                self.assertIn(f"]({BASE}guide.html#{anchor})", readme)
                self.assertIn(f'href="#{anchor}"', guide)
                self.assertEqual(guide.count(f'id="{anchor}"'), 1)
                steps = guide.partition(f'id="{anchor}"')[2].partition("</section>")[0]
                for action in (add, branch):
                    self.assertIn(f"<strong>{action}</strong>", steps)
                for target in ("folder", "team"):
                    self.assertIn(f'href="#{target}{suffix}"', steps)

    def test_manual_pair_entry_starts_hidden_and_matches_both_setup_guides(self):
        button = Page("index.html").buttons["start-pair"]
        self.assertIn("hidden", button)
        self.assertEqual(button.get("type"), "button")
        self.assertEqual(button.get("aria-haspopup"), "dialog")
        guide = (DOCS / "guide.html").read_text(encoding="utf-8")
        for name, suffix, label in (
            ("README.md", "", "Try a team in two terminals"),
            ("README.zh-CN.md", "-zh", "用两个终端组队"),
        ):
            with self.subTest(name=name):
                setup = guide.partition(f'<h3 id="team{suffix}">')[2].partition(f'id="join{suffix}"')[0]
                self.assertIn(f"<strong>{label}</strong>", setup)
                self.assertIn(f'href="#join{suffix}"', setup)
                self.assertIn(f"**{label}**", (ROOT / name).read_text(encoding="utf-8"))

    def test_discussion_links_use_only_fixed_demo_locales(self):
        index = Page("index.html")
        guide = Page("guide.html")
        article = Page("roll-call.html")
        for name, lang in [("README.md", "en"), ("README.zh-CN.md", "zh")]:
            intro = (ROOT / name).read_text(encoding="utf-8").partition("![")[0]
            self.assertIn(f"]({BASE}#discuss/{lang})", intro)
            for path in ("guide.html", "roll-call.html"):
                self.assertIn("./" + path + ("#zh" if lang == "zh" else ""), index.links)
            suffix = "-zh" if lang == "zh" else ""
            self.assertIn(f"./guide.html#view{suffix}", article.links)
            self.assertIn(f"demo-{lang}", guide.ids)
            self.assertIn(f"./#discuss/{lang}", article.links)
            self.assertIn(f"./#discuss/{lang}", guide.links)
        self.assertIsNone(re.fullmatch(ROUTE, "discuss/zh/other"))

    def test_first_readme_animation_opens_the_same_localized_discussion_as_the_text(self):
        for name, lang in (("README.md", "en"), ("README.zh-CN.md", "zh")):
            with self.subTest(name=name):
                source = (ROOT / name).read_text(encoding="utf-8")
                image = re.search(r"\[!\[([^\]]+)\]\(([^)]+)\)\]\(([^)]+)\)", source)
                self.assertIsNotNone(image)
                self.assertEqual(image.start() + 1, source.index("!["))
                alt, path, target = image.groups()
                self.assertEqual(target, f"{BASE}#discuss/{lang}")
                self.assertIn(f"]({target})", source[:image.start()])
                for label in ("Claude Code", "Codex", "Nori", "Pico"):
                    self.assertIn(label, alt)
                self.assertEqual(path, f".github/media/discussion-{lang}.gif")
                data = (ROOT / path).read_bytes()
                self.assertEqual(data[:6], b"GIF89a")
                self.assertTrue(all(struct.unpack("<HH", data[6:10])))
                self.assertIn(b"NETSCAPE2.0", data)

    def test_receipt_examples_in_markdown_invoke_pipyard_on_both_platforms(self):
        # A bare "wait" is a shell job command in Bash and zsh.
        lookup = "wait FULL_UUID RECEIPT"
        for name, examples in [("README.md", 2), ("README.zh-CN.md", 2), ("docs/WORKERS.md", 1)]:
            with self.subTest(name=name):
                text = (ROOT / name).read_text(encoding="utf-8")
                self.assertNotRegex(text, r"(?m)(?:^|`)wait FULL_UUID RECEIPT")
                for launcher in ("python3", "py -3"):
                    self.assertGreaterEqual(text.count(f"{launcher} pipyard.py {lookup}"), examples)

    def test_readme_village_links_match_the_language_of_the_instructions(self):
        for name, lang, labels in [
            ("README.md", "en", ("Explore the village", "demo")),
            ("README.zh-CN.md", "zh", ("逛逛演示村庄", "演示村庄")),
        ]:
            source = (ROOT / name).read_text(encoding="utf-8")
            for label in labels:
                with self.subTest(name=name, label=label):
                    self.assertEqual(source.count(f"[{label}]({BASE}#village/{lang})"), 1)

    def test_guide_village_links_match_the_language_of_each_section(self):
        english, _, chinese = (DOCS / "guide.html").read_text(encoding="utf-8").partition('<h2 id="zh"')
        for section, lang, count in [(english, "en", 3), (chinese, "zh", 2)]:
            links = re.findall(r'href="\./#village/([^"]+)"', section)
            self.assertEqual(links, [lang] * count)
        # Only the home link should defer to saved language and theme preferences.
        self.assertEqual(english.count('href="./"'), 1)
        self.assertNotIn('href="./"', chinese)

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

    def test_custom_domain_advertises_the_public_sitemap(self):
        host = (DOCS / "CNAME").read_text(encoding="utf-8").strip()
        self.assertEqual(host, urlsplit(BASE).hostname)
        rules = RobotFileParser()
        rules.parse((DOCS / "robots.txt").read_text(encoding="utf-8").splitlines())
        self.assertEqual(rules.site_maps(), [BASE + "sitemap.xml"])
        sitemap = ET.parse(DOCS / "sitemap.xml")
        urls = [node.text for node in sitemap.findall(".//{*}loc")]
        self.assertCountEqual(
            urls,
            [BASE if name == "index.html" else BASE + name for name in PUBLIC_PAGES],
        )
        for url in urls:
            self.assertTrue(rules.can_fetch("*", url), url)
        self.assertNotIn("robots.txt", village.ASSETS)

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

    def test_review_walkthrough_is_discoverable_without_extending_the_local_server(self):
        url = BASE + HANDOFF
        locations = [node.text for node in ET.parse(DOCS / "sitemap.xml").findall(".//{*}loc")]
        self.assertEqual(locations.count(url), 1)
        # The article lives on Pages. Links from pages also served on loopback need the public URL.
        for name in PUBLIC_PAGES:
            if name != HANDOFF:
                self.assertIn(url, Page(name).links)
        for name in ("README.md", "README.zh-CN.md"):
            self.assertIn(f"]({url})", (ROOT / name).read_text(encoding="utf-8"))
        # With scripts on, the home page's noscript links are not available.
        app = (DOCS / "app.js").read_text(encoding="utf-8")
        demo_help = app.split('id="help-local"', 1)[1].split('$("#help-local")', 1)[0]
        self.assertIn(f'href="{url}"', demo_help)
        self.assertIn('hreflang="en" target="_blank" rel="noopener noreferrer"', demo_help)
        page = Page(HANDOFF)
        self.assertTrue({"./#discuss/en", "./guide.html#view", "./guide.html#team", "./roll-call.html"} <= page.links)

    def test_local_links_and_anchors(self):
        pages = {name: Page(name) for name in PUBLIC_PAGES}
        for name, page in pages.items():
            for link in page.links:
                if urlsplit(link).scheme or urlsplit(link).netloc:
                    continue
                with self.subTest(page=name, link=link):
                    target = urlsplit(urljoin(BASE + name, link))
                    path = target.path.removeprefix(urlsplit(BASE).path) or "index.html"
                    if name != HANDOFF or path != HANDOFF:
                        self.assertIn(path, village.ASSETS)
                    self.assertTrue((DOCS / path).is_file())
                    route = path == "index.html" and re.fullmatch(ROUTE, target.fragment)
                    if target.fragment and not route:
                        self.assertIn(target.fragment, pages[path].ids)
