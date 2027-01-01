# User-flow coverage inventory

## Observed baseline

This baseline describes the suites checked during the pipeline rollout on
2026-10-13. Update it as scenarios are added, changed or enabled.

The two browser checks verify homepage content and mobile layout against the real Astro production build. Existing integration checks cover installer and rendered-page contracts.

The scenario definitions live in [browser tests](../e2e_tests/tests/).
A successful run establishes only the scenarios that actually executed.

The rendered-page suite checks every built HTML title for a nonempty label,
flags en and em dashes, and catches brand-first labels on subpages. Browser
scenarios verify the displayed titles on the homepage, Get started, Factory,
AI factory and FAQ.

## Coverage to maintain

Add named browser scenarios for changed onboarding/navigation interactions. Build/installer assertions and homepage smoke checks do not establish that every visitor flow works.

For each changed critical flow record the integration case, browser case and
status (covered, partial or unverified). Cover success, validation and denied
access where applicable. Report skips and missing prerequisites explicitly.
Follow the [testing policy](testing-policy.md) when reporting completion.


## Factory onboarding

The installer process tests exercise the real shell installer in a pseudo-terminal
and verify delegation to `startup factory onboard` after GitHub, doctor and the
optional agent skill. The installed CLI/downloads remain boundary stand-ins in
that suite. `test_onboarding_retries_a_failed_check_by_default` and
`test_onboarding_stops_when_a_retry_is_declined` exercise both retry outcomes
in a pseudo-terminal, including against the built installer in `landing.test.mjs`.
The CLI Factory integration tests separately exercise real Copier,
Git, bootstrap, registry persistence, failure/resume and owner preservation.
Browser checks verify the built get-started page and copyable command. These
checks do not establish one continuous fresh-Mac-to-live-cloud deployment.


`python3 scripts/check_installer_factory_e2e.py` runs the real shell installer in
a macOS pseudo-terminal, downloads the published CLI and runtimes, checks doctor,
creates the public Factory, installs its skills and tooling, reviews the first
startup plan and cancels. Only GitHub authentication/identity is substituted;
there are no cloud or repository mutations. The `installer-factory` macOS CI job
runs this scenario for PRs and production deployments and gates deployment.
Actual GitHub OAuth, Keychain interaction, provider setup and a live application
remain unverified by this cancellation scenario.

## Ownership diagram and FAQ

- Rendered-page integration: the homepage links to the generated FAQ, core
  ownership/access questions render as native disclosures, and the page explains
  administrative deployment access and the separate Cloudflare Pages path.
- Browser E2E: desktop (1440px) and mobile (390px) navigation from the diagram
  to the FAQ, keyboard opening/closing of the secrets answer, no horizontal
  overflow, and onward navigation to onboarding.
- Browser E2E: reduced-motion mode leaves the deployment explanation visible
  without running animations; FAQ disclosures and home navigation work with
  JavaScript disabled.
- Status: covered by `frontend/tests/landing.test.mjs` and
  `e2e_tests/tests/faq.spec.ts`. Invalid input and denied access do not apply to
  these public, read-only pages. External provider access and actual production
  security are not established by these tests. CI currently sets
  `run_e2e: false`; run the browser suite locally.

## Factory overview

- Rendered-page integration checks the homepage link and the overview's core
  concepts: the owner's Factory repository, independent startups, shared
  tooling, skills, templates and optional Sprowi.
- Desktop and mobile browser scenarios follow the homepage tour link, use the
  workspace diagram to reach skills, check that the four components are visible
  without horizontal overflow and navigate onward to the access FAQ.
- Covered in `frontend/tests/landing.test.mjs` and
  `e2e_tests/tests/factory.spec.ts`. This is public static content; input validation
  and denied access do not apply. Real setup/provider operations remain outside
  these page checks.

## Teaser video

The integration case checks that the built homepage links the self-hosted
teaser next to onboarding help, loads it only on play (`preload="none"`, no
third-party player) and ships the MP4 and poster. The browser case opens the
dialog from the link, checks that the MP4 is delivered and that closing pauses
and hides it. Playwright's Chromium cannot decode H.264, so actual playback is
verified manually in a full browser, not in CI. Status: covered, playback partial.

## Installer runtime reuse

- `test_release_gate_integration.py` and `test_release_update.py` exercise
  release selection, separation of test and publish permissions, and
  reproduction of the tested installer. A changed base, tag commit or
  digest blocks publication. These tests substitute GitHub API calls
  locally and perform no pushes or workflow dispatches.

- `test_installer_agent_skill.py`: compatible external uv, incompatible uv with
  private fallback, rejection of a modified download before execution,
  reuse of an existing private uv, concise progress and
  preserved failure diagnostics. Successful fallback installs suppress uv download
  chatter, package lists and the internal tool-directory PATH warning; existing pseudo-terminal onboarding scenarios
  remain enabled. Download/account boundaries use local stand-ins.
