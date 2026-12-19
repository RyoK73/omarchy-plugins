# omarchy-quickshell-plugin

Omarchy シェル用のプラグイン集です。
1つのプラグインを1つのディレクトリにまとめ、機能ごとに独立させています。

## 構成

| ディレクトリ | プラグイン ID | 内容 |
|---|---|---|
| `plugins/media-bar/` | `taruroma.musicbar` | 前へ・再生/一時停止・次へ、曲名、音量を表示するバーです。 |
| `scripts/` | - | リポジトリ全体で使う補助スクリプトです。 |

## 使い方

プラグインを Omarchy に読み込ませるには、`~/.config/omarchy/plugins/<id>` へシンボリックリンクを張ります。
次のスクリプトが、`manifest.json` を持つ各ディレクトリを自動でリンクします。

```bash
scripts/link-plugins.sh
```

すでに別のものがあるリンクは、上書きせずに警告します。
何度実行しても結果は同じです。

## プラグインを追加する

1. `plugins/` の下に、機能名のディレクトリを作ります。
2. そのディレクトリの直下に `manifest.json` を置きます。`id` は `<ユーザー名>.<名前>` の形にします。
3. `scripts/link-plugins.sh` を実行します。

## テスト

各プラグインのディレクトリで、Node.js の標準テストランナーを使います。

```bash
cd plugins/media-bar && node --test tests/
```
