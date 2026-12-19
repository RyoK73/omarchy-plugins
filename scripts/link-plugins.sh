#!/usr/bin/env bash
# link-plugins.sh links every plugin directory of this repository into the Omarchy plugins folder.
# A plugin directory is a directory under plugins/ that holds a manifest.json. Its link is named after the manifest id.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
plugins_dir="${OMARCHY_PLUGINS_DIR:-$HOME/.config/omarchy/plugins}"

command -v jq >/dev/null || {
	echo "error: jq is required" >&2; exit 1
}
mkdir -p "$plugins_dir"

for manifest in "$repo_root"/plugins/*/manifest.json; do
	[ -e "$manifest" ] || continue
	source_dir="$(dirname "$manifest")"
	plugin_id="$(jq -r '.id // empty' "$manifest")"
	if [ -z "$plugin_id" ]; then
		echo "skip: $source_dir has no id in manifest.json" >&2
		continue
	fi

	link="$plugins_dir/$plugin_id"
	if [ -L "$link" ] && [ "$(readlink "$link")" = "$source_dir" ]; then
		echo "ok:   $plugin_id (already linked)"
	elif [ -e "$link" ] || [ -L "$link" ]; then
		echo "warn: $link already exists and points elsewhere; left untouched" >&2
	else
		ln -s "$source_dir" "$link"
		echo "link: $plugin_id -> $source_dir"
	fi
done