- `scripts/check_installer_e2e.py`: real uv and real CLI installation from a local
  Git revision, unchanged executable after a repeat install, runnable CLI help,
  nonduplicated shell setup, empty stderr on success and uninstall preserving shared uv/Python. Run on
  macOS with a CLI checkout; this explicit local check is not a Linux CI gate.
- Remaining gaps: real first-time uv download on a clean Mac, migration of an
  actual older private Python installation, live GitHub login and cloud bootstrap
  are not established by these scenarios. No browser interaction changed.

## Startup examples

The rendered-page integration case checks all five examples, including
Weekweaver and its configured HTTPS destination, with MalleableMail removed. Browser cases verify its
visible link, separate-tab attributes and lack of horizontal overflow at
1440px and 390px. External startup availability is checked separately; browser
tests do not navigate to live third-party applications. Status: covered.


## Factory progress across installer runs

The real installer-to-Factory E2E reads `startup factory status` from the installed
CLI and compares its folder, template and version with the actual generated
workspace and Copier answers. It verifies completed setup, no recorded failure,
matching generated files and owner-note preservation after `factory init --resume`
in a separate process. This checks the executed plan without depending on help
text formatting. The existing public-template downloads and cancellation checks
remain enabled.

## AI factory preview

`/ai-factory` presents the unreleased `factory.yaml` line as coming soon.

- Rendered-page integration: the coming-soon and example labels, no sign-up form,
  one hall station per station in the file, the answers of each example startup, the
  links from the three core parts to their sections, the digest an artifact keeps
  between visits and the links from the homepage and the Factory overview.
- Browser E2E: the hero builds the rocket up close, counts down and launches in view
  at 1300x900 and 1440x760 without a click;
  the scroll story at 1440px and 390px without horizontal overflow;
  changing stations, models and rounds updates file and hall; model choices use the default provider without writing an engine or provider ID; removing the
  approval or every review is refused; one round ends in a stop; a split build sends
  one rocket through both build stations to lift-off; the three core parts open their
  sections by keyboard; reduced motion; readable content without JavaScript.
- Browser E2E, factory interface: plugging in another startup changes its file and
  commands but not `factory.yaml`, at 1440px and 375px; a connection selected by
  keyboard lights up in both files; two reviews with their own task and verdict; the
  eight things a startup can offer by pointer and keyboard at 1440px and 375px; a
  startup without tests is refused; switching works without JavaScript.
- Browser E2E, opened station: following an artifact from visit to visit at 1440px and
  375px without overflow; check output also when it passed; an observation selected
  by keyboard lights up its place and leads to its knob; switching with reduced motion
  and without JavaScript. The run is invented, its words are those of the run report.
- Browser E2E, trial series: the worse trial and the knob put back after it, by
  pointer and keyboard at 1440px and 375px; playing, pausing and dragging; selecting
  a trial without JavaScript. The runs are invented, the page computes the figures
  from them.
- Status: covered by `frontend/tests/landing.test.mjs` and
  `e2e_tests/tests/ai-factory.spec.ts`. The page does not run the Factory. Its
  files and refusal messages were compared once with the Factory's validator for
  every combination of stations, the changes shown next to the opened stations with
  the same validator, and the example startups once with its interface reader. Repeat that when the format of `factory.yaml` or `factory-interface.yaml`
  or `frontend/src/factory/hall.mjs` changes.

AI Factory · The desktop and mobile walkthroughs show shared brief refinement before approval (ai-factory.spec.ts).

## Link previews

The shared-link integration test checks the homepage and AI factory build for
an absolute Open Graph image URL, a nonempty image file and alternative text.
LinkedIn caching and rendering remain unverified until publication.

The AI Factory walkthrough checks all four crew symbols on desktop and mobile. The one-round workbench scenario ends at Checks with a failed lamp and no launch.

The site browser suite checks the gold and blue wordmark on all five pages.

## Product discovery

The rendered landing suite checks links, the feature story, sample disclosures and the way to an own Factory.
The site browser suite follows the showcase through a decision and reset, compares sample orders
with their stations in the hall at desktop and mobile widths, and opens both alternative setup paths.
It checks the rocket in the headline, the running hall on the homepage, one product run from
blueprint to live, the finished showcase with reduced motion, and the search demo from the blank
result to the shipped hint. The search demo filters invented recipes in the browser; nothing is sent.
The looping floor of the community section has no scenario.
These local examples have no authenticated actions. They do not execute a
Hub job or establish real product outcomes. External product destinations require separate checks.
