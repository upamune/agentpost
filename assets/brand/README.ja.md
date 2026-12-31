# agentpost 素材セット

[English](README.md) | [日本語](README.ja.md)

採用した伝書鳥のシルエットを保ち、横長ロゴと鳥単体を共通のベクターパスから書き出した素材です。ロゴの文言は小文字の `agentpost` のみです。

## 最初に使うファイル

| 用途                                      | ファイル                                                      |
| ----------------------------------------- | ------------------------------------------------------------- |
| 明るい背景のWebヘッダー                   | `svg/logo.svg`                                                |
| 暗い背景のWebヘッダー                     | `svg/logo-dark.svg`                                           |
| README用のマスコット（翼をたたんだ姿）    | `mascot/perch.webp`                                           |
| Webサイト用のマスコット（片翼を上げた姿） | `mascot/soar.webp`                                            |
| 鳥だけのアイコン                          | `svg/symbol.svg`                                              |
| ブラウザーのタブ                          | `favicon/favicon.svg` と `favicon/favicon.ico`                |
| iPhone・iPadのホーム画面                  | `icons/apple-touch-icon.png`                                  |
| SNSでURLを共有するときの画像              | `social/og-image-light.png` または `social/og-image-dark.png` |
| 素材の一覧                                | `preview.html` または `preview.png`                           |

## 3Dマスコット

プロジェクトのREADMEでは、背景に合わせて青い鳥と白または黒のワードマークを組み合わせます。Webサイトでは、片翼を上げてあいさつする姿を使います。どちらも背景透過のWebP画像（1440 × 960）です。小さなアイコンには従来の鳥のシンボルを使います。

[perch.blend](mascot/perch.blend) と [soar.blend](mascot/soar.blend) をBlender 5.2で編集できます。どちらにもカメラ、照明、マテリアルを保存しています。ぬいぐるみの毛並みはレンダリング時に表示されます。画像を再生成するには、リポジトリのルートでポーズに対応するコマンドを実行します。

```sh
blender -b assets/brand/mascot/perch.blend --python-expr "import bpy; bpy.ops.render.render(write_still=True)"
blender -b assets/brand/mascot/soar.blend --python-expr "import bpy; bpy.ops.render.render(write_still=True)"
```

`soar.webp` の更新後は `mise run site:build` でWebサイトを再ビルドします。マスコットの素材のうち、サイトに配信するのは `soar.webp` だけです。

## ドット絵

| 翼をたたんだ姿                                                                                                                                                                                   | 片翼を上げてあいさつする姿                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <picture><source media="(prefers-reduced-motion: reduce)" srcset="mascot/pixel/perch@8x.png"><img src="mascot/pixel/perch-idle.webp" width="128" alt="翼をたたんだ青い鳥の郵便屋さん"></picture> | <picture><source media="(prefers-reduced-motion: reduce)" srcset="mascot/pixel/soar@8x.png"><img src="mascot/pixel/soar-idle.webp" width="128" alt="片翼を上げてあいさつする青い鳥の郵便屋さん"></picture> |
| [64 × 64](mascot/pixel/perch.png) · [512 × 512](mascot/pixel/perch@8x.png)                                                                                                                       | [64 × 64](mascot/pixel/soar.png) · [512 × 512](mascot/pixel/soar@8x.png)                                                                                                                                   |

どちらも背景透過のPNGです。64 × 64の同じマス目に同じ配色で描いているので、ポーズを切り替えても鳥の位置はずれません。Webで拡大するときは、原寸の画像に `image-rendering: pixelated` を指定し、64ピクセルの整数倍で表示するとドットがくっきり見えます。

[翼をたたんだ姿](mascot/pixel/perch-idle.webp)と[片翼を上げた姿](mascot/pixel/soar-idle.webp)のアニメーションは、背景透過のWebP（256 × 256）です。6.4秒で一周し、呼吸に合わせて体が上下する間にマフラーが風になびきます。ドキュメントでは、端末の設定で動きを減らしている場合に静止画を表示します。

### 飛んでいる姿

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="mascot/pixel/airmail.png">
  <img src="mascot/pixel/airmail.webp" width="576" alt="青い鳥の郵便屋さんが、赤い縞の灯台がある海辺の町を羽ばたき、ときどき翼を広げて滑空します。">
</picture>

[受信メールの転送ガイド](../../docs/forwarding.ja.md)では、鳥だけの背景透過版を使っています。海辺の風景を背景にした版も、同じ4.8秒の周期で繰り返します。

- 背景透過版 — [アニメーションWebP、384 × 320](mascot/pixel/fly.webp) · [PNG、96 × 80](mascot/pixel/fly.png) · [PNG、384 × 320](mascot/pixel/fly@4x.png)
- 海辺の町 — [アニメーションWebP、576 × 324](mascot/pixel/airmail.webp) · [PNG、576 × 324](mascot/pixel/airmail.png)

## SVG・PNG

SVGは画像の埋め込みを含まないベクターパスです。文字もアウトライン化しているため、表示側のフォントには依存しません。拡大・縮小や色の編集にはSVGを使ってください。

`logo-dark.svg` は青い鳥と白い文字、`logo-black.svg` と `logo-white.svg` は単色版です。単色版は顔・翼の空間が透過しており、背景色が見えます。カラー版の白い顔と翼は白で固定されています。文字だけの `wordmark.svg` / `wordmark-white.svg` もあります。

PNGは横長ロゴが幅1600px、@2x版が幅3200pxです。鳥は64 / 128 / 256 / 512 / 1024px。faviconは16 / 32 / 48pxで、ICOにも3サイズを含めています。Apple用は180px、アプリアイコンは192 / 512pxです。OGP画像は1200×630pxです。

## Webへの組み込み例

このフォルダー全体をWebサイトの `/brand/` に配置する例です。サイト側のテーマに合わせて、ロゴの明色用・暗色用を選んでください。

```html
<img src="/brand/svg/logo.svg" alt="agentpost" width="280" style="height:auto" />

<link rel="icon" href="/brand/favicon/favicon.ico" sizes="any" />
<link rel="icon" href="/brand/favicon/favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/brand/icons/apple-touch-icon.png" />

<meta property="og:image" content="https://YOUR_DOMAIN/brand/social/og-image-light.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
```

PWA用のmanifestが必要な場合は、`<link rel="manifest" href="/brand/site.webmanifest">` を追加できます。`start_url` と `display` はサイトに合わせて調整してください。maskable版には中央に余白を設けています。manifestだけでオフライン対応になるわけではありません。

## 色と表示

- 青：`#315BFF`
- 文字・目：`#151A24`
- 白：`#FFFFFF`
- OGPの暗い背景：`#0F1420`

SVGには余白を含めています。縦横比を保ち、横長ロゴを極端に小さくする場合は鳥単体に切り替えてください。16pxでは鳥のシルエットと翼を主に認識するサイズとなり、目の細部は限られます。

リポジトリのREADMEは `<picture>` で明るい背景・暗い背景用SVGを切り替えます。配布スキルのアイコンは `skills/agentpost/assets/` に同梱するため、インストール後にソースcheckoutは不要です。npmのREADMEはパッケージ内の相対パスではなく、公開リポジトリの画像URLを使います。
