// 行法：node tests/app.test.js  （要有 playwright；可以加關鍵字淨係行某啲測試）
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), only = process.argv[2] || '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const down = { on: false };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, q.url.split('?')[0].replace(/\/$/, '/index.html'));
  if (down.on) { r.statusCode = 500; return r.end('boom'); }
  try { const b = fs.readFileSync(f); r.setHeader('content-type', TYPES[path.extname(f)] || 'text/plain'); r.end(b); } catch { r.statusCode = 404; r.end(); }
});
const eq = assert.deepStrictEqual, ok = assert.ok;
const T = () => ({ id: 't1', name: '東京', created: '2026-12-01', base: 'HKD', currencies: [{ code: 'JPY', rate: 0.05 }],
  groups: [{ id: 'a', name: '我' }, { id: 'b', name: '家姐' }],
  people: [{ id: 'p1', name: '我', weight: 1, alloc: { a: 1 } }, { id: 'p2', name: '家姐', weight: 1, alloc: { b: 1 } }, { id: 'p3', name: '外甥女', weight: 1, alloc: { b: 1 } }, { id: 'p4', name: '媽媽', weight: 1, alloc: { a: .5, b: .5 } }],
  expenses: [{ id: 'e1', cat: '機票', desc: 'x', amount: 4000, currency: 'HKD', paidBy: 'a', date: '2026-12-01', shares: null }, { id: 'e2', cat: '酒店', desc: 'y', amount: 6000, currency: 'HKD', paidBy: 'b', date: '2026-12-01', shares: null }] });
const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const N = (...s) => [{ s: 'home' }, { s: 'trip', id: 't1' }, ...s.map(x => ({ s: x, id: 't1' }))];
const HOME = [{ s: 'home' }];
const mock = () => { const { expenses, ...c } = T(), o = { 'trips/t1': { lastPaid: 'a', ...c } }; expenses.forEach(e => o['trips/t1/expenses/' + e.id] = e);
  return `window.__store=${JSON.stringify(o)};window.__fail=false;window.__w=[];const L=[];const snap=c=>({metadata:{},docs:Object.keys(__store).filter(k=>k.startsWith(c+'/')&&!k.slice(c.length+1).includes('/')).map(k=>({id:k,data:()=>__store[k]}))});window.__fire=()=>L.forEach(([c,f])=>f(snap(c)));
  window.claude={use:async()=>({doc:k=>({set:async v=>{if(__fail)throw Error('net');__store[k]=Object.fromEntries(Object.entries(v).sort());__w.push(k);setTimeout(__fire,10)},delete:async()=>{if(__fail)throw Error('net');delete __store[k];setTimeout(__fire,10)}}),collection:c=>({onSnapshot:f=>{L.push([c,f]);setTimeout(()=>f(snap(c)),20)}})})};`; };
const tests = [], test = (name, fn, opt = {}) => tests.push({ name, fn, opt });
const W = (p, ms = 520) => p.waitForTimeout(ms);
const tot = p => p.innerText('.bal .v'), pill = p => p.innerText('.pill .v'), rows = p => p.locator('.tl .sw').count();
const back = async p => { await p.locator('.screen').last().locator('[data-a=back]').click(); await W(p); };
const add = async (p, amt) => { await p.click('.plus'); await W(p); await p.fill('#eAmt', amt); await p.click('.sh .cta'); await W(p); };
const yes = p => p.click('#alYes'), no = p => p.click('#alNo'), dlg = p => p.locator('#al.on').count();
const swipe = async (p, sel, dx, end = 'touchEnd') => { const c = await p.context().newCDPSession(p), b = await p.locator(sel).first().boundingBox(), y = b.y + b.height / 2, x = b.x + b.width - 30;
  const t = (type, X) => c.send('Input.dispatchTouchEvent', { type, touchPoints: X === undefined ? [] : [{ x: X, y }] });
  await t('touchStart', x); for (let i = 1; i <= 6; i++) await t('touchMove', x + dx * i / 6); await t(end); await W(p); };

