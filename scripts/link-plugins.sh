#!/usr/bin/env bash
# link-plugins.sh links every plugin directory of this repository into the Omarchy plugins folder.
# A plugin directory is a directory under plugins/ that holds a manifest.json. Its link is named after the manifest id.
# It also links plugins/ryok73.shared, which the plugins import and which has no manifest.json.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
plugins_dir="${OMARCHY_PLUGINS_DIR:-$HOME/.config/omarchy/plugins}"

command -v jq >/dev/null || {
	echo "error: jq is required" >&2; exit 1
}
mkdir -p "$plugins_dir"

link_directory() {
	local source_dir="$1" link_name="$2"
	local link="$plugins_dir/$link_name"
	local reply=""

	if [ -L "$link" ] && [ "$(readlink "$link")" = "$source_dir" ]; then
		echo "ok:   $link_name (already linked)"
	elif [ -L "$link" ]; then
		echo "warn: $link already exists and points to $(readlink "$link")" >&2
		if [ -t 0 ]; then
			read -r -p "replace it with $source_dir? [y/N] " reply || reply=""
		fi
		if [[ $reply =~ ^[yY]$ ]]; then
			# The -n flag keeps ln from creating the new link inside the directory that the old link points to.
			ln -sfn "$source_dir" "$link"
			echo "link: $link_name -> $source_dir"
		else
			echo "skip: $link_name left untouched" >&2
		fi
	elif [ -e "$link" ]; then
		echo "warn: $link already exists and is not a symlink; left untouched" >&2
	else
		ln -s "$source_dir" "$link"
		echo "link: $link_name -> $source_dir"
	fi
}

for manifest in "$repo_root"/plugins/*/manifest.json; do
	[ -e "$manifest" ] || continue
	source_dir="$(dirname "$manifest")"
	plugin_id="$(jq -r '.id // empty' "$manifest")"
	if [ -z "$plugin_id" ]; then
		echo "skip: $source_dir has no id in manifest.json" >&2
		continue
	fi

	link_directory "$source_dir" "$plugin_id"
done

link_directory "$repo_root/plugins/ryok73.shared" ryok73.shared
