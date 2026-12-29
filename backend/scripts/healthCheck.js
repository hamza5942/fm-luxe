import { existsSync, readFileSync } from 'node:fs';
import { createPostgresPool } from '@fm-ims/db';
import { WebSocket } from 'ws';

const envFile = new URL('../.env', import.meta.url);
const readEnv = url => {
  if (!existsSync(url)) return {};
  const values = {};
  for (const line of readFileSync(url, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match) values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2').replace(/\s+#.*$/, '');
  }
  return values;
};
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2').replace(/\s+#.*$/, '');
  }
}

const port = Number(process.env.PORT || 4100);
const apiUrl = (process.env.HEALTHCHECK_API_URL || `http://127.0.0.1:${port}`).replace(/\/$/, '');
const pool = createPostgresPool();
const results = [];
const events = [];
let socket;
let token;
let testUid;
let reservationToken;
let testOrderNo;
let originalStatus;
const check = (name, pass, detail = '') => results.push({ name, pass: Boolean(pass), detail: String(detail || '') });
const request = async (route, options = {}) => {
  const response = await fetch(`${apiUrl}${route}`, options);
  let body = null;
  try { body = await response.json(); } catch { /* empty response */ }
  return { response, body };
};
const wsEventSeen = type => events.some(event => event.type === type);
const waitForEvent = async (type, timeout = 1600) => {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    if (wsEventSeen(type)) return true;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  return wsEventSeen(type);
};