test('計數：基本例子', async p => { eq(await tot(p), 'HKD10,000.00'); eq(await pill(p), '家姐 要俾 我 HKD 250.00'); });
test('計數：外幣', async p => { await p.click('.plus'); await W(p); await p.selectOption('#eCur', 'JPY'); await p.locator('[data-paid=a]').click(); await p.fill('#eAmt', '10,000'); await p.click('.sh .cta'); await W(p); eq(await pill(p), '家姐 要俾 我 HKD 562.50'); });
test('換結算貨幣會換算', async (p, st) => { await p.fill('#sBase', 'twd'); await p.locator('#sBase').blur(); await p.fill('#alExtra input', '4'); await yes(p); await W(p, 200); await back(p);
  eq(await tot(p), 'TWD40,000.00'); eq(await pill(p), '家姐 要俾 我 TWD 1,000.00'); eq((await st()).t1.currencies, [{ code: 'JPY', rate: 0.2 }, { code: 'HKD', rate: 4 }]); }, { nav: N('settings') });
test('換結算貨幣：取消就唔變', async (p, st) => { await p.fill('#sBase', 'TWD'); await p.locator('#sBase').blur(); await no(p); await W(p, 200); eq(await p.inputValue('#sBase'), 'HKD'); eq((await st()).t1.base, 'HKD'); }, { nav: N('settings') });
test('換去已有匯率嘅貨幣再換返，數目一樣', async p => { for (const c of ['JPY', 'HKD']) { await p.fill('#sBase', c); await p.locator('#sBase').blur(); await W(p, 250); } await back(p); eq(await pill(p), '家姐 要俾 我 HKD 250.00'); }, { nav: N('settings') });
test('外幣冇匯率唔俾加', async p => { await p.click('.plus'); await W(p); await p.fill('#eAmt', '100'); await p.selectOption('#eCur', '__add'); await p.fill('#alExtra input', 'USD'); await yes(p); await W(p, 100); await no(p); await W(p, 100); eq(await p.inputValue('#eCur'), 'HKD'); eq(await p.inputValue('#eAmt'), '100'); });
test('匯率接受逗號小數，參考價自動填', async (p, st) => { await p.click('[data-a=addCur]'); await p.fill('#alExtra input', 'usd'); await yes(p); await W(p, 300); eq(await p.inputValue('#alExtra input'), '7.8'); await p.fill('#alExtra input', '7,75'); await yes(p); await W(p, 200); eq((await st()).t1.currencies[1], { code: 'USD', rate: 7.75 }); }, { nav: N('settings') });
test('更新最新匯率', async (p, st) => { await p.click('[data-a=liveRates]'); await W(p, 300); await yes(p); await W(p, 200); eq((await st()).t1.currencies[0].rate, 7.8); }, { nav: N('settings') });
{ const t = T(); t.currencies = []; t.expenses[0].currency = 'JPY'; test('舊資料冇匯率會警告', async p => { ok((await p.innerText('.warn')).includes('JPY')); ok(!(await pill(p)).includes('打和')); }, { trip: t }); }
test('貨幣代號唔可以重複／留空', async (p, st) => { for (const v of ['HKD', '']) { await p.fill('[data-cc]', v); await p.locator('[data-cc]').blur(); } eq(await p.inputValue('[data-cc]'), 'JPY'); await p.fill('[data-cr]', '0'); await p.locator('[data-cr]').blur(); eq((await st()).t1.currencies[0], { code: 'JPY', rate: 0.05 }); }, { nav: N('settings') });
test('建立行程：未填名唔會靜靜消失', async (p, st) => { await p.click('[data-a=new]'); await W(p); await p.fill('#tName', 'Q'); await p.click('.cta[data-a=step2]'); await W(p, 350);
  await p.locator('[data-gn]').nth(0).fill('我'); await p.locator('[data-gn]').nth(1).fill('家姐'); await p.click('[data-a=addShared]'); await p.click('.cta[data-a=create]'); ok((await p.innerText('#toast')).includes('未填名')); eq(await p.locator('.sl').count(), 1);
  await p.locator('[data-pn]').last().fill('媽媽'); await p.click('.cta[data-a=create]'); await W(p); const t = Object.values(await st()).find(t => t.name === 'Q'); eq(t.people.map(x => x.name), ['我', '家姐', '媽媽']); eq(t.groups.length, 2); }, { nav: HOME });
