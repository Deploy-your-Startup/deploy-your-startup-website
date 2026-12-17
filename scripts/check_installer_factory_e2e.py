"""Real macOS installer → published CLI → Factory → startup-plan cancellation.

Run with Python 3 on macOS with Git, mise and yq installed. Public
runtime/template downloads are real; only GitHub identity/auth is substituted.
No account, cloud resource or remote repository is created.
"""

import errno
import json
import os
import pty
import select
import shlex
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    if sys.platform != 'darwin':
        raise SystemExit('This E2E check requires macOS.')
    missing = [tool for tool in ('git', 'mise', 'yq', 'gh') if not shutil.which(tool)]
    if missing:
        raise SystemExit('Install E2E prerequisites: ' + ', '.join(missing))
    with tempfile.TemporaryDirectory(prefix='installer-factory-e2e-') as temporary:
        root = Path(temporary)
        home, binaries, factory = root / 'home', root / 'bin', root / 'my factory'
        (home / '.codex').mkdir(parents=True)
        binaries.mkdir()
        # Keep the launcher's uv PATH prefix in this boundary directory. A real
        # Homebrew uv otherwise prepends its directory and shadows the fake gh.
        real_uv = shutil.which('uv')
        if real_uv:
            uv = binaries / 'uv'
            uv.write_text('#!/bin/sh\nexec ' + shlex.quote(real_uv) + ' "$@"\n')
            uv.chmod(0o755)
        # Exercise the CLI-only fallback without attaching to an existing local Hub.
        docker = binaries / 'docker'
        docker.write_text('#!/bin/sh\nexit 1\n')
        docker.chmod(0o755)
        gh = binaries / 'gh'
        gh.write_text("""#!/bin/sh
case "$*" in
  *--version*) echo 'gh identity boundary' ;;
  'auth status'*) echo "- Token scopes: 'repo', 'workflow', 'read:packages', 'write:packages'" ;;
  'auth setup-git'*) exit 0 ;;
  'api repos/Deploy-your-Startup/startup-factory-hub --silent') echo 'HTTP 404' >&2; exit 1 ;;
  *api*user*@tsv*) printf '42\\texample-owner\\n' ;;
  *api*user*) echo example-owner ;;
  skill\\ install*|skills\\ install*) exec "$STARTUP_E2E_REAL_GH" "$@" ;;
  *) echo 'Unexpected GitHub mutation' >&2; exit 99 ;;
esac
""")
        gh.chmod(0o755)
        environment = {
            **os.environ, 'HOME': str(home), 'SHELL': '/bin/zsh',
            'PATH': str(binaries) + os.pathsep + os.environ['PATH'],
            'MISE_DATA_DIR': os.environ.get('MISE_DATA_DIR', str(Path.home() / '.local/share/mise')),
            'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_AUTHOR_NAME': 'Factory E2E',
            'GIT_AUTHOR_EMAIL': 'test@example.invalid', 'NO_COLOR': '1',
            'GH_TOKEN': '', 'GITHUB_TOKEN': '',
            'STARTUP_E2E_REAL_GH': shutil.which('gh') or '', 'npm_config_cache': str(root / 'npm-cache'),
        }
        for key in ('CI', 'npm_config_yes', 'NPM_CONFIG_YES'):
            environment.pop(key, None)
        # GIVEN an isolated home and the actual candidate installer.
        pid, terminal = pty.fork()
        if pid == 0:
            os.execve('/bin/bash', ['bash', str(ROOT / 'frontend/public/install.sh'), '--onboard'], environment)
        output = bytearray()
        steps = [
            (b'Factory folder', str(factory).encode() + b'\n'),
            (b'private GitHub repository example-owner/my-factory?', b'n\n'),
            (b'Project name (for example, my-startup)', b'example-app\n'),
            (b'Which stack would you like to start with?', b'3\n'),
            (b'Domain (for example, example.com)', b'app.example.com\n'),
            (b'Create the repository under example-owner/example-app?', b'y\n'),
            (b'Create this project and start setup?', b'n\n'),
        ]
        status = None
        try:
            deadline = time.monotonic() + 360
            # WHEN downloads/setup finish, answer each real terminal prompt and cancel launch.
            while time.monotonic() < deadline:
                if select.select([terminal], [], [], 0.2)[0]:
                    try:
                        chunk = os.read(terminal, 8192)
                    except OSError as exc:
                        if exc.errno == errno.EIO:
                            break
                        raise
                    if not chunk:
                        break
                    output.extend(chunk)
                    if steps and steps[0][0] in output:
                        _, answer = steps.pop(0)
                        os.write(terminal, answer)
            else:
                raise AssertionError('Installer onboarding timed out')
            _, status = os.waitpid(pid, 0)
        finally:
            if status is None:
                os.kill(pid, signal.SIGTERM)
                os.waitpid(pid, 0)
            os.close(terminal)
            print(output.decode())
        text = output.decode()
        # THEN the released CLI, neutral workspace, tooling and skills are present.
        assert os.waitstatus_to_exitcode(status) == 0 and not steps
        assert 'Cancelled. No resources were created.' in text
        assert 'Teach your coding agent' not in text
        launcher = home / '.local/bin/startup'
        result = subprocess.run([str(launcher), 'factory', '--help'], env=environment, text=True, capture_output=True, check=True)
        assert 'onboard' in result.stdout
        registry = json.loads(subprocess.check_output(['yq', '-o=json', '.', str(factory / 'projects.yaml')], text=True))
        assert registry['projects'] == []
        hub = next(entry for entry in registry['tooling'] if entry['name'] == 'startup-factory-hub')
        checkout = factory / 'projects/tooling' / hub['name']
        origin = subprocess.check_output(['git', '-C', str(checkout), 'remote', 'get-url', 'origin'], env=environment, text=True).strip()
        assert origin == hub['repo'] == 'https://github.com/Deploy-your-Startup/startup-factory-hub.git'
        for entry in registry['tooling']:
            assert (factory / 'projects/tooling' / entry['name'] / '.git').is_dir()
        answers = json.loads(subprocess.check_output(['yq', '-o=json', '.', str(factory / '.copier-answers.yml')], text=True))
        assert answers['_src_path'] == 'https://github.com/Deploy-your-Startup/startup-factory-template.git'
        # Read the plan the installed CLI actually used, rather than parsing help layout.
        saved = subprocess.run([str(launcher), 'factory', 'status'], env=environment, text=True, capture_output=True, check=True)
        progress = dict(line.split(': ', 1) for line in saved.stdout.splitlines() if ': ' in line)
        assert Path(progress['Folder']).resolve() == factory.resolve()
        # Copier records git-describe ancestry for commit pins. Resolve both
        # identities against the real public template instead of comparing labels.
        template = root / 'template-identity'
        subprocess.run(['git', 'clone', '--quiet', '--no-checkout', progress['Template'], str(template)], env=environment, check=True)
        selected = subprocess.check_output(['git', '-C', str(template), 'rev-parse', '--verify', progress['Version'] + '^{commit}'], env=environment, text=True).strip()
        recorded = subprocess.check_output(['git', '-C', str(template), 'rev-parse', '--verify', answers['_commit'] + '^{commit}'], env=environment, text=True).strip()
        assert selected == recorded
        assert progress['Template'] == answers['_src_path']
        assert progress['Current step'] == 'complete'
        assert progress['Last failure'] == 'None'
        assert progress['Files'] == 'Recorded files match.'
        # Resume in another process and prove owner files survive real repeated setup.
        notes = factory / 'owner-notes.md'
        notes.write_text('Preserve my Factory notes.\n')
        # Resume offers the optional backup again; decline it explicitly, as above.
        resumed = subprocess.run([str(launcher), 'factory', 'init', '--resume'], env=environment, input='n\n', text=True, capture_output=True, check=False, timeout=180)
        assert resumed.returncode == 0, resumed.stdout + resumed.stderr
        assert notes.read_text() == 'Preserve my Factory notes.\n'
        # GIVEN a fresh Factory, THEN the agent gets the workload rule and
        # workflows belong to individual startups, not the portfolio root.
        skill = home / '.agents/skills/deploy-your-startup/SKILL.md'
        assert 'Resource requests and limits' in skill.read_text()
        assert 'docs/testing-policy.md#coding-agent-behavior' in (factory / 'AGENTS.md').read_text()
        assert not (factory / 'factory.yaml').exists()

        # WHEN the owner declares a test command, THEN the generated project
        # interface must retain its argument list without executing it.
        sample = factory / 'projects/startups/contract-check'
        subprocess.run(['git', 'init', '--quiet', str(sample)], env=environment, check=True)
        helper = factory / 'scripts/factory-interface.py'
        command = ['mise', 'run', 'test']
        subprocess.run([sys.executable, str(helper), sample.name, *command], env=environment, check=True)
        interfaces = [sample / name for name in ('startup-interface.yaml', 'factory-interface.yaml')]
        (interface,) = [item for item in interfaces if item.is_file()]
        contract = json.loads(subprocess.check_output(['yq', '-o=json', '.', str(interface)], text=True))
        assert contract['version'] == 1
        assert contract['actions']['checks.test']['argv'] == command
        if (factory / 'skills/idea-personas/SKILL.md').is_file():
            assert (factory / '.agents/skills/idea-personas/SKILL.md').is_file()
        assert 'failed' not in text.lower()
        assert not (factory / 'projects/startups/example-app').exists()
        print('Real installer-to-Factory E2E passed; no cloud resources were created.')


if __name__ == '__main__':
    main()
