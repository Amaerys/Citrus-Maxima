#!/bin/sh
# Before every push, after the last edit: sh scripts-bump.sh 3.6.0 (without a number the version stays). Writes the version, and every file of
# the app with the start of its SHA-256, into the service worker. It takes a release over only when each file it fetched matches (docs/sw.js).
cd "$(dirname "$0")" || exit 1
V=${1:-$(sed -n "s/.*VERSION = '\([^']*\)'.*/\1/p" docs/js/version.js)}
sed -i "s/VERSION = '[^']*'/VERSION = '$V'/" docs/js/version.js docs/sw.js
FILES=$(cd docs && ls css/*.css js/*.js js/mind/*.js icons/*.svg icons/*.png icons/apps/* manifest.webmanifest)
LIST=$(cd docs && for f in $FILES; do printf "'./%s': '%s', " "$f" "$(sha256sum "$f" | cut -c1-16)"; done)
H=$( (cd docs && cat $FILES; grep -v 'name="release"' index.html) | sha256sum | cut -c1-10)
sed -i "s|<meta name=\"release\" content=\"[^\"]*\">|<meta name=\"release\" content=\"$H\">|" docs/index.html
sed -i "s|^const FILES = {.*};|const FILES = { './': 'has:content=\"$H\"', ${LIST%, } };|; s/^const CACHE = 'citrus-[^']*';/const CACHE = 'citrus-$H';/" docs/sw.js
echo "Citrus $V, cache citrus-$H"