test('加組員要有名；清空名會還原', async (p, st) => { await p.locator('[data-addm]').first().click(); await no(p); eq((await st()).t1.people.length, 4); await p.locator('[data-addm]').first().click(); await p.fill('#alExtra input', '阿B'); await p.keyboard.press('Enter'); await W(p, 200); eq((await st()).t1.people[4].name, '阿B'); const i = p.locator('[data-pn=p1]'); await i.fill(''); await i.blur(); eq(await i.inputValue(), '我'); }, { nav: N('people') });
{ const t = T(); t.groups.push({ id: 'c', name: '友' }); t.people.push({ id: 'p5', name: '友', weight: 1, alloc: { c: 1 } }); t.expenses.push({ id: 'e3', cat: '食飯', amount: 500, currency: 'HKD', paidBy: 'a', date: '2026-12-02', shares: { p5: 1 } });
  test('刪組唔會令消費消失', async (p, st) => { await p.click('[data-delg=c]'); eq(await dlg(p), 0); eq((await st()).t1.groups.length, 3); await back(p); eq(await tot(p), 'HKD10,500.00'); }, { trip: t, nav: N('people') }); }
test('唔可以刪晒所有人', async (p, st) => { for (let i = 0; i < 3; i++) { await p.locator('[data-delp]').first().click(); await yes(p); await W(p, 120); } await p.locator('[data-delp]').first().click(); eq(await dlg(p), 0); eq((await st()).t1.people.length, 1); }, { nav: N('people') });
test('三組 % 唔係 100 有提示', async p => { await p.click('[data-a=addG]'); await p.fill('#alExtra input', '友'); await yes(p); await W(p, 200); await p.locator('[data-al]').nth(2).fill('50'); ok((await p.innerText('[data-sum=p4]')).includes('150%')); await p.locator('[data-al]').nth(2).fill('0'); eq(await p.innerText('[data-sum=p4]'), ''); }, { nav: N('people') });
test('刪除、復原，過時唔可以再撳', async p => { await p.click('[data-eid=e1]'); await W(p); await p.click('[data-a=delExp]'); await W(p); eq(await rows(p), 1); const b = await p.locator('#toast button').boundingBox(); await p.click('#toast button'); await W(p, 200); eq(await rows(p), 2);
  await p.click('[data-eid=e1]'); await W(p); await p.click('[data-a=delExp]'); await W(p, 5400); await p.touchscreen.tap(b.x + 20, b.y + 12); await W(p, 200); eq(await rows(p), 1); });
test('左掃刪除／中斷會收返', async p => { await swipe(p, '.sw', -80, 'touchCancel'); eq(await p.locator('.sw .row').first().evaluate(e => e.style.transform), ''); await swipe(p, '.sw', -70); eq(await p.locator('.row.open').count(), 1); await p.locator('.sw.on .swdel').click(); await W(p); eq(await rows(p), 1); await swipe(p, '.sw', -320); eq(await rows(p), 0); });
test('找數紀錄可以左掃同復原', async p => { await p.click('[data-markpay]'); await yes(p); await W(p, 200); ok((await p.innerText('.hero')).includes('打和')); await swipe(p, '.sw', -320); ok((await p.innerText('.hero')).includes('250.00')); await p.click('#toast button'); await W(p, 200); ok((await p.innerText('.hero')).includes('打和')); }, { nav: N('settle') });
test('未儲存會先問', async p => { await p.click('.plus'); await W(p); await p.fill('#eAmt', '888'); await p.evaluate(() => history.back()); await W(p, 300); eq(await dlg(p), 1); await no(p); eq(await p.inputValue('#eAmt'), '888'); await p.click('.sh [data-a=back]'); await yes(p); await W(p); eq(await p.locator('.sl').count(), 0); await back(p); eq(await p.innerText('.screen .lt'), '旅程'); });
for (const d of ['iPhone SE', 'iPhone 13 Mini', 'iPhone 15 Pro Max']) test('手勢：左邊撥返、向下撥收起、重開記得位置・' + d, async p => {
  const c = await p.context().newCDPSession(p), drag = async (x, y, dx, dy) => { const t = (type, i) => c.send('Input.dispatchTouchEvent', { type, touchPoints: i === undefined ? [] : [{ x: x + dx * i / 8, y: y + dy * i / 8 }] }); await t('touchStart', 0); for (let i = 1; i <= 8; i++) await t('touchMove', i); await t('touchEnd'); await W(p, 700); };
  await p.click('.pill'); await W(p); await drag(5, 300, 260, 0); eq(await p.innerText('.screen .lt'), '東京');
  await p.click('.plus'); await W(p); await drag(180, 30, 0, 350); eq(await p.locator('.sl').count(), 0);
  await p.click('.plus'); await W(p); await p.fill('#eAmt', '9'); await drag(180, 30, 0, 350); eq(await dlg(p), 1); await no(p); eq(await p.inputValue('#eAmt'), '9'); eq(await p.evaluate(() => getComputedStyle(document.querySelector('.sh')).transform), 'none');
  await p.reload(); await W(p); eq(await p.innerText('.screen .lt'), '東京'); await back(p); eq(await p.innerText('.screen .lt'), '旅程'); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }, { dev: d });
