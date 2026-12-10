[English](./doc/en/README.md) | 繁體中文

# AnyRead

<img alt="AnyRead" src="./src/images/icon.svg" align="right" width="110">

在 Chrome 裡瀏覽本機資料夾、直接看裡面檔案的瀏覽器擴充功能：Markdown、CSV 與 Excel 表格、Word、PowerPoint、JSON、YAML 等 Chrome 原本只會下載的檔案都能打開，Markdown 還能直接編輯。
所有內容都只在你的電腦上處理：**沒有帳號、沒有追蹤，也不會連到任何外部伺服器。**

> Fork of the open-source [md-reader](https://github.com/md-reader/md-reader) 2.x (MIT).

## 功能

- **閱讀**：本機的 Markdown 檔（`.md`、`.markdown` 等）直接排版顯示；可切換深淺主題，程式碼會上色，點圖片可以放大。網站上的 Markdown 檔預設不處理，要自己開啟（見下方「網站存取」）。
- **連結在右邊開啟**：點文件裡連到另一個 Markdown 檔、`.txt` 檔或你在設定頁加的程式碼檔（例如 `.py`）的連結，會在畫面右半邊開啟，原本的文件留在左邊。右邊再點連結會繼續在右邊開啟，上方有 ← → 可以回上一個、下一個（滑鼠側鍵也可以），「直接開啟」在這個分頁開啟右邊的檔案（取代左邊的文件，瀏覽器的上一頁可以回來），「在新分頁開啟」把它開到新分頁；其他檔案（圖片、PDF 等）和其他網站的連結會開在新分頁，不會蓋掉左邊的文件。拖曳兩邊中間的分隔線可以調整寬度（會記住），按兩下恢復各佔一半。按 `Esc` 關閉右邊。按住 `Ctrl` 再點就照一般方式開啟。可在設定頁關閉。
- **CSV 與 Excel 表格**：Chrome 會直接下載 `.csv` 和 `.xlsx`，不會顯示。文件裡連到 CSV、TSV、Excel（`.xlsx`、`.xlsm`）的連結會在右半邊顯示成表格；「直接開啟」「在新分頁開啟」，或從資料夾檢視、側邊欄「檔案」點這些檔案，會開啟 AnyRead 的表格頁，上方有「下載」可以存下原始檔案。
  - CSV：逗號、分號、Tab 分隔都能自動判斷；不是 UTF-8 的檔案（例如 Excel 存的 Big5）會改用介面語言常用的編碼讀取。
  - Excel：每個工作表一個分頁；顯示儲存格的值，日期、時間、百分比照 Excel 的格式顯示，其他格式（貨幣符號、顏色、合併儲存格、圖表）不顯示；公式顯示 Excel 上次存檔時算好的結果。不支援舊的 `.xls`。檔案在瀏覽器裡解析，沒有用到任何外部服務或套件。
  - 表格頁最多顯示 10,000 列，右側面板 1,000 列。檔案太大時不會整個讀進來，改顯示一行提示（右側面板 20 MB、表格頁 100 MB；`.xlsx` 的工作表解開後超過 64 MB）。直接在網址列開 `.csv`、`.xlsx` 仍會被 Chrome 下載，這點擴充沒辦法改。
- **Word 與 PowerPoint**：`.docx`、`.pptx` 也會被 Chrome 直接下載。文件裡連到它們的連結會在右半邊顯示內容；「在新分頁開啟」、資料夾檢視、側邊欄「檔案」會開在表格頁（一樣有「下載」）。只看內容，不重現排版：
  - Word：標題、段落、粗體／斜體／底線、項目和編號清單、表格、超連結、圖片、註腳。不顯示頁首頁尾、文字方塊、圖形、圖表、註解和追蹤修訂。
  - PowerPoint：每張投影片依序一個區塊：標題、項目文字（保留層級）、表格、圖片和講者備註；隱藏的投影片會標出來。不重現投影片的位置、背景、佈景主題、圖形、圖表和動畫。
  - 檔案在瀏覽器裡解析，沒有外部套件。不支援舊的 `.doc`、`.ppt`。
- **網路共用資料夾**：在 `file://伺服器/共用/...` 這種網址上，Chrome 讓你打開資料夾和 Markdown 檔，但不讓擴充功能讀取裡面的其他檔案，所以右側面板、表格頁（CSV、Excel、Word、PowerPoint）和「搜尋檔案內容」都讀不到；這時會顯示說明，而不是只說無法讀取。把共用資料夾連線成網路磁碟機（例如 Y:），從那個磁碟機打開，就一切正常。
- **資料與設定檔**：不用在設定頁加，就能直接看 JSON（`.json`、`.jsonc`、`.json5`、`.jsonl`、`.geojson`；`.json` 會自動排版）、YAML、TOML、INI（`.ini`、`.cfg`、`.conf`）、`.properties`、`.env`、`.log`，以及依檔名認得的 `.gitignore`、`.editorconfig`、`.npmrc`、`Dockerfile`、`Makefile`、`LICENSE` 等，都會上色。很大的檔案只顯示前 1 MB，並註明全長。資料夾頁的「顯示隱藏檔」可以列出 `.` 開頭的檔案和資料夾（會記住，側邊欄「檔案」也一樣）。
- **Mermaid 圖檔**：`.mmd`、`.mermaid` 檔直接畫成圖，在右側面板也一樣；就算在設定頁關掉 Mermaid 插件，這類檔案還是會畫出來。Markdown 文件裡的 ` ```mermaid ` 區塊照常由 Mermaid 插件處理。
- **匯出**：右上角的匯出按鈕可以「列印 / 存成 PDF」，或存成單一 HTML 檔（樣式、圖片、數學字型都包在檔案裡）。
- **閱讀設定**：在設定頁調整字體大小、內容寬度、行距，也可以加自己的 CSS。
- **螢光標記**：閱讀時選取一段文字，旁邊會出現「螢光標記」按鈕，按下去整份文件裡相同的文字（不分大小寫）都會套上亮黃底，並告訴你標了幾處；選取或點一下已標記的文字可以「取消標記」。只在畫面上，不會改檔案，重新整理或關掉分頁就消失；編輯模式的預覽重畫時會保留。
- **側邊欄「大綱 / 檔案」**：大綱可跳到標題；檔案分頁列出同資料夾的其他 Markdown 檔與子資料夾，點一下就切換；點資料夾名稱會開它的資料夾頁（按住 `Ctrl` 開在新分頁），點前面的 `▸` 就地展開，最上面的資料夾名稱也能點，`↑` 到磁碟最上層就停。
- **資料夾檢視**：把整個資料夾拖進 Chrome 的一般分頁（不要拖到 `chrome://extensions`，那裡會被當成安裝擴充；或開 `file:///C:/docs/` 這類網址）。右邊是這個資料夾的檔案清單：打字篩選、`↑` `↓` 選擇、`Enter` 開啟；勾選「搜尋檔案內容」還能搜尋這個資料夾（含三層子資料夾）裡所有 Markdown 檔的內文。打開的資料夾就是一個專案：左邊是這個資料夾自己的樹狀目錄，不會出現旁邊不相干的資料夾；`▸` 可以就地展開子資料夾。在右邊或左邊點資料夾，右邊顯示它，左邊的樹會展開到它並標出來；左邊最上面的「上一層資料夾」讓右邊往上一層，到專案的最上層為止，點左欄標題回到專案最上層。要看專案外面，點上方路徑裡專案以上的資料夾，它就成為新的專案。從 Markdown 檔側邊欄「檔案」打開的資料夾，以「檔案」最上面那個資料夾為專案。專案記在網址後面（例如 `#root=../`），重新整理也不會跑掉。想要以前的樣子（左邊是上一層、可以一直往上），到設定頁「其他」打開「全域資料夾瀏覽」。左欄上方的 `«` 可以把左欄收起來，讓右邊更寬（會記住），`»` 再打開。點檔案（Markdown、`.txt`、CSV、Excel、`.mmd`、圖片、PDF）會在右邊顯示，不用離開這一頁；文件裡的連結一樣會開分割畫面，網站連結開在新分頁；右上角的 ✕「關閉」或按 `Esc` 回到檔案清單（開著分割畫面時，`Esc` 先關分割畫面）。瀏覽器的上一頁、下一頁會一步一步回去。按住 `Ctrl` 點檔案會開在新分頁。
- **`.txt` 檔**：直接開 `.txt` 也會用 Markdown 排版，有大綱、側邊欄和編輯模式；原本的換行會保留，`<...>` 和引號照原樣顯示，不會被當成 HTML 或換成彎引號。
- **編輯模式**：`Alt+Shift+E` 開啟左右分割的編輯器，右邊即時預覽；`Ctrl+S` 存檔（第一次會跳出「另存新檔」，選同一個檔案覆蓋）。上方有格式工具列（粗體、刪除線、螢光筆、文字顏色、清單、表格等，`Ctrl+B` / `Ctrl+I` / `Ctrl+K`），選取文字再按按鈕就會套用，不用自己寫 Markdown。文字顏色是一小段 HTML（`<span style="color:…">`），AnyRead 和 VS Code 預覽看得到，GitHub 不顯示顏色；螢光筆（`==文字==`）在 GitHub 上也不顯示；貼上圖片時會請你把圖檔存在文件旁邊，並自動插入圖片語法。
- **插件與參數設定**：Emoji、上下標、目錄 TOC、數學公式 KaTeX（`$…$`、`$$…$$`，以及 GitHub 的 ` ```math ` 區塊和 `` $`…`$ ``）、Mermaid、腳註、任務列表、提示框、表格擴展、元數據 frontmatter 等，可個別開關，並用 ⚙ 以 JSON 調整參數；也能一鍵全開 / 全關。
- **設定檔**：設定頁最下方可以「把設定存成檔案」（JSON），換電腦時再「從檔案還原」。檔案裡只有設定（主題、插件與參數、額外檔案類型、閱讀設定、自訂 CSS 等），不含最近開過的檔案；允許過的網站也不在裡面，要在新電腦上重新允許。還原時只採用認得、格式正確的項目，其他會列出並略過。
- **自動刷新**：檔案在其他編輯器存檔後，頁面自動更新。
- **最近開過的檔案**：工具列 popup 會列出最近開過的檔案（只存在本機，可在設定頁關閉）。
- **複製段落連結**：滑到標題上會出現 `#`，點一下就複製連到該段落的網址。
- **介面語言**：English、繁體中文、简体中文、日本語、한국어。
- **快速教學**：安裝後有歡迎頁，第一次開 Markdown 時有導覽，之後可從 popup 重看。

### 快捷鍵

| 快捷鍵                    | 功能                          |
| ------------------------- | ----------------------------- |
| `Alt+Shift+E`             | 開關編輯模式                  |
| `Ctrl+S` / `Ctrl+Shift+S` | 存檔 / 另存新檔（編輯模式中） |
| `Alt+Shift+B`             | 顯示 / 隱藏側邊欄             |
| `Alt+Shift+C`             | 內容置中                      |
| `Alt+Shift+R`             | 自動刷新                      |
| `Alt+Shift+T`             | 切換主題                      |
| `Esc`                     | 關閉右邊的分割畫面            |

### 網站存取

安裝後只會處理本機檔案，不會要求「讀取所有網站資料」的權限。要看網站上的 Markdown 檔時，有兩種開啟方式：

- **只開一個網站**：在該網站打開 Markdown 檔，點工具列的 AnyRead 圖示，選「在這個網站使用 AnyRead」。
- **所有網站**：到設定頁的「網站」開啟「所有網站上的 Markdown 檔」。

兩種都會由 Chrome 跳出確認視窗，之後可以在設定頁移除。

## 安裝

### 用打包好的 zip

1. 把 `anyread-<版本>.zip` 解壓縮到固定位置，例如 `D:\tools\anyread`（之後不要刪除或搬動）。
2. 到 `chrome://extensions`，打開右上角「開發人員模式」。
3. 按「載入未封裝項目」，選解壓縮出來、裡面有 `manifest.json` 的資料夾。
4. 安裝後會自動開啟歡迎頁，照著開啟「**允許存取檔案網址**」，本機的 `.md` 才會被渲染。

更新時解壓縮新版覆蓋原資料夾，再到 `chrome://extensions` 按「重新載入」↻ 即可，設定會保留。
zip 內附的 `安裝說明.txt` 有更完整的說明與常見問題。

### 從原始碼建置

需要 Node.js 16 以上。

```bash
# 安裝相依套件：照 pnpm-lock.yaml 鎖定的版本安裝，不會抓新版
npx pnpm@9 install --frozen-lockfile

# 建置到 extension/ 資料夾，之後用「載入未封裝項目」選 extension/
npx webpack --config ./build/webpack.prod.js

# 開發模式（存檔自動重建）
npx pnpm@9 run dev

# 跑單元測試
npx pnpm@9 test

# 跑瀏覽器測試（先建置；第一次會下載 Chrome for Testing，說明見 tests/e2e/README.md）
npx pnpm@9 test:e2e

# 產生 demo 資料夾（虛構的團隊手冊，每個功能一個例子）到 demo/，或指定位置
npx pnpm@9 demo

# 建置並打包成要分享的 zip：dist/anyread-<版本>.zip
npx pnpm@9 run pack:share

# 建置並打包成上架 Chrome 商店用的 zip：dist/anyread-<版本>-store.zip
npx pnpm@9 run pack:store
```

推送版本標籤（例如 `v1.1.0`，要跟 `package.json` 的版本一致）到 GitHub 時，[GitHub Actions](./.github/workflows/build.yml) 會自動跑測試、建置，並把兩個 zip 放到 Release。

上架商店要填的文字、權限說明和圖片都在 [store/listing.md](./store/listing.md)；隱私權政策在 [PRIVACY.md](./PRIVACY.md)。

### 版本號

AnyRead 有自己的版本號，從 1.0.0 起算，採 [語意化版本](https://semver.org/lang/zh-TW/)（主.次.修），不沿用原專案 md-reader 的 2.x 版號。

- 版本號只改 `package.json` 的 `version`；`pnpm run build`（`build:manifest`）會把它寫進 `src/manifest.json` 的 `version`。
- 擴充裡顯示的版本就是單純的 `version`（例如 `1.0.1`）。參考的上游版本記在 `package.json` 的 `upstreamVersion`，只做紀錄，合併新的上游版本時記得一起更新。來源標示放在 `LICENSE`、`THIRD_PARTY_NOTICES.txt`、manifest 的 `author` 和 README。
- 對照：1.0.0 = md-reader 2.12.12 + 資料夾樹、編輯模式、插件設定、資料夾檢視，以及相依套件升級（mermaid 11、markdown-it 15、KaTeX 0.18、Svelte 5）。在這之前的 2.13.0 就是同一份程式，只是改了版號。

出新版前，記得把 `package.json` 的 `version` 往上加，才分得出是哪一版。`pnpm run build` 會依序更新 manifest 的版本號、建置，並打包成 `dist/anyread-<版本>.zip`（跟 `pack:share` 的 zip 相同）。只跑 `pack:share` 不會更新 manifest，要先跑一次 `pnpm run build`（或 `pnpm run build:manifest`），zip 檔名才會是新版號。

### 發布

推上 `v` 開頭的 tag（例如 `v1.1.2`）時，GitHub Actions 會建置兩個 zip，並建立同名的 GitHub Release。

- Release 的說明取自 `release-notes/<tag>.md`（例如 `release-notes/v1.1.2.md`），請在打 tag 之前寫好並 commit。寫法可以參考 [release-notes/v1.1.1.md](./release-notes/v1.1.1.md)：「新增」「修正」「下載」，後面附英文。
- 沒有這個檔案時，會改用 GitHub 自動產生的說明；那份說明只會列出合併過的 pull request，通常不完整。
- tag 必須和 `package.json` 的版本相同，否則建置會失敗。

## 專案結構

| 路徑                        | 內容                                                  |
| --------------------------- | ----------------------------------------------------- |
| `src/main.ts`               | Markdown 頁面的主程式（渲染、側邊欄、按鈕、自動刷新） |
| `src/core/markdown.ts`      | markdown-it 設定、插件與參數、frontmatter             |
| `src/core/files.ts`         | 側邊欄「檔案」分頁的資料夾樹                          |
| `src/dir-frame.ts`          | 讀取 Chrome 的 `file://` 資料夾列表；資料夾檢視頁     |
| `src/core/editor.ts`        | 編輯模式與存檔                                        |
| `src/core/preview.ts`       | 連結的 Markdown 檔在右半邊開啟                        |
| `src/core/table.ts`         | CSV / TSV 解析、編碼判斷                              |
| `src/core/settings-file.ts` | 設定檔的匯出、匯入檢查                                |
| `src/core/xlsx.ts`          | 讀取 Excel `.xlsx`（不需套件）                        |
| `src/core/zip.ts`           | 讀取 zip（Office 檔），用瀏覽器內建的解壓縮           |
| `src/core/office.ts`        | 讀取 Word `.docx`、PowerPoint `.pptx` 的內容          |
| `src/core/office-view.ts`   | 顯示 Word / PowerPoint 的內容                         |
| `src/table/`                | 表格頁：CSV、Excel、Word、PowerPoint（含下載）        |
| `src/core/export.ts`        | 匯出 PDF / HTML                                       |
| `src/core/web-access.ts`    | 網站存取權限（使用者自己開啟）                        |
| `tests/`                    | 單元測試（`pnpm test`）                               |
| `src/core/tour.ts`          | 第一次開啟時的導覽                                    |
| `src/core/runtime.ts`       | 擴充更新後，已開分頁的斷線處理                        |
| `src/options/`              | 進階設定頁、歡迎頁                                    |
| `src/popup/`                | 工具列 popup                                          |
| `scripts/pack-share.mjs`    | 打包分享用 zip                                        |
| `share/安裝說明.txt`        | 放進 zip 的中文安裝說明                               |

## 隱私

- 不收集、不上傳任何資料；沒有分析、追蹤或帳號系統。
- 安裝後沒有任何網站的存取權；只有你自己開啟的網站才會處理。
- 唯一的網路請求是：重新讀取你正在看的那個 Markdown 網址（自動刷新用）、讀取你點的連結所指向的同網站檔案（Markdown、CSV、Excel、Word、PowerPoint、文字檔、Mermaid 圖，右側預覽和表格頁用），以及文件裡引用的遠端圖片 / 連結（由瀏覽器直接載入）。
- 「最近開過的檔案」清單只存在你的電腦上，可以清除或關閉。
- 「設定檔」只存在你選的位置，裡面只有設定，不含最近開過的檔案。
- 本機檔案只在瀏覽器裡渲染。資料夾列表是讀取 Chrome 內建的 `file://` 列表頁，結果只傳回同一個分頁。

## 授權與致謝

本專案修改自 [md-reader](https://github.com/md-reader/md-reader) 2.x 的開源版本（Copyright (c) 2018-present Bener），依 MIT License 發布，條款見 [LICENSE](./LICENSE)。

打包進 extension 的第三方套件（markdown-it、mermaid、KaTeX、Shiki、Graphviz 等）各有自己的授權，全部是 MIT、ISC、BSD 這類寬鬆授權（Graphviz 是 EPL-1.0，DOMPurify 是 MPL-2.0 或 Apache-2.0 二選一）。建置時會自動收集它們的版權與授權全文，輸出成 `extension/THIRD_PARTY_NOTICES.txt`，隨 extension 一起發布。

- 收集邏輯在 [build/third-party-notices.js](./build/third-party-notices.js)：掃描實際打包進去的 `node_modules` 模組，不必手動維護清單。
- 套件內沒附授權檔、但編譯進去的程式（例如 `@viz-js/viz` 裡的 Graphviz 和 Expat），在 [build/notices-supplements.js](./build/notices-supplements.js) 手動補上；升級 viz-js 時記得檢查。
- 新增相依套件時，只用寬鬆授權（MIT、ISC、BSD、Apache-2.0）；不要加入 GPL、LGPL、AGPL 的套件。

本專案為獨立維護的修改版，與原作者無關；相關問題請勿回報給原專案。
