"""Drive the updater against real installer files and synthetic release metadata."""

import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COMMIT = "4" * 40


def github_boundary(root):
    # Only the public GitHub API is substituted. Reject requests outside the CLI repository.
    gh = root / "gh"
    gh.write_text("""#!/bin/sh
case "$*" in
  "api repos/Deploy-your-Startup/cli/releases/latest") cat "$RELEASE" ;;
  "api repos/Deploy-your-Startup/cli/commits/refs%2Ftags%2F$TAG --jq .sha") echo "$COMMIT" ;;
  *) exit 99 ;;
esac
""")
    gh.chmod(0o755)
    return {**os.environ, "PATH": f"{root}:{os.environ['PATH']}", "COMMIT": COMMIT}


def replace_pin(original, version):
    updated = original.replace('startup_cli_version="v0.1.1"', f'startup_cli_version="{version}"')
    return re.sub(r'startup_cli_commit="[a-f0-9]{40}"', f'startup_cli_commit="{COMMIT}"', updated)


class ReleaseUpdateTests(unittest.TestCase):
    def update(self, tag, **metadata):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            installer = root / 'install.sh'
            original = (ROOT / 'frontend/public/install.sh').read_text()
            # GIVEN a published installer with an older fixed CLI pin.
            original = re.sub(r'startup_cli_version="v[\d.]+"', 'startup_cli_version="v0.1.1"', original)
            installer.write_text(original)
            release = root / 'release.json'
            release.write_text(json.dumps({'tag_name': tag, 'draft': False, 'prerelease': False, **metadata}))
            # WHEN the real updater consumes public release metadata.
            result = subprocess.run([sys.executable, str(ROOT / 'scripts/update_cli_release.py'), '--release', str(release), '--installer', str(installer)], capture_output=True, text=True, check=False, env={**github_boundary(root), "TAG": tag})
            self.assertEqual(result.returncode, 0, result.stderr)
            return result.stdout, installer.read_text(), original

    def test_new_stable_release_changes_only_the_cli_pin(self):
        output, updated, original = self.update('v0.1.3')
        self.assertIn('changed=true', output)
        self.assertEqual(updated, replace_pin(original, 'v0.1.3'))

    def test_publisher_recreates_only_the_tested_installer_on_the_same_base(self):
        # GIVEN the candidate returned by the real updater and an independent checkout.
        output, candidate, original = self.update("v0.1.3")
        digest = hashlib.sha256(candidate.encode()).hexdigest()
        self.assertIn(f"sha256={digest}", output)
        workflow = (ROOT / ".github/workflows/deploy.yml").read_text()
        step = workflow.split("      - name: Verify tested installer", 1)[1].split("\n      - ", 1)[0]
        script = "\n".join(line[10:] for line in step.split("        run: |\n", 1)[1].splitlines())
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            installer = root / "frontend/public/install.sh"
            installer.parent.mkdir(parents=True)
            updater = root / "scripts/update_cli_release.py"
            updater.parent.mkdir()
            updater.write_bytes((ROOT / "scripts/update_cli_release.py").read_bytes())
            release = root / "latest.json"
            release.write_text(json.dumps({"tag_name": "v0.1.3", "prerelease": False, "draft": False}))
            env = dict(github_boundary(root), RUNNER_TEMP=directory, RELEASE=str(release),
                       TAG="v0.1.3", TESTED_DIGEST=digest,
                       GIT_DIR=subprocess.check_output(["git", "rev-parse", "--absolute-git-dir"], cwd=ROOT, text=True).strip(),
                       TESTED_BASE=subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip())

            # WHEN the writer independently resolves a moved tag, base or digest,
            # THEN it refuses publication. Only the exact tested bytes pass.
            for changes in ({"COMMIT": "7" * 40}, {"COMMIT": "invalid"}, {"TESTED_BASE": "5" * 40},
                            {"TESTED_DIGEST": ""}, {}):
                with self.subTest(changes=changes):
                    installer.write_text(original)
                    result = subprocess.run(["bash", "-c", script], cwd=root, env={**env, **changes},
                                            text=True, capture_output=True)
                    self.assertEqual(result.returncode == 0, not changes, result.stderr)
                    self.assertEqual(installer.read_text(), original if changes else candidate)

    def test_prerelease_draft_and_invalid_tags_are_skipped(self):
        for tag, metadata in [('v0.1.2', {'prerelease': True}), ('v0.1.3', {'draft': True}), ('v0.1.3-rc1', {}), ('main', {})]:
            with self.subTest(tag=tag, metadata=metadata):
                output, updated, original = self.update(tag, **metadata)
                self.assertIn('changed=false', output)
                self.assertEqual(updated, original)

    def test_same_or_older_release_never_downgrades_the_installer(self):
        for tag in ['v0.1.1', 'v0.1.0']:
            output, updated, original = self.update(tag)
            self.assertIn('changed=false', output)
            self.assertEqual(updated, original)

    def test_the_whole_installer_follows_the_single_cli_pin(self):
        # GIVEN a new release, WHEN the updater runs,
        # THEN only the pin changes and no other line names a CLI version.
        _, updated, _ = self.update('v0.1.3')
        self.assertEqual(len(re.findall(r'v\d+\.\d+\.\d+', updated)), 1)
        self.assertIn('cli@$startup_cli_commit', updated)
        self.assertIn('Startup CLI ${startup_cli_version}', updated)

    def test_versions_are_compared_numerically(self):
        output, updated, original = self.update('v0.1.10')
        self.assertIn('changed=true', output)
        self.assertEqual(updated, replace_pin(original, 'v0.1.10'))