test('冇填嘢就直接收', async p => { await p.click('.plus'); await W(p); await p.click('.sh [data-a=back]'); await W(p, 700); eq(await p.locator('.sl').count(), 0); eq(await dlg(p), 0); });
test('對話框開緊返回＝取消', async (p, st) => { await p.click('[data-a=delTrip]'); await p.evaluate(() => history.back()); await W(p); eq(await dlg(p), 0); eq(await p.innerText('.screen .lt'), '設定'); await back(p); eq(await p.innerText('.screen .lt'), '東京'); ok((await st()).t1); }, { nav: N('settings') });
test('前進之後返回正常', async p => { await p.click('.pill'); await W(p); await back(p); await p.evaluate(() => history.forward()); await W(p); await back(p); eq(await p.innerText('.screen .lt'), '旅程'); });
test('連撳兩下儲存只加一筆', async p => { await p.click('.plus'); await W(p); await p.fill('#eAmt', '5'); await p.evaluate(() => { const x = document.querySelector('.sh .cta'); x.click(); x.click(); }); await W(p); eq(await rows(p), 3); });
test('兩個分頁唔會互相覆蓋', async (p, st, ctx) => { const q = await ctx.newPage(); await q.goto(p.url()); await W(q); await add(p, '11'); await add(q, '22'); await add(p, '33'); eq((await st()).t1.expenses.map(e => e.amount), [4000, 6000, 11, 22, 33]); });
test('分享連結：壓縮、貼上、合併', async (p, st, ctx) => { await W(p, 200); await p.click('[data-a=share]'); const url = await p.evaluate(() => window.__clip); ok(url.includes('#z='), url); ok(url.length < 1200, 'len ' + url.length);
  const c2 = await ctx.browser().newContext({ ...devices['iPhone 15'], serviceWorkers: 'block' }), q = await c2.newPage(); await q.goto(url); await W(q, 700); eq(await pill(q), '家姐 要俾 我 HKD 250.00'); await add(q, '77'); await q.click('[data-eid=e1]'); await W(q); await q.click('[data-a=delExp]'); await W(q);
  const raw = await q.evaluate(() => JSON.stringify(Object.values(JSON.parse(localStorage.trip_share_v3).trips)[0])); await c2.close();
  await back(p); await add(p, '55'); await back(p); await p.click('[data-a=paste]'); await p.fill('#alExtra textarea', raw); await yes(p); await W(p, 200); await yes(p); await W(p); eq((await st()).t1.expenses.map(e => e.amount).sort(), [55, 6000, 77]); }, { nav: N('settings') });