try {
  const expectedTables = ['inventory_items','products','store_orders','store_order_items','store_reservations','store_coupons','stock_movements','sales','sale_items'];
  const tableResult = await pool.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`);
  const tables = new Set(tableResult.rows.map(row => row.table_name));
  for (const table of expectedTables) check(`DB table ${table}`, tables.has(table), tables.has(table) ? 'present' : 'missing');
  const salesReturnColumnResult = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='sales_returns'");
  const salesReturnColumns = new Set(salesReturnColumnResult.rows.map(row => row.column_name));
  for (const column of ['client_txn_id','sale_id','item_uid','resolution','amount_pkr','reason','created_by','created_at']) check(`DB sales_returns.${column}`,salesReturnColumns.has(column),salesReturnColumns.has(column)?'present':'missing');
  const posCount = await pool.query(`SELECT (SELECT count(*) FROM sales) AS sales,(SELECT count(*) FROM sale_items) AS sale_items,(SELECT count(*) FROM sale_items si JOIN sales s ON s.id=si.sale_id JOIN inventory_items i ON i.item_uid=si.item_uid WHERE s.status='COMPLETED' AND i.status='SOLD' AND NOT EXISTS(SELECT 1 FROM sales_returns sr WHERE sr.item_uid=i.item_uid)) AS return_candidates`);
  check('DB POS sale records and return candidates',true,`${posCount.rows[0].sales} sale(s); ${posCount.rows[0].sale_items} sold pair(s); ${posCount.rows[0].return_candidates} currently eligible`);
  const salesColumnResult = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='sales'");
  const salesColumns = new Set(salesColumnResult.rows.map(row => row.column_name));
  for (const column of ['id','client_txn_id','receipt_number','payment_method','subtotal_pkr','discount_percent','discount_pkr','coupon_code','total_pkr','customer_name','customer_phone','status','created_by','created_at','cash_received_pkr','change_due_pkr','metadata']) check(`DB sales.${column}`,salesColumns.has(column),salesColumns.has(column)?'present':'missing');

  const constraints = await pool.query(`SELECT conrelid::regclass::text AS table_name,contype,conname,pg_get_constraintdef(oid) AS definition
    FROM pg_constraint WHERE connamespace='public'::regnamespace`);
  const indexes = await pool.query(`SELECT tablename,indexdef FROM pg_indexes WHERE schemaname='public'`);
  const hasUnique = (table, column) => constraints.rows.some(row => row.table_name === table && ['p','u'].includes(row.contype) && row.definition.replaceAll('"','').includes(`(${column})`)) || indexes.rows.some(row => row.tablename === table && /CREATE UNIQUE INDEX/i.test(row.indexdef) && row.indexdef.replaceAll('"','').includes(`(${column})`));
  check('DB unique inventory_items.item_uid', hasUnique('inventory_items','item_uid'));
  check('DB unique store_orders.order_no', hasUnique('store_orders','order_no'));
  check('DB unique products.sku', hasUnique('products','sku'));
  check('DB unique store_reservations.reservation_token', hasUnique('store_reservations','reservation_token'));
  check('DB unique stock_movements.client_txn_id', hasUnique('stock_movements','client_txn_id'));
  const saleItemsUnique = constraints.rows.some(row => row.table_name === 'sale_items' && ['p','u'].includes(row.contype) && row.definition.replaceAll('"','').includes('(sale_id, item_uid)')) || indexes.rows.some(row => row.tablename === 'sale_items' && /CREATE UNIQUE INDEX/i.test(row.indexdef) && row.indexdef.replaceAll('"','').includes('(sale_id, item_uid)'));
  check('DB unique sale_items(sale_id,item_uid)', saleItemsUnique);
  for (const [name, table, definition] of [
    ['FK order items → orders','store_order_items','FOREIGN KEY (order_id) REFERENCES store_orders(id)'],
    ['FK order items → inventory','store_order_items','FOREIGN KEY (item_uid) REFERENCES inventory_items(item_uid)'],
    ['FK reservations → inventory','store_reservations','FOREIGN KEY (item_uid) REFERENCES inventory_items(item_uid)'],
    ['FK stock ledger → inventory','stock_movements','FOREIGN KEY (item_uid) REFERENCES inventory_items(item_uid)'],
  ]) {
    const found = constraints.rows.find(row => row.table_name === table && row.contype === 'f' && row.definition.replaceAll('"','').includes(definition));
    check(`DB ${name}`, Boolean(found), found?.definition || 'missing foreign key');
  }

  const integrity = await pool.query(`SELECT
    (SELECT COUNT(*) FROM (SELECT item_uid FROM inventory_items GROUP BY item_uid HAVING COUNT(*)>1) d) AS duplicate_uids,
    (SELECT COUNT(*) FROM (SELECT order_no FROM store_orders GROUP BY order_no HAVING COUNT(*)>1) d) AS duplicate_orders,
    (SELECT COUNT(*) FROM (SELECT sale_id,item_uid FROM sale_items GROUP BY sale_id,item_uid HAVING COUNT(*)>1) d) AS duplicate_sale_items,
    (SELECT COUNT(*) FROM store_order_items oi LEFT JOIN store_orders o ON o.id=oi.order_id LEFT JOIN inventory_items i ON i.item_uid=oi.item_uid WHERE o.id IS NULL OR i.item_uid IS NULL) AS orphan_order_items,
    (SELECT COUNT(*) FROM store_reservations r LEFT JOIN inventory_items i ON i.item_uid=r.item_uid WHERE i.item_uid IS NULL) AS orphan_reservations,
    (SELECT COUNT(*) FROM stock_movements sm LEFT JOIN inventory_items i ON i.item_uid=sm.item_uid WHERE sm.item_uid IS NOT NULL AND i.item_uid IS NULL) AS orphan_stock_movements,
    (SELECT COUNT(*) FROM sale_items si LEFT JOIN sales s ON s.id=si.sale_id LEFT JOIN inventory_items i ON i.item_uid=si.item_uid WHERE s.id IS NULL OR i.item_uid IS NULL) AS orphan_sale_items`);
  for (const [key,label] of [['duplicate_uids','No duplicate inventory UIDs'],['duplicate_orders','No duplicate order numbers'],['duplicate_sale_items','No duplicate sale item links'],['orphan_order_items','No orphaned order items'],['orphan_reservations','No orphaned reservations'],['orphan_stock_movements','No orphaned stock ledger rows'],['orphan_sale_items','No orphaned sale items']]) check(`DB integrity ${label}`, Number(integrity.rows[0][key]) === 0, `${integrity.rows[0][key]} rows`);

  const seeded = await pool.query(`SELECT item_uid,brand,model,size,condition_grade,status,price_pkr,category,image_urls FROM inventory_items WHERE item_uid BETWEEN 'FM-LX-2026-101' AND 'FM-LX-2026-120' ORDER BY item_uid`);
  const casualBrands = new Set(['Adidas','Nike','Puma','New Balance','Skechers','Asics','Reebok','Vans','Bata','Servis']);
  const formalWords = /loafer|oxford|monk|derby|dress shoe|formal shoe/i;
  check('DB 20 casual seed records', seeded.rowCount === 20, `${seeded.rowCount}/20 UIDs`);
  check('DB seed brands and categories', seeded.rows.length === 20 && seeded.rows.every(row => casualBrands.has(row.brand) && ['Sneakers','Joggers','Running','Lifestyle','Casual Trainers'].includes(row.category)), 'expected brands and casual categories');
  check('DB seed contains no formal footwear', seeded.rows.length === 20 && seeded.rows.every(row => !formalWords.test(`${row.brand} ${row.model} ${row.category}`)), 'seeded UID range checked');
  check('DB seed PKR and EUR sizes', seeded.rows.length === 20 && seeded.rows.every(row => Number(row.price_pkr) >= 4500 && Number(row.price_pkr) <= 32000 && Number(row.size) >= 39 && Number(row.size) <= 45), 'PKR 4,500–32,000; EUR 39–45');
  const expectedImages = ['grey-navy-running-sneaker.jpeg','cream-casual-sneaker.jpeg','tan-casual-chukka.jpeg','navy-cream-jogger.jpeg','olive-running-sneaker.jpeg'];
  for (const app of ['frontend','desktop']) {
    const missing = expectedImages.filter(filename => !existsSync(new URL(`../../${app}/public/images/sneakers/${filename}`, import.meta.url)));
    check(`Asset ${app} sneaker photos`, missing.length === 0, missing.length ? `missing: ${missing.join(', ')}` : `${expectedImages.length} files present`);
  }
  const knownImageUrls = new Set(expectedImages.map(filename => `/images/sneakers/${filename}`));
  check('DB seed local photo paths', seeded.rows.length === 20 && seeded.rows.every(row => Array.isArray(row.image_urls) && row.image_urls.length === 3 && row.image_urls.every(url => knownImageUrls.has(url))), 'three valid local images per seeded item');

  try {
    socket = new WebSocket(`${apiUrl.replace(/^http/, 'ws')}/ws/stock`);
    socket.on('message', data => { try { events.push(JSON.parse(String(data))); } catch { /* ignore malformed frame */ } });
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('WebSocket connect timeout')), 3000);
      socket.once('open', () => { clearTimeout(timeout); resolve(); });
      socket.once('error', error => { clearTimeout(timeout); reject(error); });
    });
    check('WebSocket /ws/stock connection', true, apiUrl);
  } catch (error) { check('WebSocket /ws/stock connection', false, error.message); }

  try {
    const health = await request('/health');
    check('API GET /health', health.response.ok && health.body?.status === 'ok', `HTTP ${health.response.status}`);
    for (const origin of ['http://127.0.0.1:3000','http://127.0.0.1:5174']) {
      const cors = await fetch(`${apiUrl}/api/public/catalog`, { method:'OPTIONS',headers:{origin,'access-control-request-method':'GET'} });
      check(`API CORS ${origin}`, cors.ok && cors.headers.get('access-control-allow-origin') === origin, `HTTP ${cors.status}; allow-origin ${cors.headers.get('access-control-allow-origin') || 'missing'}`);
    }
    const catalog = await request('/api/public/catalog');
    const casualCatalog = Array.isArray(catalog.body) && catalog.body.filter(item => /^FM-LX-2026-1\d\d$/.test(item.itemUid));
    check('API GET /api/public/catalog', catalog.response.ok && Array.isArray(catalog.body), `HTTP ${catalog.response.status}; seed rows ${casualCatalog?.length ?? 0}`);
    check('API catalog casual seeded data', Boolean(casualCatalog && casualCatalog.length === 20 && casualCatalog.every(item => !formalWords.test(`${item.brand} ${item.model}`))), `${casualCatalog?.length ?? 0} seed rows checked`);
    check('API catalog sneaker photos', Boolean(casualCatalog && casualCatalog.every(item => item.imageUrls?.length === 3 && item.imageUrls.every(url => knownImageUrls.has(url)))), 'three local photos per casual item');
    const filter = await request('/api/public/catalog?brand=Adidas&size=39.0&grade=A%20%E2%80%A2%20Excellent&status=IN_STOCK&minPrice=10000&maxPrice=25000');
    check('API catalog filters brand/size/grade/status/price', filter.response.ok && Array.isArray(filter.body) && filter.body.length === 1 && filter.body[0].itemUid === 'FM-LX-2026-117', `HTTP ${filter.response.status}; ${Array.isArray(filter.body) ? filter.body.length : 0} result(s)`);
    const detail = await request('/api/public/catalog/FM-LX-2026-117');
    check('API GET /api/public/catalog/:uid', detail.response.ok && detail.body?.itemUid === 'FM-LX-2026-117', `HTTP ${detail.response.status}`);
    const productAlias = await request('/api/products/FM-LX-2026-117');
    check('API GET /api/products/:uid', productAlias.response.ok && productAlias.body?.itemUid === 'FM-LX-2026-117', `HTTP ${productAlias.response.status}`);

    const loginEmail = process.env.HEALTHCHECK_ADMIN_EMAIL || 'admin@gmail.com';
    const loginPassword = process.env.HEALTHCHECK_ADMIN_PASSWORD || '12345678';
    const login = await request('/api/auth/login', { method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:loginEmail,password:loginPassword}) });
    token = login.body?.token;
    check('API POST /api/auth/login', login.response.ok && Boolean(token), `HTTP ${login.response.status}`);
    const admin = await request('/api/admin/orders', { headers: token ? { authorization:`Bearer ${token}` } : {} });
    check('API GET /api/admin/orders', admin.response.ok && Array.isArray(admin.body), `HTTP ${admin.response.status}`);
    const desktopInventory = await request('/api/inventory', { headers: token ? { authorization:`Bearer ${token}` } : {} });
    check('API GET /api/inventory returns photos for desktop catalog', desktopInventory.response.ok && desktopInventory.body?.some(item => item.itemUid === 'FM-LX-2026-117' && item.imageUrls?.length === 3), `HTTP ${desktopInventory.response.status}`);
    const authHeaders = token ? { authorization:`Bearer ${token}` } : {};
    for (const [label,route] of [
      ['admin categories','/api/admin/categories'],['admin items','/api/admin/items'],['admin purchases','/api/admin/purchases'],
      ['admin sales returns','/api/admin/sales-returns'],['admin online orders','/api/admin/orders'],['admin stock ledger','/api/admin/stock-ledger'],
      ['returnable counter sale candidates','/api/admin/sales-returns/candidates'],
      ['admin summary report','/api/admin/reports/summary'],['admin settings','/api/admin/settings'],
    ]) {
      const result = await request(route,{headers:authHeaders});
      const detail = label === 'returnable counter sale candidates' && Array.isArray(result.body) ? `HTTP ${result.response.status}; ${result.body.length} returnable item(s)` : `HTTP ${result.response.status}; ${label}${result.body?.message ? `; ${result.body.message}` : result.body?.error ? `; ${result.body.error}` : ''}`;
      check(`API GET ${route}`,result.response.ok && (label !== 'returnable counter sale candidates' || Array.isArray(result.body)),detail);
    }
    const filteredLedger = await request('/api/admin/stock-ledger?limit=5&movement_type=SALE_OUT',{headers:authHeaders});
    check('API stock ledger type filter and pagination',filteredLedger.response.ok&&Array.isArray(filteredLedger.body)&&filteredLedger.body.length<=5,`HTTP ${filteredLedger.response.status}`);

    const available = await pool.query("SELECT item_uid,status,price_pkr FROM inventory_items WHERE item_uid BETWEEN 'FM-LX-2026-101' AND 'FM-LX-2026-120' AND status='IN_STOCK' ORDER BY item_uid LIMIT 1");
    if (!available.rowCount) throw new Error('No IN_STOCK seeded item is available for a reversible reservation/order check');
    testUid = available.rows[0].item_uid;
    originalStatus = available.rows[0].status;
    const sessionId = `healthcheck-${Date.now()}`;
    const reserve = await request('/api/reservations', { method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({uid:testUid,sessionId}) });
    reservationToken = reserve.body?.token;
    check('API POST /api/reservations locks for 15 minutes', reserve.response.status === 201 && Boolean(reservationToken) && Date.parse(reserve.body?.expiresAt) > Date.now() && Date.parse(reserve.body?.expiresAt) <= Date.now() + 16 * 60_000, `HTTP ${reserve.response.status}`);
    const doubleReserve = await request('/api/reservations', { method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({uid:testUid,sessionId:`${sessionId}-other`}) });
    check('API reservation double-lock returns 409', doubleReserve.response.status === 409, `HTTP ${doubleReserve.response.status}`);
    await waitForEvent('item:status_changed');

    const created = await request('/api/orders', { method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sessionId,items:[testUid],customerName:'FM IMS Health Check',phone:'+92 300 0000000',email:'healthcheck@example.invalid',city:'Lahore',address:'Diagnostic request; temporary test order',notes:'Automatically removed by healthCheck.js',paymentMethod:'COD'}) });
    testOrderNo = created.body?.orderNo;
    const expectedTotal = Number(available.rows[0].price_pkr);
    check('API POST /api/orders starts PENDING with authoritative total', created.response.status === 201 && /^FML-\d{4}-[A-F0-9]{4}$/.test(testOrderNo || '') && created.body?.totalPkr === expectedTotal && created.body?.status === 'PENDING', `HTTP ${created.response.status}; status ${created.body?.status ?? 'n/a'}; total ${created.body?.totalPkr ?? 'n/a'} PKR`);
    await waitForEvent('order:created');
    const tracking = testOrderNo ? await request(`/api/orders/${encodeURIComponent(testOrderNo)}`) : {response:{ok:false,status:0},body:null};
    check('API GET /api/orders/:orderNo', tracking.response.ok && tracking.body?.orderNo === testOrderNo && tracking.body?.items?.[0]?.itemUid === testUid, `HTTP ${tracking.response.status}`);
    const stockAfterSale = await pool.query('SELECT status FROM inventory_items WHERE item_uid=$1',[testUid]);
    check('API order converts RESERVED to SOLD', stockAfterSale.rows[0]?.status === 'SOLD', stockAfterSale.rows[0]?.status || 'missing');
    const adminFresh = await request('/api/admin/orders', { headers: token ? { authorization:`Bearer ${token}` } : {} });
    check('API admin list includes new test order', adminFresh.response.ok && adminFresh.body.some(order => order.orderNo === testOrderNo), `HTTP ${adminFresh.response.status}`);
    if (token && testOrderNo) {
      for (const status of ['PACKING','DISPATCHED','COMPLETED','RETURNED']) {
        const updated = await request(`/api/admin/orders/${encodeURIComponent(testOrderNo)}/status`, { method:'PATCH',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({status,trackingNote:'Health check courier · TEST'}) });
        check(`API PATCH order status → ${status}`, updated.response.ok && updated.body?.status === status, `HTTP ${updated.response.status}`);
        if (status === 'RETURNED') await waitForEvent('order:updated');
      }
      const restored = await pool.query('SELECT status FROM inventory_items WHERE item_uid=$1',[testUid]);
      check('API RETURNED restocks item to IN_STOCK', restored.rows[0]?.status === 'IN_STOCK', restored.rows[0]?.status || 'missing');
    } else {
      check('API PATCH /api/admin/orders/:orderNo/status', false, 'admin login required; set HEALTHCHECK_ADMIN_EMAIL/PASSWORD');
    }
  } catch (error) {
    check('API live route audit', false, error.message);
  }

  for (const eventType of ['item:status_changed','order:created','order:updated']) {
    check(`WebSocket event ${eventType}`, wsEventSeen(eventType), events.filter(event => event.type === eventType).length ? 'observed on live test flow' : 'not observed');
  }
  const frontendConfig = {...readEnv(new URL('../../frontend/.env', import.meta.url)),...readEnv(new URL('../../frontend/.env.local', import.meta.url))};
  const desktopConfig = {...readEnv(new URL('../../desktop/.env', import.meta.url)),...readEnv(new URL('../../desktop/.env.local', import.meta.url))};
  const backendPort = Number(process.env.PORT || 4100);
  const frontendUrl = process.env.NEXT_PUBLIC_API_URL || frontendConfig.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4100';
  const desktopUrl = process.env.FM_IMS_API_URL || desktopConfig.FM_IMS_API_URL || process.env.VITE_FM_IMS_API_URL || desktopConfig.VITE_FM_IMS_API_URL || 'http://127.0.0.1:4100';
  check('Config backend PORT and frontend NEXT_PUBLIC_API_URL', new URL(frontendUrl).port === String(backendPort), `${frontendUrl} vs PORT ${backendPort}`);
  check('Config desktop API and WebSocket share one backend base URL', new URL(desktopUrl).port === String(backendPort), `${desktopUrl}; WebSocket is derived from this base`);
} catch (error) {
  check('PostgreSQL connection / audit', false, error.message);
} finally {
  if (reservationToken && !testOrderNo) {
    await fetch(`${apiUrl}/api/store/reservations/${encodeURIComponent(reservationToken)}`, { method:'DELETE' }).catch(() => undefined);
  }
  if (testOrderNo) {
    try {
      await pool.query('BEGIN');
      const order = await pool.query('SELECT id FROM store_orders WHERE order_no=$1',[testOrderNo]);
      if (order.rowCount) {
        await pool.query('DELETE FROM store_payment_events WHERE order_id=$1',[order.rows[0].id]);
        await pool.query('DELETE FROM store_reservations WHERE order_id=$1',[order.rows[0].id]);
        await pool.query("UPDATE inventory_items i SET status='IN_STOCK',reserved_by=NULL,reserved_until=NULL WHERE EXISTS (SELECT 1 FROM store_order_items oi WHERE oi.order_id=$1 AND oi.item_uid=i.item_uid)",[order.rows[0].id]);
        await pool.query('DELETE FROM store_orders WHERE id=$1',[order.rows[0].id]);
      }
      await pool.query('COMMIT');
    } catch { await pool.query('ROLLBACK').catch(() => undefined); }
  }
  if (socket) socket.close();
  await pool.end();
}

const nameWidth = Math.max(8, ...results.map(row => row.name.length));
console.log(`\nFM IMS health check · ${apiUrl}`);
console.log(`${'CHECK'.padEnd(nameWidth)}  RESULT  DETAILS`);
console.log(`${'─'.repeat(nameWidth)}  ──────  ───────`);
for (const row of results) console.log(`${row.name.padEnd(nameWidth)}  ${row.pass ? 'PASS' : 'FAIL'}    ${row.detail}`);
const passed = results.filter(row => row.pass).length;
const failed = results.length - passed;
console.log(`\n${passed} passed · ${failed} failed · ${results.length} checks`);
if (failed) process.exitCode = 1;
