# 3D 活動地圖

宜蘭縣科技競賽暨數位學習親子嘉年華的 3D 校園地圖。純靜態網頁，不需要建置步驟。

## 在自己電腦上看

```
python3 -m http.server 8000
```

瀏覽器開啟 http://localhost:8000

## 檔案

| 檔案 | 內容 |
| --- | --- |
| `data.js` | 攤位名稱與位置、活動時間、3F 課程與講師、建築與地點位置。改資料只需要改這個檔案 |
| `world.js` | 3D 建築、吉祥物、校園與德育樓 1F |
| `app.js` | 走動、帶路、面板、平面地圖 |
| `index.html`、`style.css` | 頁面與樣式 |
| `photos/` | 3F 課程講師照片。用同檔名的正方形圖取代即可換成高畫質版（`a1` 是教室 A 第一時段） |
| `lib/three.min.js` | three.js r160（MIT 授權） |

## 直接開到某個攤位或建築

網址後面加上 `#booth-12`（攤位編號）或 `#deyu`（德育樓）等代號，按「出發」後就會顯示該處，可以做成 QR code。

代號：`deyu` 德育樓、`f3` 德育樓 3F 課程、`room-a`～`room-e` 各教室、`talk` 專題演講、`xinqun` 新群育樓、`leyue` 樂閱館、`ziqiang` 自強館、`parking` 停車區、`gate` 學校大門、`entrance` 西側入口。

## GPS 定位

「我的位置」需要 https 網址與使用者授權。位置只在使用者的手機上計算，不會傳送或儲存。座標校準參考 © OpenStreetMap contributors。