test('已開緊嘅分頁貼連結有反應', async (p, st) => { const t = T(); t.id = 't2'; await p.evaluate(h => { location.hash = h; }, '#d=' + enc(t)); await W(p, 700); eq(Object.keys(await st()), ['t1', 't2']); ok(!p.url().includes('#')); await back(p); eq(await p.innerText('.screen .lt'), '旅程'); });
test('備份檔匯入', async (p, st) => { const t = T(); t.id = 't3'; const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-a=pickFile]')]); await fc.setFiles({ name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(t)) }); await W(p, 600); ok((await st()).t3); }, { nav: HOME });
for (const [k, m] of [['空組', t => { t.groups = []; }], ['日期係數字', t => { t.expenses[0].date = 20261201; }], ['人係 null', t => { t.people.push(null); }], ['怪 id', t => { t.expenses[0].id = '__proto__'; t.people[0].id = 'constructor'; }]])
  test('壞連結唔會搞死個 app：' + k, async p => { const t = T(); t.id = 'bad'; m(t); await p.goto('about:blank'); await p.goto(p.base + '#d=' + enc(t)); await W(p); await p.reload(); await W(p); ok((await p.innerText('#app')).length > 20); });
test('惡意連結行唔到程式', async p => { const t = T(), x = '"><img src=x onerror="window.PWN=1">'; t.id = 'evil'; t.name = t.base = x; t.people[0].weight = t.people[1].name = t.groups[0].name = x; t.currencies = [{ code: x, rate: x }]; Object.assign(t.expenses[0], { amount: x, desc: x, cat: x, currency: x, shares: { p1: x } }); await p.goto('about:blank'); await p.goto(p.base + '#d=' + enc(t)); await W(p);
  await p.locator('[data-eid]').first().click(); await W(p); await p.click('.sh [data-a=back]'); await W(p); await p.click('.pill'); await W(p); await back(p); await p.click('[data-a=settings]'); await W(p); await p.click('[data-a=people]'); await W(p); eq(await p.evaluate(() => window.PWN), undefined); });
test('搜尋、篩選、由結果修改', async p => {
  await add(p, '88.5'); await p.click('[data-a=find]'); await W(p); const n = () => p.locator('#hits .sw').count(); eq(await n(), 3);
  await p.fill('#fq', '88.5'); eq(await n(), 1); await p.fill('#fq', '"><b'); ok((await p.innerText('#hits')).includes('搵唔到')); await p.fill('#fq', ''); await p.locator('[data-fk=by]').nth(2).click(); eq(await n(), 1); ok((await p.innerText('#hits .bal')).includes('6,000.00'));
  await p.locator('[data-fk=cat]').nth(1).click(); eq(await n(), 0); await p.locator('[data-fk=by]').nth(0).click(); eq(await n(), 2);
  await p.click('#hits [data-eid=e1]'); await W(p); await p.fill('#eAmt', '1000'); await p.click('.sh .cta'); await W(p); ok((await p.innerText('#hits .bal')).includes('1,088.50')); await swipe(p, '#hits .sw', -320); eq(await n(), 1);
  await p.reload(); await W(p); eq(await p.innerText('.screen .lt'), '搜尋'); await back(p); eq(await p.innerText('.screen .lt'), '東京'); });
test('結算類別撳入去睇明細', async p => { await p.click('[data-findcat=酒店]'); await W(p); eq(await p.locator('#hits .sw').count(), 1); await back(p); eq(await p.innerText('.screen .lt'), '結算'); }, { nav: N('settle') });
test('同一日後加嘅排先，修改唔會郁位', async p => { for (const a of ['1', '2', '3']) await add(p, a); const o = () => p.locator('.tl .sw .r').evaluateAll(x => x.slice(0, 3).map(y => y.innerText)); eq(await o(), ['HKD 3.00', 'HKD 2.00', 'HKD 1.00']); await p.locator('[data-eid]').nth(1).click(); await W(p); await p.fill('#eAmt', '22'); await p.click('.sh .cta'); await W(p); eq(await o(), ['HKD 3.00', 'HKD 22.00', 'HKD 1.00']); });
test('改完名即刻分享都係短連結', async p => { await p.fill('#sName', '新名'); await p.click('[data-a=share]'); await W(p, 200); ok((await p.evaluate(() => window.__clip)).includes('#z=')); }, { nav: N('settings') });
test('封面：跟行程名自動揀、可以改、會記住', async (p, st) => {
  const tint = () => p.evaluate(() => getComputedStyle(document.querySelector('.screen:last-child')).getPropertyValue('--tl').trim());
  eq(await p.locator('.covs .on').getAttribute('data-cover'), 'fuji'); const a = await tint(); await p.click('[data-cover=sea]'); eq((await st()).t1.cover, 'sea'); ok(await tint() !== a); await p.reload(); await W(p); eq(await p.locator('.covs .on').getAttribute('data-cover'), 'sea'); await back(p); ok(await p.locator('.cov .art').evaluate(i => i.src.endsWith('covers/sea.jpg') && i.naturalWidth > 1000));
  await back(p); await p.click('[data-a=new]'); await W(p); await p.fill('#tName', '首爾'); eq(await p.locator('.sh .covs .on').getAttribute('data-cover'), 'city'); }, { nav: N('settings') });
test('自己嘅相做封面：會記住、唔會跟連結走、刪行程會清', async (p, st) => {
  const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const g = c.getContext('2d'); g.fillStyle = '#d08030'; g.fillRect(0, 0, 3000, 2000); return c.toDataURL('image/png').split(',')[1]; });
  const pick = async (buffer, name) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.screen:last-child [data-a=photo]')]); await fc.setFiles({ name, mimeType: 'image/png', buffer }); await W(p, 700); };
  await pick(Buffer.from('nope'), 'x.png'); ok((await p.innerText('#toast')).includes('開唔到')); ok(!(await st()).t1.cover);
  await pick(Buffer.from(png, 'base64'), 'a.png'); eq((await st()).t1.cover, 'photo'); ok(!(await p.evaluate(() => localStorage.trip_share_v3)).includes('data:image'));
  await p.reload(); await W(p, 700); eq(await p.locator('.covs .on').getAttribute('data-a'), 'photo'); await back(p); eq(await p.locator('.cov img.art').evaluate(i => i.naturalWidth), 1200);
  await p.click('[data-a=settings]'); await W(p); await p.click('[data-a=delTrip]'); await yes(p); await W(p, 700); eq(await p.evaluate(() => new Promise(r => { const o = indexedDB.open('trip_share_photos'); o.onsuccess = () => { const q = o.result.transaction('p').objectStore('p').count(); q.onsuccess = () => r(q.result); }; })), 0); }, { nav: N('settings') });
