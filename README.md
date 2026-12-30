# omarchy-quickshell-plugin

Omarchy シェル用のプラグイン集です。
1つのプラグインを1つのディレクトリにまとめ、機能ごとに独立させています。

## 構成

| ディレクトリ          | プラグイン ID         | 内容                                                                                        |
| --------------------- | --------------------- | ------------------------------------------------------------------------------------------- |
| `plugins/media-bar/`  | `ryok73.musicbar`   | 前へ・再生/一時停止・次へと曲名を表示するバーです。曲名のクリックで詳細のカードを開きます。 |
| `plugins/island-cap/` | `ryok73.island-cap` | 島の丸い端を描くウィジェットです。                                                          |
| `plugins/ai-bar/`     | `ryok73.aibar`      | Claude Code の利用率と対応待ちの件数を表示するバーです。クリックでサイドバーを開きます。    |
| `plugins/clock/`      | `ryok73.clock`      | 時刻を強調する時計です。組み込みの `omarchy.clock` の複製です。                             |
| `plugins/indicators/` | `ryok73.indicators` | 状態の表示です。組み込みの `omarchy.indicators` の複製です。                                |
| `plugins/workspaces/` | `ryok73.workspaces` | ワークスペース番号です。組み込みの `omarchy.workspaces` の複製です。                        |
| `plugins/tray/`       | `ryok73.tray`       | クリックで広がるアイコンの島です。組み込みの `omarchy.tray` の複製です。                    |
| `scripts/`            | -                     | リポジトリ全体で使う補助スクリプトです。                                                    |

## 使い方

プラグインを Omarchy に読み込ませるには、`~/.config/omarchy/plugins/<id>` へシンボリックリンクを張ります。
次のスクリプトが、`manifest.json` を持つ各ディレクトリを自動でリンクします。

```bash
scripts/link-plugins.sh
```

