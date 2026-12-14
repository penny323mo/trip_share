# 旅程夾數 trip_share

一頁式網頁 app，幫幾家人去旅行夾數，特別處理「兩邊人數唔對等」同「有人要大家共同分擔」嘅情況。

例子：我、家姐、外甥女、媽媽去旅行
- 「我」一家：我
- 「家姐」一家：家姐、外甥女
- 媽媽：共同分擔，兩家各 50%

## 點計
1. 每筆支出按「份數」分俾有份嘅人（預設每人 1 份，細路可以填 0.5）。
2. 每個人嘅消費，按佢屬於邊家（或共同分擔比例）計落嗰家度。
3. 邊個俾錢，嗰筆錢就計入佢屬於嗰家（媽媽俾錢就按比例計返兩家）。
4. 每家「已俾 − 應付」得出差額，最後列出要點找數。

## 用法
直接用瀏覽器打開 `index.html`，或者開 GitHub Pages。資料儲喺瀏覽器 localStorage；
可以喺「設定」複製分享連結、匯出／匯入 JSON。支援外幣（自己填匯率）。

## GitHub Pages
Settings → Pages → Source 揀「Deploy from a branch」，Branch 揀 `claude/nice-brown-qpxm2m`、資料夾 `/ (root)`，Save。
網址：https://penny323mo.github.io/trip_share/
