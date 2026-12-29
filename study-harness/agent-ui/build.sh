#!/usr/bin/env bash
# Builds opencode's web app in study mode: upstream opencode at a pinned version, plus this folder's `study/`
# module and `opencode.patch` (hooks at the app root and the composer region; the file extension opens its file tree
# in study mode and names the file it shows; the changes view shows only the working tree and reloads when a review
# starts). Output: agent-ui/dist.
#
# Usage: agent-ui/build.sh            (clones into agent-ui/.cache on first run; needs git, node, network)
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
VERSION=${OPENCODE_VERSION:-v2.1.3}
SRC=${OPENCODE_SRC:-$HERE/.cache/opencode-$VERSION}
BUN=${BUN:-npx -y bun@1.4.4}

if [ ! -d "$SRC/.git" ]; then
  git clone -q --depth 1 --branch "$VERSION" https://github.com/anomalyco/opencode.git "$SRC"
fi
git -C "$SRC" checkout -q -- packages/app/src packages/gui-extensions/src packages/session-ui/src
rm -rf "$SRC/packages/app/src/study"
cp -r "$HERE/study" "$SRC/packages/app/src/study"
git -C "$SRC" apply "$HERE/opencode.patch"

cd "$SRC"
[ -d node_modules ] || $BUN install --ignore-scripts
cd packages/app
# Where the app lives is known when the server starts (behind a study platform, a path per participant); it fills this in.
$BUN run build --base=/__STUDY_BASE__/
rm -rf "$HERE/dist"
cp -r dist "$HERE/dist"
# Source maps are only useful for debugging opencode itself.
find "$HERE/dist" -name "*.map" -delete
echo "agent UI built: $HERE/dist"