test('資料損壞會留備份', async p => { await p.evaluate(() => { localStorage.trip_share_v3 = '{"trips":{bad'; }); await p.reload(); await W(p); eq(await p.evaluate(() => localStorage.trip_share_v3_backup), '{"trips":{bad'); });
test('儲存失敗有提示', async p => { await p.evaluate(() => { Storage.prototype.setItem = () => { throw Error('full'); }; }); await add(p, '5'); ok((await p.innerText('#toast')).includes('儲存唔到')); });
test('雲端：首頁即刻有數', async p => { await W(p, 300); ok((await p.innerText('.wc')).includes('10,000.00')); }, { cloud: 1 });
test('雲端：斷網會保留同重試', async p => { await W(p, 300); await p.click('.wc'); await W(p); await add(p, '1'); await W(p); await p.evaluate(() => { __fail = true; }); await add(p, '777'); await W(p); await p.evaluate(() => __fire()); await W(p, 200); eq(await rows(p), 4); await p.evaluate(() => { __fail = false; }); await W(p, 4500); eq(await p.evaluate(() => Object.values(__store).filter(v => v.amount === 777).length), 1); eq(await rows(p), 4); }, { cloud: 1 });
test('雲端：加消費唔會重寫設定、唔會無限寫', async p => { await W(p, 300); await p.click('.wc'); await W(p); await add(p, '7'); await W(p, 1500); const w = await p.evaluate(() => __w); ok(!w.includes('trips/t1'), w.join()); eq(w.length, 1); }, { cloud: 1 });
test('雲端：對方改同刪會跟', async p => { await W(p, 300); await p.click('.wc'); await W(p); await p.evaluate(() => { delete __store['trips/t1/expenses/e1']; __fire(); }); await W(p, 200); eq(await rows(p), 1); await p.click('.plus'); await W(p); await p.evaluate(() => { for (const k in __store) delete __store[k]; __fire(); }); await W(p); eq(await p.innerText('.screen .lt'), '旅程'); eq(await p.locator('.wc').count(), 0); }, { cloud: 1 });
test('離線開到，錯誤頁唔會入快取', async p => { await p.evaluate(async () => { await caches.open('other-app'); await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; }); await p.reload(); await W(p); down.on = true; try { await p.reload(); await W(p); eq(await p.innerText('.screen .lt'), '東京'); await p.reload(); eq(await p.innerText('.screen .lt'), '東京'); } finally { down.on = false; } ok(await p.evaluate(() => caches.has('other-app'))); }, { sw: 1, last: 1 });

