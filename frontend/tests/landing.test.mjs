import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { globSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

test("GIVEN the production build WHEN opening any page THEN its tab identifies the page without a long dash", () => {
  execFileSync("npm", ["run", "build"], { cwd: new URL("../", import.meta.url), stdio: "pipe" });
  const dist = new URL("../dist/", import.meta.url);
  const pages = globSync("**/*.html", { cwd: dist });
  assert.ok(pages.includes("index.html"));

  for (const path of pages) {
    const html = readFileSync(new URL(path, dist), "utf8");
    const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
    const title = head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1].trim();
    assert.ok(title, `Missing page title in ${path}`);
    assert.doesNotMatch(title, /[–—]|&(?:[mn]dash;|#0*821[12](?!\d)|#x0*201[34](?![a-f\d]))/i, path);
    if (path !== "index.html") {
      assert.doesNotMatch(title, /^Deploy Your Startup\s*(?:$|[|:·-])/i, `Lead with the page name in ${path}`);
    }
  }
});

test("GIVEN the built installer WHEN the Mac check fails THEN the terminal offers a retry", () => {
  execFileSync("npm", ["run", "build"], { cwd: new URL("../", import.meta.url), stdio: "pipe" });
  execFileSync("python3", [
    "-m", "unittest",
    "test_installer_agent_skill.InstallerAgentSkillTests.test_onboarding_retries_a_failed_check_by_default",
    "test_installer_agent_skill.InstallerAgentSkillTests.test_onboarding_stops_when_a_retry_is_declined",
  ], {
    cwd: new URL("../../tests/", import.meta.url),
    env: {
      ...process.env,
      PYTHONDONTWRITEBYTECODE: "1",
      STARTUP_INSTALLER: fileURLToPath(new URL("../dist/install.sh", import.meta.url)),
    },
    stdio: "pipe",
  });
});

test("GIVEN someone exploring the Factory WHEN the site builds THEN its overview distinguishes owner repos from shared foundations", () => {
  execFileSync("npm", ["run", "build"], { cwd: new URL("../", import.meta.url), stdio: "pipe" });
  const home = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
  assert.match(home, /href="\/factory"/);
  const overview = readFileSync(new URL("../dist/factory/index.html", import.meta.url), "utf8");
  for (const text of ["Your Factory", "Your startups", "Shared tooling", "Agent skills", "Project templates", "Sprowi", "own Git repository", "private GitHub backup"]) {
    assert.ok(overview.includes(text), `Missing Factory concept: ${text}`);
  }
  assert.match(overview, /href="\/faq"/);
  assert.match(overview, /href="\/get-started"/);
});

test("GIVEN the landing page WHEN Astro builds THEN visitors see the harness and five startups on a shared harness", () => {
  // GIVEN the real site, WHEN its production build renders the pages.
  execFileSync("npm", ["run", "build"], { cwd: new URL("../", import.meta.url), stdio: "pipe" });
  const html = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
  const section = html.match(/<section class="how-it-works"[\s\S]*?<\/section>/)?.[0];

  // THEN the rendered section shows every app on the shared foundation with working destinations.
  assert.ok(section);
  for (const text of ["One foundation for every startup.", "features, real users and feedback", "About Phil", "Gaming Buch Club", "Kartenalbum", "Panda &amp; Puff", "Weekweaver", "Scheduling app", "Built and maintained by us", "We take care of the harness.", "Agent-ready projects", "Automated checks", "Deployment & operations", "community contribution", "Ballern", "Go all in. Build. Ship. Validate."]) {
    assert.ok(section.includes(text), `Missing visible content: ${text}`);
  }
  assert.match(section, /href="https:\/\/aboutphil\.de"/);
  assert.match(section, /href="https:\/\/gamingbuchclub\.de"/);
  assert.match(section, /href="https:\/\/kartenalbum\.de"/);
  assert.match(section, /href="https:\/\/shisha\.justin-salzburg\.de"/);
  assert.match(section, /href="https:\/\/weekweaver\.app" target="_blank" rel="noopener"/);
  assert.doesNotMatch(section, /MalleableMail|malleablemail\.iljabauer\.email|Email app/);
  assert.match(section, /class="harness-rocket"/);
  assert.equal(section.match(/class="deploy-status"/g)?.length, 5);
  assert.doesNotMatch(section, /runtime-flow|HTTPS|<script|Einfach ballern|Dann validieren/);
  assert.match(html, /class="factory"/);
  assert.match(html, /title="k3s - lightweight Kubernetes"/);
  assert.match(html, /<span class="step"[^>]*>k3s<\/span>/);
  assert.doesNotMatch(html, /cloud os|the operating system of your cloud/);
  assert.match(html, /id="onboarding-code"/);
  assert.ok(readFileSync(new URL("../dist/get-started/index.html", import.meta.url), "utf8").includes("--onboard"));
});

test("GIVEN the get-started page WHEN Astro builds THEN visitors find the landing-page path next to onboarding", () => {
  // GIVEN the real site, WHEN its production build renders the pages.
  execFileSync("npm", ["run", "build"], { cwd: new URL("../", import.meta.url), stdio: "pipe" });
  const html = readFileSync(new URL("../dist/get-started/index.html", import.meta.url), "utf8");
  const option = html.match(/<details class="pitch-option[\s\S]*?<\/details>/)?.[0];

  // THEN the full application stays the default and the landing page is an explicit, copyable option.
  assert.ok(html.indexOf('id="onboarding-code"') < html.indexOf('id="pitch-code"'));
  assert.ok(option);
  assert.ok(html.includes("your own Factory workspace and your first project"));
  for (const text of ["Only need a landing page first?", "Cloudflare Pages", "install.sh | bash", "gh auth setup-git", "startup bootstrap --kind pitch"]) {
    assert.ok(option.includes(text), `Missing visible content: ${text}`);
  }
  assert.doesNotMatch(option, /--onboard|--template-version|startup doctor|Hetzner Cloud/);
});

test("GIVEN the landing page WHEN Astro builds THEN the teaser stays a quiet link that loads its video on demand", () => {
  // GIVEN the real site, WHEN its production build renders the homepage.
  execFileSync("npm", ["run", "build"], { cwd: new URL("../", import.meta.url), stdio: "pipe" });
  const html = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
  const note = html.match(/<p class="onboarding-note[\s\S]*?<\/p>/)?.[0];
  const dialog = html.match(/<dialog class="teaser-dialog[\s\S]*?<\/dialog>/)?.[0];

  // THEN the link sits next to onboarding help, falls back to the file and the self-hosted video loads only on play.
  assert.ok(note?.includes("Watch the 30-second teaser"));
  assert.match(note, /href="\/videos\/startup-factory-teaser\.mp4"/);
  assert.ok(dialog);
  assert.match(dialog, /preload="none"/);
  assert.match(dialog, /poster="\/videos\/startup-factory-teaser-poster\.jpg"/);
  assert.doesNotMatch(dialog, /youtube|vimeo|autoplay/i);
  for (const file of ["startup-factory-teaser.mp4", "startup-factory-teaser-poster.jpg"]) {
    assert.ok(statSync(new URL(`../dist/videos/${file}`, import.meta.url)).size > 10_000, `Missing ${file}`);
  }
});

test("GIVEN a new visitor WHEN the site builds THEN ownership and deployment answers are reachable without JavaScript", () => {
  execFileSync("npm", ["run", "build"], { cwd: new URL("../", import.meta.url), stdio: "pipe" });
  const home = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
  assert.match(home, /href="\/faq"/);
  const faq = readFileSync(new URL("../dist/faq/index.html", import.meta.url), "utf8");
  for (const text of ["Where do my code and data live?", "Can Deploy Your Startup access my accounts?", "Where are passwords and API keys stored?", "What can my coding agent access?", "How does a deployment work?", "How do template updates reach my project?"]) {
    assert.ok(faq.includes(text), `Missing answer: ${text}`);
  }
  assert.match(faq, /<details/);
  assert.match(faq, /GitHub Actions/);
  assert.match(faq, /administrative/);
  assert.match(faq, /Cloudflare Pages/);
  assert.match(faq, /href="\/get-started"/);
});

test("GIVEN the production site WHEN Astro builds THEN Pages receives its HTTPS and framing headers", () => {
  execFileSync("npm", ["run", "build"], { cwd: new URL("../", import.meta.url), stdio: "pipe" });
  const headers = readFileSync(new URL("../dist/_headers", import.meta.url), "utf8");
  assert.match(headers, /^\/\*\n\s+Strict-Transport-Security: max-age=86400$/m);
  assert.match(headers, /Content-Security-Policy: .*frame-ancestors 'none'/);
});

test("GIVEN a sample Factory line WHEN the site builds THEN its interactive preview draws the file it shows", () => {
  // GIVEN the real site, WHEN its production build renders the pages.
  execFileSync("npm", ["run", "build"], { cwd: new URL("../", import.meta.url), stdio: "pipe" });
  const page = readFileSync(new URL("../dist/ai-factory/index.html", import.meta.url), "utf8");
  const visible = page.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, "");

  // THEN nobody takes it for a released feature or the example for measurements.
  assert.match(visible, /Interactive preview/);
  assert.match(visible, /Our vision is for the Factory to collect/);
  assert.match(visible, /Example with invented numbers/);
  assert.match(visible, /Example run, invented/);
  assert.doesNotMatch(visible, /planned next/);
  assert.doesNotMatch(page, /<input[^>]+type="email"/);
  // THEN every station of the file stands in the hall.
  const file = page.match(/<pre id="hero-yaml"[\s\S]*?<\/pre>/)?.[0] ?? "";
  const yaml = file.replace(/<[^>]+>/g, "");
  assert.match(yaml, /model: claude-sonnet-5-5/);
  assert.doesNotMatch(yaml, /engine:|provider_id:/);
  assert.match(visible, /uses your default provider/);
  const hall = page.match(/id="hero-hall"[\s\S]*?data-pallet/)?.[0] ?? "";
  const stations = new Set([...file.matchAll(/data-yaml="([a-z-]+)"/g)].map(([, id]) => id));
  assert.equal(stations.size, 8);
  assert.ok(!stations.has("stop"));
  assert.equal(hall.match(/data-site="/g)?.length, stations.size);
  // THEN every startup answers the line in its own file, except the one without tests.
  const answers = page.match(/aria-label="The startup’s factory-interface.yaml"[\s\S]*?<\/pre>/)?.[0].replace(/<[^>]+>/g, "") ?? "";
  assert.equal(answers.match(/checks\.lint:/g)?.length, 4);
  assert.equal(answers.match(/checks\.test:/g)?.length, 3);
  // THEN the three parts lead to their sections.
  const parts = page.match(/<section class="core-parts"[\s\S]*?<\/section>/)?.[0] ?? "";
  const targets = [...parts.matchAll(/href="#([a-z]+)"/g)].map(([, id]) => id);
  assert.deepEqual(targets, ["write", "interface", "inside"]);
  for (const id of targets) assert.match(page, new RegExp(`<section[^>]+id="${id}"`));
  // THEN an artifact keeps its digest on the way from one visit to the next.
  const digests = [...page.matchAll(/<b>Candidate patch<\/b>[\s\S]*?<code>([0-9a-f]{12})<\/code>/g)].map(([, digest]) => digest);
  assert.equal(digests.length, 6);
  assert.equal(new Set(digests).size, 2);
  for (const path of ["index.html", "factory/index.html"]) {
    assert.match(readFileSync(new URL(`../dist/${path}`, import.meta.url), "utf8"), /href="\/ai-factory"/);
  }
});

test("GIVEN a shared homepage or AI factory link WHEN a crawler reads the built page THEN it finds a published preview image", () => {
  execFileSync("npm", ["run", "build"], { cwd: new URL("../", import.meta.url), stdio: "pipe" });
  const dist = new URL("../dist/", import.meta.url);
  for (const path of ["index.html", "ai-factory/index.html"]) {
    const head = readFileSync(new URL(path, dist), "utf8").split("</head>")[0];
    const image = head.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    assert.ok(image, `Missing og:image in ${path}`);
    const url = new URL(image);
    assert.equal(url.origin, "https://deploy-your-startup.com");
    assert.ok(statSync(new URL(url.pathname.slice(1), dist)).size > 0);
    assert.match(head, /<meta property="og:image:alt" content="[^"]+"/);
  }
});

test("GIVEN a visitor WHEN the site builds THEN real products and sample observations are distinguished", () => {
  // GIVEN the real site, WHEN Astro renders it.
  execFileSync("npm", ["run", "build"], { cwd: new URL("../", import.meta.url), stdio: "pipe" });
  const page = path => readFileSync(new URL(`../dist/${path}index.html`, import.meta.url), "utf8");
  // THEN visitors can find the story, demo and Hub setup.
  assert.match(page(""), /Find out what works/);
  assert.match(page(""), /href="\/showcase"/);
  assert.match(page("showcase/"), /href="\/showcase\/kartenalbum"/);
  assert.match(page("showcase/kartenalbum/"), /wishlist.webp/);
  assert.match(page("showcase/search/"), /invented observations/);
  assert.match(page("ai-factory/"), /sample orders/);
  // THEN the sample leads to a Factory of their own instead of a demo folder.
  assert.match(page("showcase/search/"), /install\.sh \| bash -s -- --onboard/);
  for (const path of ["showcase/search/", "ai-factory/", "get-started/"]) assert.doesNotMatch(page(path), /demos\/engine-search/);
  assert.match(page("faq/"), /You collect the observations/);
});
