"""Advance only the installer's CLI pin to a newer stable GitHub release."""

import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--release", required=True, type=Path)
    parser.add_argument("--installer", type=Path, default=Path("frontend/public/install.sh"))
    parser.add_argument("--expected-sha256", help="Require the exact candidate from the read-only test job")
    args = parser.parse_args()
    release = json.loads(args.release.read_text())
    tag = release.get("tag_name", "")
    version = re.fullmatch(r"v([0-9]+)\.([0-9]+)\.([0-9]+)", tag)
    content = args.installer.read_text()
    pattern = r'^startup_cli_version="v(\d+)\.(\d+)\.(\d+)"$'
    pins = list(re.finditer(pattern, content, re.MULTILINE))
    if len(pins) != 1:
        raise SystemExit("Expected exactly one stable CLI installer pin.")
    current = tuple(map(int, pins[0].groups()))
    if (release.get("draft") is not False or release.get("prerelease") is not False
            or not version or tuple(map(int, version.groups())) <= current):
        if args.expected_sha256 is not None:
            raise SystemExit("The tested release is no longer available for publication.")
        print("changed=false")
        return
    # Resolve the full tag ref so a branch of the same name cannot change the pin.
    commit = subprocess.check_output(
        ["gh", "api", f"repos/Deploy-your-Startup/cli/commits/refs%2Ftags%2F{tag}", "--jq", ".sha"],
        text=True,
    ).strip()
    if not re.fullmatch(r"[a-f0-9]{40}", commit):
        raise SystemExit("Expected a CLI commit SHA.")
    updated = content[:pins[0].start()] + f'startup_cli_version="{tag}"' + content[pins[0].end():]
    updated, count = re.subn(r'^startup_cli_commit="[a-f0-9]{40}"$', f'startup_cli_commit="{commit}"',
                            updated, flags=re.MULTILINE)
    if count != 1:
        raise SystemExit("Expected exactly one CLI commit pin.")
    candidate = updated.encode()
    digest = hashlib.sha256(candidate).hexdigest()
    if args.expected_sha256 is not None and digest != args.expected_sha256:
        raise SystemExit("Installer differs from the tested candidate.")
    args.installer.write_bytes(candidate)
    print(f"sha256={digest}")
    print("changed=true")
    print(f"tag={tag}")


if __name__ == "__main__":
    main()
