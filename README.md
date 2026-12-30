# DevCmd

DevCmd is an interactive development CLI for scaffolding projects, detecting existing projects, running common lifecycle tasks, and managing Android emulators and iOS simulators.

[![npm](https://img.shields.io/npm/v/@bachbntdev/devcmd)](https://www.npmjs.com/package/@bachbntdev/devcmd)
[![CI](https://github.com/bachbnt/dev-cmd/actions/workflows/ci.yml/badge.svg)](https://github.com/bachbnt/dev-cmd/actions/workflows/ci.yml)

[Install from npm](https://www.npmjs.com/package/@bachbntdev/devcmd) | [Download the latest DevCmd release](https://github.com/bachbnt/dev-cmd/releases/latest) | [View all releases](https://github.com/bachbnt/dev-cmd/releases)

## Features

- Scaffold JavaScript, mobile, Python web, Go, and Rust projects.
- Pass project or device targets directly, or use interactive prompts.
- Preview commands with `--dry-run`.
- Select TypeScript/JavaScript, package manager, Git, and ESLint where supported.
- Inspect device runtime and boot status.
- Cold boot Android emulators and shut down all iOS simulators.
- View command history, repeat any recent command, and filter by project.
- Detect Node.js, Python, Go, Rust, Flutter, Android, and iOS projects from any child directory.
- Use consistent `install`, `run`, `test`, `build`, `clean`, `reset`, and `open` commands.
- Inspect detected projects and their resolved lifecycle commands before execution.
- Run framework-aware quality checks with one `dev check` command.
- Add trusted user-defined framework recipes without changing DevCmd source.
- Check the local toolchain with `dev doctor`.
- Store defaults and recently used projects under `~/.devcmd`.
- Target one package in a monorepo with `--filter`.
- Lint, format, audit, and upgrade dependencies with the same lifecycle commands.
- Define project-specific commands and tasks in a trusted `.devcmd.json`.
- Run an action in several projects at once with `dev parallel`.
- Manage `.env` files and Docker Compose from the same CLI.
- Print machine-readable output with `--json`.
- Let AI agents scaffold, inspect, run, and monitor projects through the built-in MCP server.
- See what takes disk space and clean caches and rebuildable folders safely with `dev disk` and `dev prune`.
- See what Claude Code and Codex cost you, day by day and model by model, with `dev ai`.

## Screenshots

| Interactive framework picker (`dev init`) | Interactive options (`dev next`) |
|:-:|:-:|
| <img src="docs/screenshots/init.png" alt="dev init: select a framework" width="100%"> | <img src="docs/screenshots/next.png" alt="dev next: project name, TypeScript, package manager, Git and ESLint prompts" width="100%"> |

| Preview with `--dry-run` | Toolchain check (`dev doctor`) |
|:-:|:-:|
| <img src="docs/screenshots/dry-run.png" alt="dev --dry-run previews for react, next, flutter and angular" width="100%"> | <img src="docs/screenshots/doctor.png" alt="dev doctor: installed development tools" width="100%"> |

| Android and iOS devices (`dev devices`) | Framework recipes (`dev recipes`) |
|:-:|:-:|
| <img src="docs/screenshots/devices.png" alt="dev devices: Android emulators and iOS simulators" width="100%"> | <img src="docs/screenshots/recipes.png" alt="dev recipes: built-in framework recipes" width="100%"> |

<details>
<summary>All commands (<code>dev help</code>)</summary>

<img src="docs/screenshots/help.png" alt="dev help: every command and option" width="60%">

</details>

## Requirements

- Node.js 20.12 or newer, including npm. CI covers Node.js 20, 22, and 24 on macOS, Linux, and Windows.
- Android Studio is only required for Android emulator features.
- Xcode is only required for iOS simulator features.
- Framework SDKs are only required for the frameworks you use, such as Flutter or Python.
- For Go or Rust, install [Go](https://go.dev/doc/install) or [Rust with Cargo](https://rustup.rs/). `dev doctor` checks for `go` and `cargo` as optional tools.

## Installation

### Install from npm

DevCmd is published on npm as the scoped package [`@bachbntdev/devcmd`](https://www.npmjs.com/package/@bachbntdev/devcmd) (available since 2.7.1). The unscoped registry package named `devcmd` belongs to a different project, so always include the scope:

```bash
npm install --global @bachbntdev/devcmd
dev help
dev doctor
```

Run it without installing:

```bash
npx @bachbntdev/devcmd doctor
```

Update with `dev update` (it runs `npm install --global @bachbntdev/devcmd@latest`). Remove it with:

```bash
npm uninstall --global @bachbntdev/devcmd
```

If you installed an older release from a GitHub archive, it was registered as `devcmd`. Remove it first with `npm uninstall --global devcmd`.

### Windows

DevCmd supports Windows. It is tested in PowerShell and Git Bash on GitHub's `windows-latest` runner; Command Prompt and older Windows versions are not tested.

1. Install Node.js 20.12 or newer and Git, for example with winget:

   ```powershell
   winget install OpenJS.NodeJS.LTS
   winget install Git.Git
   ```

2. Open a new terminal so `PATH` is refreshed, then install DevCmd and check the toolchain:

   ```powershell
   npm install --global @bachbntdev/devcmd
   dev help
   dev doctor
   ```

`dev doctor` prints a Windows install command (usually `winget install ...`) for every tool it cannot find. To try DevCmd without installing it, run `npx @bachbntdev/devcmd doctor`. Update later with `dev update`.

CI runs the full test suite on `windows-latest` with Node.js 20, 22, and 24, and a smoke test that installs the packed package globally, scaffolds a React project (which installs its dependencies) and builds it, scaffolds an Express project with `--no-install`, and scaffolds a Python project.

Windows CI covers npm scaffolding and lifecycle, workspaces and `--filter`, `.devcmd.json` profiles, tasks, `dev parallel`, `dev env`, `--json`, the MCP server, and the Python project template. It does not exercise the actual Go, Cargo, Angular, Flutter, Android or iOS toolchains, `dev devices`, `dev docker`, pnpm, Yarn or Python dependency installation.

How it works and what to know:

- `npm`, `npx`, `pnpm`, `yarn`, `code`, and `gradlew.bat` are `.cmd` or `.bat` scripts that Node.js cannot start without `cmd.exe`. On Windows DevCmd starts them through [cross-spawn](https://github.com/moxystudio/node-cross-spawn), which escapes every argument; the commands are still built from an executable and an argument list, never a command string.
- An argument containing `%`, a line break, or a null character is rejected for those scripts, because `cmd.exe` would expand or split it. Project names and workspace names cannot contain these characters anyway.
- Configuration, history, recipes, openers, and trusted profiles live under `%USERPROFILE%\.devcmd`.
- The `notify` setting does not send notifications on Windows.
- `dev completion` generates scripts for bash and zsh only (for example in Git Bash).
- The contributor scripts `scripts/*.sh` and `commands/*.command` need a POSIX shell. Use Git Bash or WSL to run `npm run release` or `npm run install-local`.

Troubleshooting:

- **`dev : File ...\dev.ps1 cannot be loaded because running scripts is disabled on this system`.** npm installs a PowerShell wrapper next to the Command Prompt one, and Windows blocks unsigned PowerShell scripts by default. Allow locally created scripts for your user, then open a new terminal:

  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
  ```

  You can also run DevCmd from Command Prompt or Git Bash, which do not use the PowerShell wrapper. CI does not enforce an execution policy, so this case is documented from how Windows and npm behave, not tested.
- **`'dev' is not recognized` after installing.** Open a new terminal. If it still fails, run `npm config get prefix` and make sure that directory is on your `PATH`.
- **`dev` conflicts with another command.** Use the full name, `devcmd`.

### Download from GitHub

Open the latest GitHub Release to view release notes and downloadable source archives:

[Download the latest release](https://github.com/bachbnt/dev-cmd/releases/latest)

Downloading an archive does not install the CLI automatically. To install straight from GitHub instead of the npm registry, use npm with a GitHub URL below. No repository clone is required.

### Install the current source

Install the newest committed source from the `main` branch. This is the installation that matches the current README:

```bash
npm install --global https://github.com/bachbnt/dev-cmd/archive/refs/heads/main.tar.gz
```

The installation provides both `dev` and `devcmd`. Verify the CLI and inspect the tools available on your machine:

```bash
dev help
dev doctor
```

You can use the full command name if `dev` conflicts with another executable:

```bash
devcmd help
```

No repository checkout, `chmod`, `npm link`, or shell `source` command is needed.

When this repository is already available on macOS, double-click `commands/install-remote.command` in Finder to load the newest available source, then verify it with `dev help` and `dev doctor`. If the checkout has local or unpushed changes, the launcher links that source; otherwise it installs GitHub `main`.

### Install a tagged release

<!-- devcmd-release-version:start -->
For a reproducible released snapshot, install a specific GitHub tag. The tag matching the current package version is `v2.15.0`:

```bash
npm install --global https://github.com/bachbnt/dev-cmd/archive/refs/tags/v2.15.0.tar.gz
```
<!-- devcmd-release-version:end -->

Tagged releases can predate features documented on `main`. Check [GitHub Releases](https://github.com/bachbnt/dev-cmd/releases) for newer tags and release notes. These archive URLs do not require Git.

### Update or uninstall

Run `dev update`, install a newer release tag, or run the `main` installation command again to update DevCmd. To remove a copy installed from a GitHub archive:

```bash
npm uninstall --global @bachbntdev/devcmd
```

Repository contributors can also double-click `commands/install-remote.command` instead of entering setup or update commands manually.

When using NVM, global npm packages belong to the active Node.js version. Install DevCmd once for each Node.js version where it should be available. If the command is not found immediately after installation, open a new terminal and check the active npm prefix with `npm config get prefix`.

### Alternative GitHub syntax

If Git is installed, npm also accepts this shorter syntax for the latest source on `main`:

```bash
npm install --global github:bachbnt/dev-cmd
```

### Local development only

Cloning is only needed when contributing to DevCmd itself. Clone the repository, then run the reusable setup script:

```bash
git clone https://github.com/bachbnt/dev-cmd.git
cd dev-cmd
./scripts/install-local.sh
# or
npm run install-local
```

The setup installs dependencies and creates an npm symlink from the active Node.js installation to the local repository. Run it once; later source changes are used automatically the next time `dev` runs, without `source ~/.zshrc` or relinking.

## Usage

```bash
dev <command> [target] [options]
# or
devcmd <command> [target] [options]
```

Interactive project creation with framework selection:

```bash
dev init
```

Interactive project creation for a specific framework:

```bash
dev next
```

Direct, non-interactive project creation:

```bash
dev react my-app --typescript --pnpm --git
dev next my-app --typescript --npm --eslint
dev angular my-app --pnpm --git
dev vue my-app --javascript --yarn --no-eslint
dev django my-app
dev fastapi my-api
dev flask my-app
dev go my-service --set module=example.com/team/my-service
dev rust my-cli --no-git
```

Preview without executing:

```bash
dev flutter demo --dry-run
```

Check installed development tools and see how to install the missing ones:

```bash
dev doctor
```

Inspect the current project without executing anything:

```bash
dev inspect
dev inspect ../my-project
```

## Framework Commands

| Command | Scaffolder |
| --- | --- |
| `flutter` | `flutter create` |
| `react` | Vite React template for apps built from scratch |
| `react_native` | Expo via `create-expo-app` (recommended) |
| `react_native_cli` | React Native Community CLI without a framework |
| `next` | `create-next-app` |
| `vue` | Official `create-vue` |
| `angular` | Angular CLI (`ng new`) |
| `express` | Official `express-generator` |
| `nest` | Nest CLI |
| `django` | Official Django `startproject` inside a local virtual environment |
| `fastapi` | Minimal FastAPI package with tests and `pyproject.toml` |
| `flask` | Flask application factory with tests and `pyproject.toml` |
| `go` or `golang` | [Go module](https://go.dev/doc/tutorial/create-module) with `main.go` and a runnable example test |
| `rust` | [Cargo binary package](https://doc.rust-lang.org/cargo/commands/cargo-new.html) with `Cargo.toml` and `src/main.rs` |

Direct targets use recommended defaults: TypeScript, npm, Git, and ESLint where the selected scaffolder supports them. `react`, `vue`, and `express` install dependencies with the selected package manager after scaffolding (`express` always uses npm); pass `--no-install` to skip that step. Run a framework command without a target to configure supported presets interactively.

React recommends using a framework for new production applications. Use `dev next` for a full-stack React framework, or `dev react` when a client-side Vite application is the right fit. React Native recommends a framework, so `dev react_native` uses Expo; use `dev react_native_cli` only when framework constraints do not fit the project.

Angular creates a TypeScript workspace with `npx --yes @angular/cli@latest new <name> --interactive=false`. [npx](https://docs.npmjs.com/cli/v11/commands/npx/) can download the CLI without asking, and [ng new](https://angular.dev/cli/new) accepts its defaults. Use `--npm`, `--pnpm` or `--yarn` to choose the package manager. `--no-git` and `--no-install` skip Git initialization and dependency installation respectively.

Go and Rust create a new directory and refuse an existing target. Both honor `initializeGit`, `--git` and `--no-git`. Neither template needs a dependency installation step, so omit `--no-install`.

- `dev go hello` runs `go mod init` with module path `hello`. Use `--set module=github.com/your-org/hello` to specify the import path. `dev golang` is an alias for `dev go`.
- `dev rust hello-cli` runs `cargo new --bin` with an explicit `--vcs git` or `--vcs none`. Cargo chooses the Rust edition.

Python projects create a local `.venv`, install their declared dependencies, and include development instructions in the generated README. Django uses the official project generator; FastAPI and Flask use small DevCmd templates based on their official recommended layouts.

```bash
dev django my-app
dev fastapi my-api --no-git
dev flask my-app
```

```bash
dev react web-app --typescript --pnpm
dev react_native mobile-app --typescript --pnpm
dev react_native_cli NativeApp --yarn
```

Skip dependency installation where supported:

```bash
dev next web-app --no-install
dev fastapi my-api --no-install
dev django my-app --python python3.13
```

## Project Lifecycle

Run these commands from a project root or any child directory:

```bash
dev install
dev run
dev test
dev build
dev check
dev lint
dev format
dev outdated
dev upgrade
dev audit
dev clean
dev reset
dev open
```

| Action | Node.js | Python | Flutter |
| --- | --- | --- | --- |
| `lint` | `lint` script (`lint:fix` with `--fix`) | `ruff check` (`--fix`) | `flutter analyze` |
| `format` | `format` script | `ruff format` | `dart format .` |
| `outdated` | `<pm> outdated` | `pip list --outdated` | `flutter pub outdated` |
| `upgrade` | `<pm> update` (`yarn upgrade`) | `pip install --upgrade -e .[dev]` | `flutter pub upgrade` |
| `audit` | `<pm> audit` (`yarn npm audit` on Yarn Berry) | `pip_audit` | not supported |

`dev outdated` exits with code 1 under npm when outdated packages exist; that is npm behavior, not a DevCmd failure.

For Node.js and Python projects, `dev clean` removes generated directories such as `dist` and `build`. The built-in cleaner skips symbolic links, linked parent directories, tracked files and any directory containing tracked files. If the project or a parent directory contains a `.git` entry and `git ls-files` fails, both `dev clean` and `dev prune` block removal of the project's build folders. Check `git ls-files` in the project to diagnose the problem.

`dev reset` removes the dependency directory (`node_modules` or `.venv`) and reinstalls from scratch. Flutter runs `flutter clean` then `flutter pub get`. iOS runs `xcodebuild clean` then resolves package dependencies.

You can also pass a project path:

```bash
dev test ../my-api
dev build ~/Projects/my-app
dev open cursor ~/Projects/my-app
```

DevCmd detects projects using files such as `package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, `manage.py`, `pubspec.yaml`, `gradlew`, `.xcworkspace`, and `.xcodeproj`. Node package managers are selected from lockfiles. Node lifecycle commands use the project's `package.json` scripts. Python commands prefer the project's `.venv`.

`dev inspect` reports the detected type, root, package manager, and the exact command resolved for every lifecycle action. Unsupported actions are shown with a reason instead of failing the whole inspection.

`dev check` runs the quality sequence supported by the detected project:

- Node.js: available `lint`, `typecheck`, `test`, then `build` scripts
- Python: Ruff when configured, then pytest and package build
- Flutter: analyze then test
- Android: Gradle lint and test
- iOS: Xcode analyze and build

### Go and Rust

Run these commands anywhere inside the project, or pass the directory as in `dev check ./my-service`. DevCmd runs the [Go tool](https://pkg.go.dev/cmd/go) or [Cargo](https://doc.rust-lang.org/cargo/commands/cargo.html) from the directory containing the manifest.

| Action | Go (`go.mod`) | Rust (`Cargo.toml`) |
| --- | --- | --- |
| `install` | `go mod download` | `cargo fetch` |
| `run` | `go run .` | `cargo run` |
| `test` | `go test ./...` | `cargo test` |
| `build` | `go build ./...` | `cargo build` |
| `lint` | `go vet ./...` | `cargo clippy` |
| `format` | `go fmt ./...` | `cargo fmt` |
| `check` | Run vet, tests, then build | Run `cargo check`, then `cargo test` |
| `clean` | Unsupported | `cargo clean` |

Rust linting and formatting require [Clippy](https://doc.rust-lang.org/clippy/usage.html) and rustfmt. Both recipes support `dev open`. They reject `--filter`, `lint --fix`, `reset`, `outdated`, `upgrade` and `audit`. For a Go server under `cmd/server` or a Rust workspace with multiple binaries, override `run` in a trusted `.devcmd.json`.

### Mobile defaults

- Flutter build: `flutter build apk`
- Android run/install: `./gradlew installDebug`
- Android build: `./gradlew assembleDebug`
- iOS build/test/clean: `xcodebuild` with the detected workspace or project
- iOS automatic run is intentionally not provided because it requires an explicit scheme and destination

### Monorepos and Workspaces

DevCmd detects npm, Yarn, and pnpm workspaces (`workspaces` in `package.json` or `pnpm-workspace.yaml`). `dev inspect` lists them. Target one workspace with `--filter`, using its package name, directory, or directory name:

```bash
dev test --filter @acme/web
dev run --filter web
dev lint --filter apps/api --fix
dev check --filter web
```

`--filter` works with `run`, `test`, `build`, `check`, `lint`, `format`, and `task`. It resolves to `npm run <script> --workspace <name>`, `pnpm --filter <name> run <script>`, or `yarn workspace <name> run <script>`, and checks the selected workspace's scripts. Without `--filter`, the commands run in the repository root.

### Tasks

`dev task` lists the tasks DevCmd can run: tasks from `.devcmd.json` first, then `package.json` scripts. Run one by name:

```bash
dev task
dev task seed
dev task seed ../my-api
dev task migrate --filter api
```

### Project Profile (`.devcmd.json`)

A `.devcmd.json` file at the project root overrides lifecycle actions and defines tasks. It also lets DevCmd drive projects it cannot detect, such as a Makefile-only repository (project type `custom`). Profiles use the same structured `run` actions as recipes, with separate `executable` and `args`, no shell, and the placeholders `{root}`, `{packageManager}`, and `{python}`.

```json
{
  "name": "my-service",
  "lifecycle": {
    "run": [{ "type": "run", "executable": "go", "args": ["run", "./cmd/server"], "cwd": "{root}" }],
    "test": [{ "type": "run", "executable": "go", "args": ["test", "./..."], "cwd": "{root}" }]
  },
  "tasks": {
    "seed": {
      "description": "Load sample data",
      "commands": [{ "type": "run", "executable": "go", "args": ["run", "./cmd/seed"], "cwd": "{root}" }]
    }
  }
}
```

Actions that the profile does not define fall back to the detected project type. A profile executes commands, so DevCmd never runs it until you approve it:

```bash
dev trust            # shows every command, then asks for confirmation
dev trust --dry-run  # review commands without granting trust, even with --yes
dev trust --yes      # approve without the prompt
```

Approval is stored in `~/.devcmd/trusted.json` together with a hash of the file. Changing the file requires approval again. Shell executables such as `bash` or `cmd` are rejected, as in recipes. `dev inspect` shows whether the profile is trusted.

### Parallel Execution

Run one lifecycle action in several projects at once. Output lines are prefixed with the project name and Ctrl+C stops every child process:

```bash
dev parallel run ./api ./web
dev parallel test ./api ./web ./worker
dev parallel build ./api ./web --dry-run
```

### Environment Files

```bash
dev env              # create .env from .env.example, .env.sample, or .env.template (never overwrites)
dev env check        # report variables missing from .env; exits 1 when any are missing
dev env check ../my-api
```

Variable values are never printed.

### Docker Compose

```bash
dev docker up        # docker compose up -d
dev docker logs
dev docker down
dev docker build ./services/api
```

Supported actions are `up`, `down`, `build`, `ps`, `logs`, and `restart`. DevCmd looks for `compose.yaml`, `compose.yml`, `docker-compose.yaml`, or `docker-compose.yml`.

### JSON Output

Add `--json` to print machine-readable JSON on stdout for `inspect`, `doctor`, `projects`, `history`, `recipes`, `openers`, `devices`, `config`, `ai`, `disk`, and `prune`. Errors are written to stderr as `{"error": "..."}` and the exit code is 1. `dev doctor --json` exits 1 when a required tool is missing.

```bash
dev inspect --json | jq '.actions[] | select(.available) | .command'
dev doctor --json
```

### Continuous Integration

The repository provides a composite GitHub Action that runs a DevCmd command in your workflow:

```yaml
- uses: actions/checkout@v4
- uses: actions/setup-node@v4
  with:
    node-version: 22
- uses: bachbnt/dev-cmd@main
  with:
    command: check
    path: .
```

`dev check` returns the failing command's exit code, so the step fails when linting, type checking, tests, or the build fail.

### Project Openers

`dev open` uses Visual Studio Code by default. Select another built-in opener with a short positional name:

```bash
dev open
dev open cursor
dev open pycharm ~/Projects/my-api
dev open webstorm ./frontend
```

Built-in openers:

| Name | Description | Aliases |
| --- | --- | --- |
| `vscode` | Visual Studio Code | |
| `antigravity` | Google Antigravity IDE | |
| `cursor` | Cursor | |
| `intellij` | IntelliJ IDEA | |
| `pycharm` | PyCharm | |
| `webstorm` | WebStorm | |
| `android_studio` | Android Studio native project | `android` |
| `xcode` | Xcode workspace or project | `ios` |

Android Studio automatically prefers the detected project's `android/` directory. Xcode opens a detected `.xcworkspace` before `.xcodeproj` and is available only on macOS.

```bash
dev open android
dev open ios
dev open --list
```

Use `--with` when a path could be confused with an opener name, or use the legacy executable override when an unregistered editor is already available in `PATH`:

```bash
dev open ./cursor --with vscode
dev open ./project --editor my-editor
```

Custom openers are loaded from `~/.devcmd/openers/*.json`. Validate and install one without modifying DevCmd source:

```bash
dev openers validate ./fleet.json
mkdir -p ~/.devcmd/openers
cp ./fleet.json ~/.devcmd/openers/
dev open fleet ./my-project
```

Example `fleet.json`:

```json
{
  "name": "fleet",
  "description": "JetBrains Fleet",
  "target": "project",
  "platforms": {
    "darwin": {
      "executable": "open",
      "args": ["-a", "Fleet", "{target}"]
    },
    "linux": {
      "executable": "fleet",
      "args": ["{target}"]
    }
  }
}
```

Supported platforms are `darwin`, `linux`, and `win32`. Supported targets are `project`, `android`, and `xcode`; placeholders are `{target}`, `{root}`, and `{platform}`. Commands always use separate executable and argument arrays. Shell executables and executable placeholders are rejected. A custom opener with the same canonical name overrides its built-in definition.

## Device Commands

```bash
dev devices
dev android Pixel_9_Pro_Fold
dev android Pixel_9_Pro_Fold --cold-boot
dev ios "iPhone 17 Pro"
dev ios --shutdown-all
```

`dev devices` shows device name, runtime, and `Booted`/`Shutdown` status.

The standalone `dev android` and `dev ios` commands manage devices. They do not create native source projects.

## Configuration

DevCmd stores user defaults in `~/.devcmd/config.json`:

```bash
dev config
dev config set packageManager pnpm
dev config set initializeGit false
dev config set python python3.13
dev config set opener cursor
dev config set notify 10
dev config set aiBudget 200
```

`notify` sets the notification threshold in seconds. DevCmd sends a system notification when a command runs longer than the threshold. Set to `0` to disable (default).

`aiBudget` is the monthly budget in USD for [`dev ai`](#ai-cost). It has no default; `dev config set aiBudget off` removes it. `aiTools` (`dev config set aiTools claude,codex`) limits `dev ai` to those tools unless you pass `--tool`; `off` reads every tool again. `aiSourceRoots` (`dev config set aiSourceRoots codex=/mnt/backup/codex`) adds another folder of logs for a tool, one folder per call; `codex=off` forgets a tool's extra folders and `off` forgets them all.

Default configuration:

```json
{
  "packageManager": "npm",
  "initializeGit": true,
  "python": "python3",
  "opener": "vscode",
  "notify": 0
}
```

## Disk Usage and Cleaning

`dev disk` reports disk use. In the interactive `--top` browser you can also select a file and confirm moving it to the Trash. Add `--dry-run` for read-only browsing. Use `dev prune` to review cleanup choices and `dev clean` to clean the current project's build output.

```bash
dev disk                          # project folders, tool caches, stale projects, unused Node versions
dev disk --root ~/code            # search a folder for projects (default: recent projects, at most 50)
dev disk --large --min-size 500MB # big files, read only
dev disk --top --dry-run          # browse folders by size without the Trash action
dev disk --trend                  # what grew since earlier runs
dev disk --check --threshold 50GB # exit 1 when the total is over the limit
dev disk --json
```

```bash
dev prune                         # interactive menu in a terminal
dev prune                         # without a terminal: lists what it found, removes nothing
dev prune projects --root ~/code  # list rebuildable folders (node_modules, dist, .venv, ...)
dev prune caches --only npm --yes # clean one tool cache with the tool's own command
dev prune --all-safe --yes        # everything marked safe
dev prune caches                  # tool caches, Xcode DerivedData/DeviceSupport/Archives, old iOS Simulator runtimes
dev prune browsers                # browser caches (Chrome, Brave, Edge, Arc, Vivaldi, Opera, Firefox, Safari); Trash
dev prune app-caches              # caches and logs of apps; you choose each one; Trash
dev prune trash                   # show the Trash size; add --yes to empty it for good
dev prune apps "App Name"         # macOS: plan an uninstall; add --yes to run it
dev prune maintenance             # list the maintenance tasks
dev prune --log                   # what DevCmd removed, from ~/.devcmd/prune-log.jsonl
```

**Safety rules.**
- For projects and caches, select items in the menu or pass `--yes` with either `--only <id|path>` or `--all-safe`. Each `--only` must match exactly one item. If two projects have the same name, use an absolute path or unique ID. `--dry-run` always prevents removal.
- `prune projects`, `prune caches` and `prune browsers` scan only the requested category. Use `--root` and `--older-than` with `prune projects` to scope cleanup to project folders. With plain `prune` those flags affect only the project part of the scan.
- `prune trash` and `prune apps <name>` reject both selectors. With `--yes`, the first empties the entire Trash and the second uninstalls the named app. For maintenance, select individual tasks with `--only`. Administrator tasks still require interactive confirmation.
- A project folder is `safe` only when a manifest sits next to it, dependencies have a lockfile, Git ignores the folder, and the project has been idle for `--older-than` days (default 30). DevCmd uses the most recent commit, manifest or lockfile change. Unknown age requires review. Git-tracked files block removal.
- Review items such as app caches go to the Trash. If the Trash cannot be used, DevCmd skips removal. Homebrew casks and Simulator runtimes use their own uninstall commands.
- Tool caches are cleaned with the tool's own command (`npm cache clean`, `pnpm store prune`, `pip cache purge`, `brew cleanup`, ...). `dev disk` also measures the Cargo registry, Gradle caches, the Maven repository and AI tool data (`~/.claude`, `~/.codex`, models). `dev prune` skips these directories and excludes them from its totals.
- A fixed deny list is checked on real paths right before each removal: your Documents, Desktop, Downloads, Pictures, Movies, Music, the home folder itself, Keychains, Mail, iCloud, iOS backups, and system folders. A link into one of them does not get around it. The one exception: a project's own rebuildable folder (`node_modules`, `dist`, ...) that passed every gate may be cleaned even when the project lives under Desktop or Documents; those folders themselves are never touched.
- `dev prune` never writes to `dev history`, so `dev again` cannot repeat a deletion, and there is no MCP tool that deletes.
- Sizes with `~` are estimates: files shared by hard links (pnpm) may free less than shown.

**Xcode and Simulator.** `xcode-device-support` (rebuilt when you connect a device) and Simulator caches are `safe`. **Xcode Archives** are `review` and go to the Trash: they are your own builds, kept for App Store uploads and crash symbolication. Each **Simulator runtime** (several GB) is a `review` item removed with Xcode's own `xcrun simctl runtime delete`; the newest runtime of each platform says so, because it is the one you most likely use.

**Browsers.** `dev prune browsers` lists one item per browser: only the HTTP, code, GPU and service-worker caches of each profile (and Firefox's `cache2`). A profile folder, passwords, history, bookmarks and cookies are never in the list. A running browser is blocked. Items are `review` and go to the Trash.

**The Trash.** `dev prune trash` shows the Trash size and, with `--yes`, empties it for good (there is also a menu entry, which asks again). macOS lets Finder empty it (`osascript`, a fixed script) and may ask once to allow DevCmd to control Finder; reading the Trash needs Full Disk Access for your terminal, so its size may show as unknown. Linux uses `gio trash --empty`, Windows `Clear-RecycleBin`. CI sends a real file and folder to the real Windows Recycle Bin (`scripts/windows-e2e.js`), but its runner refuses `Clear-RecycleBin` ("The system cannot find the path specified"), so emptying the Recycle Bin on Windows is **not verified** by CI; if it fails on your machine DevCmd shows the PowerShell message.

**Apps (macOS).** `dev prune apps` matches leftovers by bundle ID and labels name-only matches as weak. Application Support and Containers are unchecked by default. DevCmd refuses system apps, Apple apps and running apps. Homebrew apps use `brew uninstall --cask <name>`, including with `--yes`. Only a separate interactive confirmation enables [`--zap`](https://docs.brew.sh/Manpage), which can permanently remove saved data and files shared with other apps. On Windows and Linux DevCmd prints uninstall suggestions and removes nothing.

**System cleanup.** A maintenance task can remove only root-owned entries directly inside its designated directory. DevCmd refuses symbolic links and paths that resolve elsewhere, even within that directory.

**Administrator rights.** A few maintenance tasks (flush DNS, rebuild Spotlight) need `sudo`. DevCmd never sees your password: it runs `sudo -k -- <command>` with your terminal attached, so you type the password every time. It shows the exact commands and asks first; `--yes` does not replace that question, and without a terminal the task is refused. DevCmd only runs reviewed commands from its own list, never anything you type. Not supported on Windows (the commands are printed). Maintenance tasks that delete as root: `clear-system-caches` (root-owned entries in `/Library/Caches`, not Apple's), `clear-old-system-logs` (`.log` and `.gz` files in `/private/var/log` older than 7 days) and `clear-system-crash-reports`. Each task asks for the password **once** and shows the exact `sudo -k -- /bin/rm -rf -- ...` command first. DevCmd removes as root only entries that root owns and whose parent folders root alone can change (a sticky folder such as `/Library/Caches` counts for entries root owns); anything else is listed as refused. On a typical Mac `/Library/Logs/DiagnosticReports` is refused for that reason. Run `dev prune maintenance` in a terminal, pick the task, and type your password in the `sudo` prompt. These deletions cannot be undone and free little on a modern Mac, which keeps most caches under your own `~/Library`.

**Tested on a real macOS machine.** CI runs `scripts/macos-e2e.js` on a GitHub macOS runner (a real macOS virtual machine): it uninstalls a fake app with the real `plutil` and Trash, cleans a browser cache while leaving the profile, lists Simulator runtimes with the real `xcrun`, and runs the system-cache task through a real `sudo -k` call (the runner has passwordless sudo, so no password is typed there).

Add your own tool caches in `~/.devcmd/cleaners/*.json` (same fields as the built-in list in `src/cleaners/built-ins.json`; a cleaner cannot use a shell or ask for administrator rights).

## AI Cost

`dev ai` adds up what the AI coding tools on this computer cost, from the logs they already keep. Claude Code (`~/.claude/projects`), Codex (`~/.codex/sessions`), OpenCode, GitHub Copilot CLI and Gemini CLI are read; see `dev ai --tools` for what is found on your computer and how reliable each source is. Nothing is sent anywhere and no log content is stored.

```bash
dev ai                          # this month, day by day
dev ai today                    # today, by project
dev ai week --by model          # the last 7 days, by model
dev ai report --since 2026-11-01 --until 2026-11-15 --by project --tool claude
dev ai --repo my-app --model sonnet
dev ai --format csv             # or --format json / --json, for scripts
dev ai --tools                  # which tools are read, and whether their logs were found
```

`--by` groups by `day`, `week` (starting Monday), `month`, `project`, `model`, `tool` or `session`. `--since` and `--until` accept `2026-11-01`, `today`, `yesterday`, `7d`, `2w` and `3m`, and belong to `dev ai report` and `--history`. `--tool`, `--model` and `--repo` can be repeated; `--repo` matches the folder name of the project the tool ran in (`--project` stays reserved for `dev history`).

The cost is what the same usage would cost at API prices. On a subscription plan it measures how much you use, not what you are billed. A model without a price shows its tokens and `n/a` or a `*` on the cost, never zero; prices come from `src/ai/data/pricing.toml`. Add or override a model in `~/.config/aicost/pricing.toml` or with `--pricing <file>` (same file format as [aicost](https://github.com/bachbnt/aicost)).

### More views

```bash
dev ai --by branch               # cost per Git branch (Claude Code logs the branch)
dev ai --by branch --pr          # plus the pull request of each branch, through gh (network)
dev ai clients add Acme ~/work/acme   # name the folders you bill to a client
dev ai --by client               # cost per client
dev ai --sessions 10             # the 10 most expensive sessions
dev ai --efficiency              # cache hit ratio, cost per model, sub-agent share, plan vs API price
dev ai --here                    # only the project in the current folder
dev ai --format md               # also: html (one self-contained page), openmetrics, csv, json
dev ai --prices                  # the price table and when it was last checked
dev ai --print-statusline-config # a Claude Code status line setting that runs dev ai --short
```

`dev ai --efficiency` compares `aiPlan` (`dev config set aiPlan 20`) with what the same usage costs at API prices. A warning appears when today costs more than `aiAnomalyFactor` (default 3) times your usual day and at least `aiAnomalyMinUsd` (default 5), and when the price table is older than `aiPriceStaleDays` (default 90). Client names live only in your config and the local scan cache: they are never written to the daily history or sent through MCP.

Sub-agent share is known for Claude Code, Codex (sessions another agent started) and OpenCode (sessions with a parent); the other tools do not log it. Requests of a model without a price are left out of the share.

Copilot CLI and OpenCode report their own cost, and DevCmd shows that figure; Gemini CLI logs of the version surveyed hold no model replies or token counts, so it shows few or no requests. Antigravity keeps no usage numbers locally and is not supported. Details and the evidence for each source are in `docs/AI-SOURCES.md`. Copilot and OpenCode are read from SQLite through `node:sqlite` (Node 22.5 and newer) or the `sqlite3` command.

### Several computers

```bash
dev ai --export-snapshot laptop.json   # daily totals only: numbers, no paths or names
dev ai --import-snapshot laptop.json   # on another computer
dev ai --history                       # now sums both
dev ai --machines                      # which computers are included
```

### Budget

```bash
dev config set aiBudget 200     # USD per month
dev ai                          # also shows the share used and a straight-line month-end estimate
dev ai --check                  # exit 1 over budget, 0 under it, 2 when no budget is set
dev ai --short                  # one line for a status line: "$13.93 today · $1,173.40 this month (587% of $200.00)"
dev ai --check --notify         # also a system notification when over budget or today is unusual
```

`--notify` works only with `--check` and notifies once per call, using the same system notification as `dev config set notify`. DevCmd runs nothing in the background, so you schedule the call yourself, for example every hour:

```bash
# cron (macOS and Linux): crontab -e
0 * * * * dev ai --check --notify
```

On macOS a launchd agent or, on Windows, a Task Scheduler task running `dev ai --check --notify` does the same. A scheduled run notifies on every call while the month stays over budget, so choose the interval accordingly.

`dev ai --short` is made for status lines, which call it constantly. Its answer is kept for 30 seconds in `~/.devcmd/ai-short-cache.json` and printed before the rest of DevCmd loads, so a repeated call takes about as long as starting Node (around 30 ms). A call that reads the logs again takes roughly 170 ms on a large log folder. The saved answer is ignored after a config change, in another folder (`--here`) or after an update, and `--dry-run`, `--no-cache`, `--json` and `--notify` never use it.

The budget and anomaly check cover all projects for the tools enabled by `aiTools` (all tools by default). An explicit `--tool` overrides the report filter and leaves the budget scope unchanged. The month-end figure is a straight-line estimate.

The MCP tool `ai_cost` groups by day by default, including for `today`. It also supports week, month, model and tool. It reads live logs for the requested tools and skips budget calculations, daily history and imported snapshots.

### History

By default, `dev ai` records daily totals per tool and model in `~/.devcmd/ai-daily.json`. This file excludes project names, sessions and message content. A later run keeps the higher request count for each day, tool and model, so history survives when a tool deletes its logs.

`--no-snapshot` disables daily history writes. `--dry-run` disables all writes. With either flag, live reports skip the history file. If you ask for `--history` before the file exists, DevCmd builds the history in memory from the available logs.

`dev ai --history` includes all saved months unless you specify a period or date range. It groups by month by default and accepts `--by day|week|month|model|tool`. For example, `dev ai --history --since 7d --until today --by day` shows daily totals for the last seven days.

The local scan cache in `~/.devcmd/ai-scan-cache.json` stores usage counts and metadata including file paths, project, branch, session and model names. Version 2 uses SHA-256 digests to check whether a log changed. The next successful scan with cache writes enabled replaces older caches that could contain Base64-encoded log excerpts. `--no-cache` bypasses the cache. `--dry-run` leaves it unchanged.

Numbers match `aicost` exactly. Run `node scripts/ai-parity.js` to compare the two on your own logs before trusting a change to the readers.

## Recent Projects

Successful scaffold and lifecycle commands register projects in `~/.devcmd/projects.json`:

```bash
dev projects
dev open recent
```

## Clone and Update

Clone a repository and automatically install its dependencies:

```bash
dev clone owner/repo
dev clone owner/repo my-dir
dev clone https://github.com/owner/repo
dev clone git@github.com:owner/repo.git
```

`owner/repo` is treated as a GitHub shorthand. DevCmd detects the project type after cloning and runs `dev install` automatically.

Update DevCmd to the latest version from npm:

```bash
dev update
```

## Shell Completion

Generate completion for the current shell:

```bash
dev completion zsh > ~/.zfunc/_dev
dev completion bash > ~/.devcmd-completion.bash
```

For Zsh, ensure `~/.zfunc` is included in `fpath`. For Bash, source the generated file from `.bashrc`. Completion generation itself prints a pure shell script, so it can also be evaluated or managed by a dotfiles tool.

The generated completion registers both executable names: `dev` and `devcmd`.

## History

```bash
dev history
dev history --clear
dev history --project ~/Projects/my-app
dev history --search next
dev again
dev again 3
dev again --dry-run
```

The latest 50 successful commands are stored in `~/.devcmd/history.json`.

`dev again <n>` repeats the entry numbered `n` in `dev history`. Filtering by `--project <path>` or `--search <text>` preserves the original numbers. If the first match is numbered 4, preview it with `dev again 4 --dry-run`. `dev history --clear` deletes the history file. Use `--dry-run` with `history --clear`, `config set` or `trust` to preview changes without saving them.

History entries store executables and argument arrays instead of shell command strings. Compatible older entries are rebuilt from their saved metadata before `dev again` runs them.

## Options

```text
--dry-run
--typescript, --ts
--javascript, --js
--package-manager <npm|pnpm|yarn>, --pm <npm|pnpm|yarn>
--npm, --pnpm, --yarn
--git, --no-git
--eslint, --no-eslint
--install, --no-install
--python <executable>
--editor <executable>
--with <opener>
--list
--filter <workspace>        (run, test, build, check, lint, format, task)
--fix                       (lint only) Apply automatic fixes
--json                      (inspect, doctor, projects, history, recipes, openers, devices, config, ai, disk, prune)
--yes, -y                   (trust, prune) Approve without the prompt
--set <name=value>
--cold-boot
--shutdown-all
--clear                     (history only) Delete the history file
--project <path>            (history only) Filter history by project path
--search <text>             (history only) Filter history by text
--by <group>                (ai only) day, week, month, project, model, tool, session
--tool <id>                 (ai only, repeatable) claude, codex, gemini, copilot, opencode
--model <text>              (ai only, repeatable) Model name contains text
--repo <text>               (ai only, repeatable) Project folder name contains text
--since <date>, --until <date>   (ai report, ai --history) 2026-11-01, today, 7d, 2w, 3m
--format <table|json|csv>   (ai only)
--check, --short            (ai only) Budget exit code, one-line summary
--notify                    (ai only, with --check) Notify when over budget or unusual
--history                   (ai only) Daily totals kept beyond the tool logs
--tools                     (ai only) List the tools whose logs are read
--pricing <file>            (ai only) Extra price file
--claude-dir <dir>, --codex-dir <dir>   (ai only) Read logs from another folder
--no-cache, --no-snapshot, --verbose    (ai only)
--efficiency, --sessions <n>, --prices, --here, --pr, --machines   (ai only)
--print-statusline-config   (ai only)
--export-snapshot <file>, --import-snapshot <file>   (ai only)
--older-than <days>         (disk, prune) Only projects not touched for this long
--root <path>               (disk, prune, repeatable) Folder to search for projects
--only <id|path>            (prune, repeatable) Clean only these items
--all-safe                  (prune) Select every safe item; needs --yes
--log                       (prune) Show the deletion log
--top, --large, --trend     (disk) Browse by size, list big files, show the trend
--min-size <size>, --threshold <size>   (disk) Big-file limit; size that fails --check
--check                     (ai, disk) Exit 1 over the budget or threshold
```

## Development

DevCmd does not execute generated commands through a shell. Every executable and argument is passed separately to Node.js `spawn`, and multi-step operations such as scaffolding followed by `git init` run as separate processes.

```text
dev                         CLI entry point
commands/                   macOS double-click launchers
  install-local.command     Link local source via npm
  install-remote.command    Install latest source from GitHub
  release.command           Create a GitHub release interactively
scripts/                    Shell and Node.js automation scripts
src/cli.js                  Argument parsing, config loading, and lazy dispatch
src/cli/                    Command registry, option definitions, and generated help
src/constants.js            Command name lists derived from the registry
src/store/                  Atomic JSON and JSON Lines storage
src/disk/                   Safety checks shared by commands that delete files
src/commands/               Framework, device, and history commands
src/config/                 Branding, version, user paths, and defaults
src/devices/                Android and iOS discovery
src/generators/             Node.js scripts invoked as child processes
src/handlers/               CLI command handlers
src/openers/                Built-in and custom project opener engine
src/projects/               Detection, workspaces, .devcmd.json profiles, lifecycle adapters, recent projects
src/recipes/                Built-in and custom framework recipe engine
src/mcp/                    MCP server, tools, and background process manager
.github/workflows/          CI (Node 20/22/24) and npm publish workflows
action.yml                  Composite GitHub Action for dev check
src/runtime/                Shared command execution flow
src/runner/                 Command formatting and process execution
src/utils/                  Argument parsing and validation
test/                       Node.js unit tests
```

Run the test suite with:

```bash
npm test
```

### Release

Create a release interactively and choose `patch`, `minor`, `major`, the current version, or a custom semantic version:

```bash
npm run release
```

On macOS, double-click `commands/release.command` in Finder to open Terminal and choose either a real release or a dry-run preview. The launcher runs the release through a Zsh login shell so Node.js, NVM, and GitHub CLI remain available without loading Zsh configuration inside Bash. It keeps the window open after an error so the message can be reviewed.

The release script validates Git and GitHub CLI state, checks that local `main` is not behind `origin/main`, runs tests and package validation, updates `package.json`, `package-lock.json`, and the tagged-install version in this README, commits all current changes, creates an annotated tag, pushes the branch and tag, and creates a GitHub Release with generated notes.

Use a specific increment or version for automation:

```bash
npm run release -- patch
npm run release -- minor
npm run release -- 3.0.0
```

Preview all checks and the release plan without changing the repository or publishing anything:

```bash
npm run release -- patch --dry-run
```

Pass `--yes` for a non-interactive release or `--draft` to create a draft GitHub Release.

Publishing a GitHub Release triggers `.github/workflows/publish.yml`, which checks that the tag matches `package.json`, runs the tests, and runs `npm publish --provenance --access public`. Add an npm automation token as the repository secret `NPM_TOKEN` before the first release; without it the workflow skips publishing with a warning and can be re-run after the secret is added. Draft releases do not publish. The `gh` CLI must be installed and authenticated with `gh auth login`.

`SIGINT` and `SIGTERM` are forwarded to the active child process. DevCmd preserves child exit codes, uses `127` for missing executables, and uses conventional signal exit codes such as `130` for `SIGINT`.

Lifecycle behavior is implemented through project adapters under `src/projects/adapters/`. Detection, inspection, and execution all use the same adapters, preventing displayed commands from drifting away from commands that actually run.

## Custom Framework Recipes

All default framework commands are built-in recipes stored in `src/recipes/built-ins.json`. User recipes use the same validation, placeholder resolver, structured process execution, detection, and lifecycle pipeline. DevCmd does not load project-local recipes automatically; only recipes placed in the trusted user directory are discovered:

```text
~/.devcmd/recipes/*.json
```

List active recipes and their source:

```bash
dev recipes
```

Validate a recipe before installing it:

```bash
dev recipes validate ./my-backend.json
mkdir -p ~/.devcmd/recipes
cp ./my-backend.json ~/.devcmd/recipes/
```

A minimal multi-step recipe can define inputs, safe file actions, executable requirements, detection rules, and lifecycle commands:

```json
{
  "name": "my_backend",
  "description": "Example custom backend",
  "capabilities": { "git": true },
  "inputs": {
    "module": {
      "description": "Module identifier",
      "required": true
    }
  },
  "requirements": [
    "node",
    "tool-cli",
    { "value": "git", "when": { "option": "git", "equals": true } }
  ],
  "actions": [
    { "type": "mkdir", "path": "." },
    { "type": "write", "path": ".devcmd-recipe", "content": "my_backend\n" },
    {
      "type": "run",
      "executable": "tool-cli",
      "args": ["init", "--module", "{module}"],
      "cwd": "{target}"
    }
  ],
  "detect": {
    "priority": 10,
    "rules": [{ "files": [".devcmd-recipe"] }]
  },
  "lifecycle": {
    "run": [{ "type": "run", "executable": "tool-cli", "args": ["run"], "cwd": "{root}" }],
    "test": [{ "type": "run", "executable": "tool-cli", "args": ["test"], "cwd": "{root}" }],
    "build": [{ "type": "run", "executable": "tool-cli", "args": ["build"], "cwd": "{root}" }]
  }
}
```

Run it like a built-in framework:

```bash
dev my_backend my-api --set module=example.com/my-api --dry-run
dev my_backend my-api --set module=example.com/my-api
```

Supported scaffold and lifecycle action types are `run`, `mkdir`, `write`, and `copy`. File destinations are restricted to the target project, `copy` sources must remain inside the recipe directory, and existing files are not overwritten. Recipe commands never use `shell: true` or shell command strings. A user recipe with the same name overrides its built-in recipe.

Use `"aliases": ["short_name"]` for alternate command names. An explicit recipe name takes precedence over an alias. To require a new directory before running a generator, start with `{ "type": "mkdir", "path": ".", "exclusive": true }`.

## MCP Server

DevCmd exposes an [MCP (Model Context Protocol)](https://modelcontextprotocol.io) server so AI agents such as Claude Code and Codex can call DevCmd tools directly without spawning shell commands.

### Setup

Inside this repository the server is discovered automatically through `.mcp.json`. For any other project, register it with an agent. With DevCmd installed globally:

```json
{
  "mcpServers": {
    "devcmd": { "command": "dev", "args": ["mcp"] }
  }
}
```

Without a global installation, let `npx` fetch it on demand:

```json
{
  "mcpServers": {
    "devcmd": { "command": "npx", "args": ["-y", "@bachbntdev/devcmd", "mcp"] }
  }
}
```

Claude Code can add it with `claude mcp add devcmd -- npx -y @bachbntdev/devcmd mcp`. Agents spawn `dev mcp` on demand and shut it down when the session ends; background processes are stopped with it.

### Tools

| Tool | Description |
| --- | --- |
| `inspect_project` | Project type, package manager, workspaces, tasks, profile trust state, and the exact command for every lifecycle action. |
| `run_lifecycle` | Run `install`, `run`, `test`, `build`, `check`, `lint`, `format`, `outdated`, `upgrade`, `audit`, `clean`, `reset`, or `open`. Supports `filter`, `fix`, `dryRun`, `timeoutMs`, and `maxOutputBytes`. Returns JSON with `ok`, `exitCode`, `output`, and `timedOut`. |
| `run_task` | Run a `.devcmd.json` task or `package.json` script. |
| `start_process` | Start a lifecycle action, such as a dev server, in the background and return a process id. |
| `get_process_logs` | Status and the latest output lines of a background process. |
| `stop_process` | Stop a background process. |
| `list_processes` | List background processes. |
| `scaffold_project` | Create a project from a recipe. `dryRun` defaults to `true`; review the command, then call again with `dryRun: false`. |
| `list_frameworks` | Recipes with aliases, supported options and inputs, including Go's `module`. |
| `doctor` | Installed tools and install hints. |
| `list_devices` | Android emulators and iOS simulators. |
| `boot_device` | Boot an Android emulator (background process) or an iOS simulator. |
| `get_history` | Recent successful commands, filterable by `project` and `search`. |
| `ai_cost` | Read-only totals of what AI coding tools cost, by `period` (today, week, month) and `group_by` (day, week, month, model, tool). Returns no project, session, branch or client names. Nothing is written. |

Failed commands are returned with `isError: true` so agents can react to them. Profile commands from `.devcmd.json` are refused until you run `dev trust` yourself; the MCP server has no tool for approving a profile.

On timeout, captured commands receive `SIGTERM` and have one second to exit before DevCmd sends `SIGKILL`. DevCmd allows up to one more second for output streams to close. It reports `timedOut: true` even when a shutdown handler exits successfully. On macOS and Linux these signals target the command's process group. Windows targets the direct child.

### Running manually

`dev mcp` starts the server on stdio and blocks waiting for JSON-RPC input. This is only useful for debugging; in normal use the agent manages the process lifecycle.

```bash
dev mcp
```

## AI Agent Skills

DevCmd keeps reusable AI instructions in a vendor-neutral directory:

```text
.ai/skills/                 Canonical skill source
.claude/skills              Claude Code discovery link
.agents/skills              Codex discovery link
AGENTS.md                   Independent Codex instructions
CLAUDE.md                   Independent Claude Code instructions
```

`AGENTS.md` and `CLAUDE.md` do not import or reference each other. Each agent has independent project instructions, while both discovery directories point to `.ai/skills` so Claude Code and Codex use the same canonical skill content.

Each skill uses a portable `SKILL.md` as its required entrypoint. Vendor-specific UI metadata is intentionally omitted so the same skill directories remain neutral between Claude Code and Codex.

These AI instruction files are contributor tooling stored in the GitHub repository. They are not included in the globally installed CLI package produced by `npm pack`.

| Skill | Purpose |
| --- | --- |
| `devcmd-add-framework` | Add framework scaffolding end to end using current official practices. |
| `devcmd-add-lifecycle-adapter` | Add project detection and lifecycle command resolution. |
| `devcmd-review-command-safety` | Audit input validation, child processes, history, and cleanup safety. |
| `devcmd-add-device-provider` | Extend device discovery and control without requiring real devices in tests. |
| `devcmd-debug-cli` | Reproduce, classify, fix, and regression-test CLI failures. |
| `devcmd-release-check` | Validate versioning, packaging, tags, installation, and GitHub releases. |
| `devcmd-update-docs` | Keep README, help, completion, examples, and installation guidance aligned. |