同じ名前のシムリンクが別の場所を指している場合は、警告したあとに置き換えるかを確認します。
`y` と答えた場合だけ置き換えます。対話できない実行では、置き換えません。
シムリンクではないファイルやディレクトリがある場合は、上書きせずに警告します。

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
   omarchy bar put ryok73.musicbar --section left
   ```

3. 状態を確認します。`enabled` と表示されれば成功です。

   ```bash
   omarchy plugin list | grep ryok73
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
   omarchy bar put ryok73.island-cap --section left
   ```

3. `~/.config/omarchy/shell.json` の `bar.layout.left` を、次の順に書き換えます。
   端のウィジェットは2つ置き、`edge` で左右を指定します。

   ```json
   "left": [
     { "id": "omarchy.menu" },
     { "id": "ryok73.island-cap", "edge": "start" },
     { "id": "ryok73.musicbar" },
     { "id": "ryok73.island-cap", "edge": "end" }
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
   omarchy bar put ryok73.aibar --section right
   ```

2. `~/.config/omarchy/shell.json` の `bar.layout.right` で、`ryok73.aibar` を2つの `ryok73.island-cap` で挟みます。
   あわせて `omarchy.agents` を削除します。
   削除すると、アカウント操作のパネルはバーから開けなくなります。
   次の例の3行以外の項目は、そのまま残します。

   ```json
   "right": [
     { "id": "ryok73.island-cap", "edge": "start" },
     { "id": "ryok73.aibar" },
     { "id": "ryok73.island-cap", "edge": "end" }
   ]
   ```

### 中央の島とワークスペースの島の配置

ワークスペースの島を、中央の島のすぐ左に置きます。
先に「島の表示の設定」の手順1と2を行います。

1. リンクを張り、3つのウィジェットを有効にします。

   ```bash
   scripts/link-plugins.sh
   omarchy bar put ryok73.workspaces --section centerBegin
   omarchy bar put ryok73.indicators --section centerBegin
   omarchy bar put ryok73.clock --section center
   ```

2. `~/.config/omarchy/shell.json` の `bar.layout` の3区画を、次の順に書き換えます。
   `centerEnd` は `cap(end)` を先頭に足し、残りの項目はそのまま残します。
   `omarchy.indicators`、`omarchy.clock`、`tornikegomareli.spaces` は削除します。

   ```json
   "centerBegin": [
     { "id": "ryok73.island-cap", "edge": "start" },
     { "id": "ryok73.workspaces" },
     { "id": "ryok73.island-cap", "edge": "end" },
     { "id": "omarchy.spacer" },
     { "id": "ryok73.island-cap", "edge": "start" },
     { "id": "ryok73.indicators" }
   ],
   "center": [
     { "id": "ryok73.clock", "format": "MM/dd ddd HH:mm" }
   ],
   "centerEnd": [
     { "id": "ryok73.island-cap", "edge": "end" }
   ]
   ```

3. `tornikegomareli.spaces` を削除します。

   ```bash
   omarchy plugin remove tornikegomareli.spaces
   ```

複製したウィジェットには、Omarchy 本体の更新が自動では反映されません。

Omarchy のメニューの時計の書式の項目は、`ryok73.clock` には効きません。
書式は、時計の右クリックか `shell.json` の `format` で変えます。

`ryok73.indicators` が表示するのは、パスワードなし sudo の警告、パスワードなしログインの警告、画面録画、リマインダーです。
通知停止、ナイトライト、スリープ抑止、リモート接続は削除しています。
複製したプラグインは、これらの状態を取得できないためです。
通知停止、ナイトライト、スリープ抑止の切り替えは、Omarchy のメニューから行います。

### アイコンの島の配置

中央の島の右に、アイコンの島を置きます。
閉じた状態では取っ手だけを表示し、取っ手の左クリックで横に広がります。
もう一度左クリックすると閉じます。
アプリアイコンの固定と非表示の画面は、取っ手の右クリックで開きます。
固定(pin)したアプリアイコンは、閉じた状態でも表示します。
先に「島の表示の設定」の手順1と2を行います。

1. `~/.config/omarchy/shell.json` を控えます。

   ```bash
   cp ~/.config/omarchy/shell.json ~/.config/omarchy/shell.json.before-tray
   ```

2. リンクを張り、ウィジェットを有効にします。

   ```bash
   scripts/link-plugins.sh
   omarchy bar put ryok73.tray --section centerEnd
   ```

3. `~/.config/omarchy/shell.json` の `bar.layout` の `centerEnd` と `tray` を、次の内容に書き換えます。
   `omarchy.tray` は `ryok73.tray` に置き換え、残りの項目は `tray` 区画に移します。
   項目に設定がある場合(`omarchy.elsewhen` の `cities` など)は、そのまま残します。

   ```json
   "centerEnd": [
     { "id": "ryok73.island-cap", "edge": "end" },
     { "id": "omarchy.spacer" },
     { "id": "ryok73.island-cap", "edge": "start" },
     { "id": "ryok73.tray" },
     { "id": "ryok73.island-cap", "edge": "end" }
   ],
   "tray": [
     { "id": "omarchy.elsewhen" },
     { "id": "omarchy.weather" },
     { "id": "omarchy.system-update" },
     { "id": "omarchy.camera" },
     { "id": "omarchy.keyboard-layout" },
     { "id": "omarchy.bluetooth" },
     { "id": "omarchy.mv7plus" },
     { "id": "omarchy.audio" },
     { "id": "omarchy.network" },
     { "id": "omarchy.monitor" },
     { "id": "omarchy.power" }
   ]
   ```

元に戻すには、控えたファイルを書き戻します。

```bash
cp ~/.config/omarchy/shell.json.before-tray ~/.config/omarchy/shell.json
```

バーの文字色がテーマの色と異なる場合(明るい壁紙の上の透明なバーなど)は、`tray` 区画のアイコンをテーマの色に塗り直します。
その間は、警告色なども同じ色になります。

閉じている間は、カメラの使用中と更新の通知も見えません。

### AI バーのセッションの記録

AI バーの hook は、Claude Code のセッションの出来事を1行ずつ記録します。
記録先は `~/.local/state/ryok73-aibar/events/<session_id>.jsonl` です。
環境変数 `XDG_STATE_HOME` がある場合は、`$XDG_STATE_HOME/ryok73-aibar/events/` の下に記録します。
ファイルは依頼のたびに作り直すため、今の依頼の分だけが残ります。
セッションが終わると、ファイルを削除します。
hook の実行には、Node.js が必要です。
`Interrupt` の hook には、Claude Code v2.1.335 以降が必要です。

1. `scripts/link-plugins.sh` でリンクを張ります。

2. `~/.claude/settings.json` の `hooks` に、次の項目を追加します。
   既存の hook は削除せず、同じイベントがある場合は、その配列に要素を追加します。
   プラグインのリンクがない環境では、このコマンドは何もしません。
   dotfiles で管理している `~/.claude/settings.json` を使う場合は、dotfiles 側にも同じ変更が必要です。
   以前の設定がある場合は、コマンドのファイル名を変え、`PreToolUse` の `matcher` を外し、`SubagentStart` を追加します。

   ```json
   {
     "hooks": {
       "PermissionRequest": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "f=\"$HOME/.config/omarchy/plugins/ryok73.aibar/hooks/record-session-event.js\"; [ ! -f \"$f\" ] || node \"$f\"",
               "timeout": 5
             }
           ]
         }
       ],
       "PreToolUse": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "f=\"$HOME/.config/omarchy/plugins/ryok73.aibar/hooks/record-session-event.js\"; [ ! -f \"$f\" ] || node \"$f\"",
               "timeout": 5
             }
           ]
         }
       ],
       "SubagentStart": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "f=\"$HOME/.config/omarchy/plugins/ryok73.aibar/hooks/record-session-event.js\"; [ ! -f \"$f\" ] || node \"$f\"",
               "timeout": 5
             }
           ]
         }
       ],
       "PostToolUse": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "f=\"$HOME/.config/omarchy/plugins/ryok73.aibar/hooks/record-session-event.js\"; [ ! -f \"$f\" ] || node \"$f\"",
               "timeout": 5
             }
           ]
         }
       ],
       "PostToolUseFailure": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "f=\"$HOME/.config/omarchy/plugins/ryok73.aibar/hooks/record-session-event.js\"; [ ! -f \"$f\" ] || node \"$f\"",
               "timeout": 5
             }
           ]
         }
       ],
       "Stop": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "f=\"$HOME/.config/omarchy/plugins/ryok73.aibar/hooks/record-session-event.js\"; [ ! -f \"$f\" ] || node \"$f\"",
               "timeout": 5
             }
           ]
         }
       ],
       "StopFailure": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "f=\"$HOME/.config/omarchy/plugins/ryok73.aibar/hooks/record-session-event.js\"; [ ! -f \"$f\" ] || node \"$f\"",
               "timeout": 5
             }
           ]
         }
       ],
       "UserPromptSubmit": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "f=\"$HOME/.config/omarchy/plugins/ryok73.aibar/hooks/record-session-event.js\"; [ ! -f \"$f\" ] || node \"$f\"",
               "timeout": 5
             }
           ]
         }
       ],
       "Interrupt": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "f=\"$HOME/.config/omarchy/plugins/ryok73.aibar/hooks/record-session-event.js\"; [ ! -f \"$f\" ] || node \"$f\"",
               "timeout": 5
             }
           ]
         }
       ],
       "SessionEnd": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "f=\"$HOME/.config/omarchy/plugins/ryok73.aibar/hooks/record-session-event.js\"; [ ! -f \"$f\" ] || node \"$f\"",
               "timeout": 5
             }
           ]
         }
       ]
     }
   }
   ```

### AI バーのサイドバー

AI バーをクリックすると、そのモニターの右端にサイドバーを開きます。
もう一度クリックすると閉じます。
開くのは同時に1つで、開閉の状態はシェルを再起動しても残ります。

サイドバーの上部には、利用率、リセットまでの残り時間、リセット日時を表示します。
下部の Agents 欄には、herdr で動いている全セッションを一覧で表示します。
一覧と状態は `herdr agent list` から、表示する内容は hook の記録から取得します。
herdr の外で動くセッションは表示しません。

| 状態     | 色                   | 本文                             |
| -------- | -------------------- | -------------------------------- |
| 承認待ち | 赤                   | ツール名と対象                   |
| エラー   | 赤                   | エラーの内容                     |
| 質問あり | 黄                   | 質問の文                         |
| 指示待ち | 緑                   | 返答の冒頭。なければ依頼の冒頭   |
| 実行中   | テーマの青           | 直近のツール名と対象、または依頼 |
| 不明     | 薄い色               | なし                             |

各行には、状態と経過時間、ディレクトリ名、ブランチ、セッション名、本文を表示します。
承認待ちのツールの対象は、コードブロックで3行まで表示します。
続きがある行は、右下のボタンで展開と折りたたみを切り替えます。
ツールの対象は、2000文字まで記録します。

- 並び順は、赤、黄、緑、実行中、不明の順です。
- バーの件数は、赤、黄、緑の合計です。赤がある場合は警告色にします。
- 行をクリックすると、herdr でそのセッションに切り替え、herdr を表示している端末を前面に出します。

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
omarchy bar move ryok73.musicbar --section centerBegin --index 0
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
