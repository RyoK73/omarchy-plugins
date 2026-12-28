# omarchy-quickshell-plugin

Omarchy シェル用のプラグイン集です。
1つのプラグインを1つのディレクトリにまとめ、機能ごとに独立させています。

## 構成

| ディレクトリ          | プラグイン ID         | 内容                                                                                        |
| --------------------- | --------------------- | ------------------------------------------------------------------------------------------- |
| `plugins/media-bar/`  | `taruroma.musicbar`   | 前へ・再生/一時停止・次へと曲名を表示するバーです。曲名のクリックで詳細のカードを開きます。 |
| `plugins/island-cap/` | `taruroma.island-cap` | 島の丸い端を描くウィジェットです。                                                          |
| `plugins/ai-bar/`     | `taruroma.aibar`      | Claude Code の利用率と、リセットまでの残り時間を表示するバーです。                          |
| `scripts/`            | -                     | リポジトリ全体で使う補助スクリプトです。                                                    |

## 使い方

プラグインを Omarchy に読み込ませるには、`~/.config/omarchy/plugins/<id>` へシンボリックリンクを張ります。
次のスクリプトが、`manifest.json` を持つ各ディレクトリを自動でリンクします。

```bash
scripts/link-plugins.sh
```

すでに別のものがあるリンクは、上書きせずに警告します。
何度実行しても結果は同じです。

## 有効化と配置

リンクを張っただけでは、プラグインは無効のままで、バーにも出ません。
`omarchy plugin list` では `disabled` と表示されます。
`shell.json` に ID を書き足すだけでも、有効にはなりません。

1. リンクを張ります。

   ```bash
   scripts/link-plugins.sh
   ```

2. ウィジェットをバーに置きます。このコマンドが、有効化と配置を一度に行います。

   ```bash
   omarchy bar put taruroma.musicbar --section left
   ```

3. 状態を確認します。`enabled` と表示されれば成功です。

   ```bash
   omarchy plugin list | grep taruroma
   ```

すでにバーにあるウィジェットは、同じコマンドを実行しても動かしません。

設定は `~/.config/omarchy/shell.json` に保存されます。

### 島の表示の設定

メディアバーは、`DESIGN.md` の寸法を前提にしています。

1. `~/.config/omarchy/shell.toml` の `[bar]` を次の値にします。
   設定しない場合、島が低くなり、ボタンがはみ出します。

   ```toml
   [bar]
   size-horizontal = 56
   icon-size = 22
   icon-canvas = 26
   ```

2. 端のウィジェットのリンクを張り、有効にします。

   ```bash
   scripts/link-plugins.sh
   omarchy bar put taruroma.island-cap --section left
   ```

3. `~/.config/omarchy/shell.json` の `bar.layout.left` を、次の順に書き換えます。
   端のウィジェットは2つ置き、`edge` で左右を指定します。

   ```json
   "left": [
     { "id": "omarchy.menu" },
     { "id": "taruroma.island-cap", "edge": "start" },
     { "id": "taruroma.musicbar" },
     { "id": "taruroma.island-cap", "edge": "end" }
   ]
   ```

### AI バーの配置

AI バーは、右端の島に Claude Code の5時間と7日の利用率を表示します。
利用率を更新するために、`omarchy-agent-usage-update claude` を15分ごとに実行します。
いずれかの利用率が80%以上のときは、3分ごとに実行します。

先に「島の表示の設定」の手順1と2を行い、バーの寸法の設定と端のウィジェットの有効化を済ませます。
メディアバーを使わない場合は、手順2の `--section left` を `--section right` に置き換えます。

1. リンクを張り、ウィジェットを有効にします。

   ```bash
   scripts/link-plugins.sh
   omarchy bar put taruroma.aibar --section right
   ```

2. `~/.config/omarchy/shell.json` の `bar.layout.right` で、`taruroma.aibar` を2つの `taruroma.island-cap` で挟みます。
   あわせて `omarchy.agents` を削除します。
   削除すると、アカウント操作のパネルはバーから開けなくなります。
   次の例の3行以外の項目は、そのまま残します。

   ```json
   "right": [
     { "id": "taruroma.island-cap", "edge": "start" },
     { "id": "taruroma.aibar" },
     { "id": "taruroma.island-cap", "edge": "end" }
   ]
   ```

### 変更が反映されないとき

通常は、ファイルを保存すると、プラグインが自動で再読み込みされます。

反映されないときは、プラグインだけを再読み込みします。

```bash
omarchy-shell shell reloadPlugins
```

それでも変わらないときは、シェル全体を再起動します。

```bash
omarchy restart shell
```

注意: `omarchy restart shell` は、バーとメニューなど、シェルの画面をすべて一度閉じます。

### 表示されないとき

次のコマンドで、ウィジェットの描画と QML のエラーを確認します。

```bash
omarchy agent look plugin plugins/media-bar
```

### 配置を変える

置く場所を変えるには、`omarchy bar move` を使います。
セクションは `left`、`centerBegin`、`centerEnd`、`tray`、`right` から選びます。

```bash
omarchy bar move taruroma.musicbar --section centerBegin --index 0
```

### システム全体のフォントを変更する

```bash
omarchy-font-set "PlemolJP Console NF"
```

**使用可能なフォントの確認方法**

```bash
omarchy font list
```

## プラグインを追加する

1. `plugins/` の下に、機能名のディレクトリを作ります。
2. そのディレクトリの直下に `manifest.json` を置きます。`id` は `<ユーザー名>.<名前>` の形にします。
3. `scripts/link-plugins.sh` を実行します。

## テスト

各プラグインのディレクトリで、Node.js の標準テストランナーを使います。

```bash
cd plugins/media-bar && node --test tests/
```