// 直接攞計數嗰段 code，用隨機行程驗算
function fuzz() {
  const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), a = src.indexOf('/* ================= 計數'), b = src.indexOf('const settleLine');
  const { compute } = new Function(src.slice(a, b) + ';return { compute };')();
  let seed = 7; const R = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let k = 0; k < 5000; k++) {
    const groups = [...Array(1 + R(5))].map((_, i) => ({ id: 'g' + i })), G = () => groups[R(groups.length)].id;
    const people = [...Array(1 + R(7))].map((_, i) => ({ id: 'p' + i, weight: R(5) / 2, alloc: R(3) ? { [G()]: 1 } : Object.fromEntries(groups.map(g => [g.id, R(101) / 100])) }));
    const t = { base: 'HKD', groups, people, currencies: [{ code: 'JPY', rate: 0.0523 }], expenses: [...Array(R(12))].map((_, i) => ({ id: 'e' + i, amount: R(1e7) / 100, currency: R(2) ? 'HKD' : 'JPY', paidBy: G(), shares: R(3) ? null : { ['p' + R(8)]: 1 + R(3) }, ...(R(6) ? {} : { kind: 'pay', to: G() }) })) };
    const r = compute(t), sum = o => Object.values(o).reduce((x, y) => x + y, 0), near = (x, y, m) => ok(Math.abs(x - y) < 0.011 * (1 + groups.length), `${m} #${k}: ${x} vs ${y}`);
    near(sum(r.net), 0, '淨額加埋係 0'); near(sum(r.gCost), r.total, '應付加埋＝總數'); near(sum(r.pCost), r.total, '每人加埋＝總數');
    near(r.total, t.expenses.filter(e => e.kind !== 'pay').reduce((x, e) => x + e.amount * (e.currency === 'JPY' ? 0.0523 : 1), 0), '冇消費漏計');
    const left = { ...r.net }; for (const x of r.transfers) { left[x.from] += x.amt; left[x.to] -= x.amt; ok(x.amt > 0 && x.from !== x.to); } for (const g in left) near(left[g], 0, '找完數就打和');
    ok(r.transfers.length < groups.length || !r.transfers.length);
  }
  console.log('✓ 隨機驗算 5000 個行程');
}

(async () => {
  fuzz();
  await new Promise(r => srv.listen(0, r)); const base = `http://localhost:${srv.address().port}/index.html`;
  const b = await chromium.launch(); let bad = 0, n = 0;
  const run = async ({ name, fn, opt }) => {
    const ctx = await b.newContext({ ...devices[opt.dev || 'iPhone 15'], serviceWorkers: opt.sw ? 'allow' : 'block' });
    await ctx.route('https://open.er-api.com/**', r => r.fulfill({ json: { result: 'success', rates: { HKD: 7.8 } }, headers: { 'access-control-allow-origin': '*' } }));
    const p = await ctx.newPage(); p.setDefaultTimeout(5000); p.base = base; const errs = []; p.on('pageerror', e => { if (!/localStorage/.test(e.message)) errs.push(e.message); });
    await ctx.addInitScript(([t, nav, cloud]) => { try { navigator.share = undefined; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async x => { window.__clip = x; } } });
      if (location.hostname === 'localhost' && !localStorage.seeded) { localStorage.seeded = 1; if (!cloud) localStorage.trip_share_v3 = JSON.stringify({ trips: { [t.id]: t } }); localStorage.trip_share_nav = JSON.stringify(nav); } } catch {} }, [opt.trip || T(), opt.cloud ? HOME : opt.nav || N(), !!opt.cloud]);
    if (opt.cloud) await ctx.addInitScript(mock());
    try { await p.goto(base); await W(p, 200); await Promise.race([new Promise((_, no) => setTimeout(() => no(Error('超時 25 秒')), 25000).unref()), fn(p, () => p.evaluate(() => JSON.parse(localStorage.trip_share_v3).trips), ctx)]); eq(errs, []); console.log('✓ ' + name); }
    catch (e) { bad++; console.log(`✗ ${name}\n    ${e.message.split('\n').slice(0, 12).join('\n    ')}${errs.length ? '\n    page: ' + errs : ''}`); }
    n++; await ctx.close();
  };
  const list = tests.filter(t => t.name.includes(only)), q = list.filter(t => !t.opt.last);
  await Promise.all([...Array(6)].map(async () => { while (q.length) await run(q.shift()); }));
  for (const t of list.filter(t => t.opt.last)) await run(t);
  await b.close(); srv.close(); console.log(`${n - bad}/${n} 通過`); process.exit(bad ? 1 : 0);
})();
