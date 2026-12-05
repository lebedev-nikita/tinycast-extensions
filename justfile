set dotenv-load

tinycast_support := env("TINYCAST_SUPPORT", home_directory() / "Library/Application Support/com.abueammar.tinycast")

# List recipes
default:
    @just --list

# Install dependencies; also the T3 Code worktree setup action
setup:
    bun install

# Format, lint and type-check
check: setup
    vp check

# Apply formatter and safe lint fixes
fix: setup
    vp check --fix

# Run the unit tests
test: setup
    vp test

# Unused code, duplication and complexity
fallow: setup
    vp run -w fallow

# Build an extension's Tinycast/Raycast bundle into extensions/<name>/dist
build extension="raycast-store": setup
    vp run {{ extension }}#build

# Everything CI runs
ci: check test fallow build

# Build, then install into the local Tinycast the way "Add from folder" does
install-tinycast extension="raycast-store": (build extension)
    #!/usr/bin/env bash
    set -euo pipefail
    source="extensions/{{ extension }}/dist"
    name=$(jq -r '.name | gsub("/"; "-")' "$source/package.json")
    target="{{ tinycast_support }}/extensions/$name"
    rm -rf "$target"
    mkdir -p "$target"
    cp "$source/package.json" "$source"/*.js "$target/"
    if [ -d "$source/assets" ]; then cp -R "$source/assets" "$target/"; fi
    # Tinycast rescans installed extensions when this pane opens.
    open "tinycast://settings/extensions"
    echo "Installed $name into $target"
