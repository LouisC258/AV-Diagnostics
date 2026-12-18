# AV 硬體綜合診斷平台 (Pro T&C Diagnostics Suite v3)

專為 AV 系統工程師與現場驗收（Testing & Commissioning, T&C）打造嘅**零外網依賴**一站式瀏覽器診斷平台。開發採用模組化架構，並支援一鍵打包成完全離線可用嘅單一 HTML 檔案（`dist/AV-Diagnostics.html`），帶落機房／獨立 AV VLAN 雙擊即用。

---

## 核心功能一覽

| 模組 | 專業工程測試功能 |
| --- | --- |
| **1. 音頻與聲學** | 輸出主電平保護（`-40` 至 `0 dBFS`）、左右聲道定位、粉紅噪音／400Hz 極性相位測試、粉紅／白噪音、20Hz–20kHz Log Sweep、對數刻度定頻發生器、**1/3-Octave 對數 RTA + Peak Hold + 嘯叫主頻率定位 + 時域 RMS dBFS**、補聲喇叭 Delay 計算機 |
| **2. 視訊與 PTZ** | USB 鏡頭 / HDMI Capture Card 即時預覽（無麥克風自動降級純視訊）、水平鏡像切換、PTZ 九宮格與講者 Headroom 輔助線、半透明殘影對比（Ghost Freeze）、即時收音電平條 |
| **3. 顯示器與 LED** | UFO 殘影、8 色壞點檢測（方向鍵／自動輪播）、**16/32 分格灰階與色彩參考**、PLUGE 黑白階、95%/90% Safe Area 對齊網格、Chroma 4:4:4 抽樣測試、LED 拼接細網格、**LED Wall 箱體 Mapping 圖生成器（Novastar / Brompton）**、投影 Throw Distance & LED 觀看距離計算機 |
| **4. 網絡與 AVoIP** | WAN RTT 延遲測試、AVoIP & Dante 總頻寬驗算、PoE / PoE+ / PoE++ Switch 功率預算、**內網 IP 區段存活探測（支援 `192.168.1.10-25` 與自訂 Port）** |
| **5. 觸控與鍵鼠** | IFP 全螢幕四邊＋對稱雙對角 X 型死角檢測與多點觸控追蹤、USB 滑鼠回報率（Hz）、鍵盤 N-Key Rollover |
| **6. 導播工具** | **升級版 Lip-Sync 刻度與幀計數器（25/30/50/60fps）** 同步 50ms 閃光＋1kHz 脈衝、全螢幕 SMPTE 彩條＋`-20dBFS` 1kHz 基準音、控台大時鐘 |
| **7. EDID 與頻寬** | 多螢幕 Virtual EDID 掃描、HDMI / DP 基頻視訊頻寬計算機（含 TMDS 8b/10b 與 HDMI 2.1 FRL 開銷） |
| **8. 中控調試** | **Web Serial RS-232 調試器**（ASCII/HEX 雙向收發、時間戳記、Data/Parity/Stop Bits、Epson/Extron/WyreStorm/Sony/VISCA 指令庫、自訂 Macros）；**HTTP REST API 測試器**（Bearer/Basic/自訂 JSON Headers 與常見 AV 設備範本） |
| **驗收與報告** | **IndexedDB 多張相片存證**（支援即場拍照＋相簿上載＋文字說明）、LocalStorage 自動防呆存檔、JSON 備份還原、高解析度雙向手寫簽名 PDF 驗收報告 |

---

## 專案目錄結構

```text
AV-Diagnostics/
├── index.html              # GitHub Pages / PWA 入口（由 npm run build 自動生成，零 CDN）
├── manifest.json           # PWA 設定檔
├── sw.js                   # Service Worker 離線快取
├── assets/
│   └── icon.svg            # 應用程式圖示
├── dist/
│   └── AV-Diagnostics.html # 一鍵打包的單一離線 HTML 檔（雙擊即用，零外部依賴）
├── scripts/
│   └── build.mjs           # 本地編譯 Tailwind CSS + 內嵌 Lucide SVG + esbuild 打包腳本
└── src/
    ├── index.html          # HTML 模板
    ├── styles.css          # Tailwind v4 樣式與測試圖案 CSS
    └── js/
        ├── main.js         # 應用入口與全域快捷鍵/全螢幕協調
        ├── state.js        # 狀態管理、驗收面板、多圖上載與 JSON 備份
        ├── storage.js      # IndexedDB 相片持久化與圖片壓縮
        ├── icons.js        # 離線內嵌 SVG Icon 渲染器
        ├── audio.js        # 音頻發生器、1/3-Octave 對數 RTA 與 Delay 計算
        ├── camera.js       # 攝像頭與 PTZ 輔助工具
        ├── display.js      # 顯示器校準與 LED Wall Mapping 圖生成器
        ├── network.js      # Ping、AVoIP/PoE 驗算與 IP 區段掃描
        ├── io.js           # IFP 觸控矩陣與鍵鼠測試
        ├── broadcast.js    # Lip-Sync 刻度、SMPTE 與控台時鐘
        ├── edid.js         # Virtual EDID 與 TMDS/FRL 頻寬計算
        ├── control.js      # Web Serial RS-232 與 HTTP REST API 調試器
        └── report.js       # 高 DPI 手寫簽名板與 PDF 報告匯出
```

---

## 開發與一鍵離線打包

```bash
# 安裝開發編譯工具 (Tailwind CSS CLI, esbuild, lucide-static)
npm install

# 一鍵編譯並打包成單一離線檔 dist/AV-Diagnostics.html 與根目錄 index.html
npm run build

# 開發監聽模式（修改 src/ 自動重新打包）
npm run dev
```

---

## 瀏覽器支援與現場注意事項

- **建議瀏覽器**：桌面版 **Google Chrome / Microsoft Edge**（完整支援 Web Serial API 及 Window Management API）。
- **完全離線使用**：直接複製 `dist/AV-Diagnostics.html` 到任何電腦雙擊打開即可運行，無需外網或本機伺服器。
- **GitHub Pages (HTTPS) 提醒**：在 HTTPS 網頁上，瀏覽器會因 Mixed Content 限制封鎖對內網 `http://192.168.x.x` 設備的 HTTP 探測或 API 請求；進行內網 LAN 掃描或 HTTP API 測試時，建議直接於本機打開離線檔 `dist/AV-Diagnostics.html`。

---

Developed by **Louis CHU**
