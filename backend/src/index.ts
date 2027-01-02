import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import bcrypt from 'bcryptjs';

import express, { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createPostgresPool, runPostgresMigrations } from '@fm-ims/db';
import { CompleteSaleRequestSchema, ItemMasterRequestSchema, ProductSchema, PurchaseRequestSchema, PurchaseReturnRequestSchema, SalesReturnRequestSchema, StockUpdateSchema, type InventoryCatalogItem, type PurchaseRecord, type PurchaseReturnRecord, type SalesReturnRecord, type StockStatus } from '@fm-ims/shared';

type Role = 'ADMIN' | 'EMPLOYEE';
const require = createRequire(import.meta.url);
const QRCode = require('qrcode') as { toDataURL: (text: string, options?: Record<string, unknown>) => Promise<string>; toString: (text: string, options?: Record<string, unknown>) => Promise<string> };
const helmetMiddleware = require('helmet') as () => RequestHandler;
// Load this workspace's local environment file without requiring a separate loader.
const envFile = new URL('../.env', import.meta.url);
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      const value = match[2].replace(/^(['"])(.*)\1$/, '$2').replace(/\s+#.*$/, '');
      process.env[match[1]] = value;
    }
  }
}
interface SessionUser { id: string; email: string; role: Role; expiresAt: number }
type AuthRequest = Request & { user?: SessionUser; bearer?: string };
const sessions = new Map<string, SessionUser>();
const pool = createPostgresPool();
const port = Number(process.env.PORT || 4100);
const app = express();
app.use(helmetMiddleware());
const allowedOrigins = (process.env.CORS_ORIGIN ?? '').split(',').map(value => value.trim()).filter(Boolean);
const isVercelOrigin = (origin: string) => {
  try {
    const url = new URL(origin);
    return url.protocol === 'https:' && url.hostname.endsWith('.vercel.app');
  } catch {
    return false;
  }
};
app.use(cors({ origin: (origin, callback) => callback(null, !origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin) || isVercelOrigin(origin) || /^https?:\/\/(localhost|127\.0\.0\.1):3000$/.test(origin)) }));
app.use(express.json({ limit: '1mb' }));
app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'fm-ims-api', apiVersion: 'storefront-v1', port }));
app.get('/api/public/catalog', async (req, res) => {
  try {
    const values: unknown[] = [];
    const filters = ["status IN ('IN_STOCK','RESERVED','SOLD','PENDING_VERIFICATION')"];
    const addFilter = (sql: (parameter: string) => string, value: unknown) => { values.push(value); filters.push(sql(`$${values.length}`)); };
    if (typeof req.query.brand === 'string' && req.query.brand.trim()) addFilter(p => `lower(brand)=lower(${p})`, req.query.brand.trim());
    if (typeof req.query.size === 'string' && req.query.size.trim()) addFilter(p => `size=${p}`, req.query.size.trim());
    if (typeof req.query.grade === 'string' && req.query.grade.trim()) addFilter(p => `condition_grade=${p}`, req.query.grade.trim());
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      const allowedStatuses = ['IN_STOCK','RESERVED','SOLD','PENDING_VERIFICATION'];
      if (!allowedStatuses.includes(req.query.status.toUpperCase())) return res.status(400).json({ error: 'INVALID_CATALOG_STATUS' });
      filters[0] = `status=${(values.push(req.query.status.toUpperCase()), `$${values.length}`)}`;
    }
    if (req.query.minPrice !== undefined) {
      const minPrice = Number(req.query.minPrice);
      if (!Number.isFinite(minPrice) || minPrice < 0) return res.status(400).json({ error: 'INVALID_MIN_PRICE' });
      addFilter(p => `price_pkr >= ${p}`, minPrice);
    }
    if (req.query.maxPrice !== undefined) {
      const maxPrice = Number(req.query.maxPrice);
      if (!Number.isFinite(maxPrice) || maxPrice < 0) return res.status(400).json({ error: 'INVALID_MAX_PRICE' });
      addFilter(p => `price_pkr <= ${p}`, maxPrice);
    }
    const result = await pool.query(`SELECT item_uid AS "itemUid", sku, brand, model, size, color, condition_grade AS "conditionGrade", status, price_pkr::float AS "pricePkr", image_urls AS "imageUrls",category FROM inventory_items WHERE ${filters.join(' AND ')} ORDER BY updated_at DESC LIMIT 500`, values);
    return res.json(result.rows);
  } catch (error) { return sendFailure(res, error); }
});
const publicItemDetails: express.RequestHandler = async (req, res) => {
  try {
    const result = await pool.query(`SELECT item_uid AS "itemUid",sku,brand,model,size,color,condition_grade AS "conditionGrade",status,
      price_pkr::float AS "pricePkr",image_urls AS "imageUrls",category,inspection_notes AS "inspectionNotes"
      FROM inventory_items WHERE item_uid=$1 AND status IN ('IN_STOCK','RESERVED','SOLD','PENDING_VERIFICATION')`, [req.params.uid]);
    return result.rowCount ? res.json(result.rows[0]) : res.status(404).json({ error: 'ITEM_NOT_FOUND' });
  } catch (error) { return sendFailure(res, error); }
};
app.get('/api/public/catalog/:uid', publicItemDetails);
app.get('/api/products/:uid', publicItemDetails);
app.post('/api/reservations', async (req, res) => {
  const uid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
  if (!uid || !sessionId || sessionId.length > 128) return res.status(400).json({ error: 'UID_AND_SESSION_REQUIRED' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const expired = await client.query("UPDATE inventory_items SET status='IN_STOCK',reserved_by=NULL,reserved_until=NULL,updated_at=now() WHERE status='RESERVED' AND reserved_until IS NOT NULL AND reserved_until<=now() RETURNING item_uid");
    if (expired.rowCount) await client.query("UPDATE store_reservations SET status='EXPIRED' WHERE status='ACTIVE' AND item_uid=ANY($1::text[])", [expired.rows.map(row => row.item_uid)]);
    const item = await client.query('SELECT item_uid,status,reserved_until FROM inventory_items WHERE item_uid=$1 FOR UPDATE', [uid]);
    if (!item.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'ITEM_NOT_FOUND' }); }
    if (item.rows[0].status !== 'IN_STOCK') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'ITEM_UNAVAILABLE' }); }
    const hold = await client.query("INSERT INTO store_reservations(item_uid,expires_at,reserved_by) VALUES($1,now()+interval '15 minutes',$2) RETURNING reservation_token AS token,expires_at AS \"expiresAt\"", [uid,sessionId]);
    const reservedUntil = hold.rows[0].expiresAt as Date;
    await client.query("UPDATE inventory_items SET status='RESERVED',reserved_by=$2,reserved_until=$3,updated_at=now() WHERE item_uid=$1", [uid,sessionId,reservedUntil]);
    await client.query('COMMIT');
    for (const row of expired.rows) publishStock(row.item_uid,'IN_STOCK');
    publishStock(uid,'RESERVED',reservedUntil);
    return res.status(201).json({ uid, itemUid: uid, sessionId, token: hold.rows[0].token, expiresAt: reservedUntil, reserved_until: reservedUntil });
  } catch (error) { await client.query('ROLLBACK').catch(() => undefined); return sendFailure(res,error); }
  finally { client.release(); }
});
app.post('/api/store/reservations', async (req, res) => {
  const itemUid = typeof req.body?.itemUid === 'string' ? req.body.itemUid.trim() : '';
  if (!itemUid) return res.status(400).json({ error: 'ITEM_UID_REQUIRED' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const expiredItems = await client.query("UPDATE inventory_items i SET status='IN_STOCK',reserved_by=NULL,reserved_until=NULL,updated_at=now() WHERE i.status='RESERVED' AND EXISTS (SELECT 1 FROM store_reservations r WHERE r.item_uid=i.item_uid AND r.status='ACTIVE' AND r.expires_at<=now()) RETURNING i.item_uid");
    await client.query("UPDATE store_reservations SET status='EXPIRED' WHERE status='ACTIVE' AND expires_at<=now()");
    const item = await client.query('SELECT item_uid,status FROM inventory_items WHERE item_uid=$1 FOR UPDATE', [itemUid]);
    if (!item.rowCount || item.rows[0].status !== 'IN_STOCK') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'ITEM_UNAVAILABLE' }); }
    const expires = await client.query("INSERT INTO store_reservations(item_uid,expires_at) VALUES($1,now()+interval '15 minutes') RETURNING reservation_token AS token,expires_at AS \"expiresAt\"", [itemUid]);
    await client.query("UPDATE inventory_items SET status='RESERVED',reserved_by=NULL,reserved_until=$2,updated_at=now() WHERE item_uid=$1", [itemUid,expires.rows[0].expiresAt]);
    await client.query('COMMIT');
    for (const row of expiredItems.rows) publishStock(row.item_uid,'IN_STOCK');
    publishStock(itemUid, 'RESERVED');
    return res.status(201).json({ itemUid, token: expires.rows[0].token, expiresAt: expires.rows[0].expiresAt });
  } catch (error) { await client.query('ROLLBACK').catch(() => undefined); return sendFailure(res,error); }
  finally { client.release(); }
});
app.delete('/api/store/reservations/:token', async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const hold = await client.query("SELECT item_uid FROM store_reservations WHERE reservation_token=$1 AND status='ACTIVE' FOR UPDATE", [req.params.token]);
    if (!hold.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'RESERVATION_NOT_FOUND' }); }
    const itemUid = hold.rows[0].item_uid as string;
    await client.query("UPDATE store_reservations SET status='RELEASED' WHERE reservation_token=$1", [req.params.token]);
    await client.query("UPDATE inventory_items SET status='IN_STOCK',reserved_by=NULL,reserved_until=NULL,updated_at=now() WHERE item_uid=$1 AND status='RESERVED'", [itemUid]);
    await client.query('COMMIT');
    publishStock(itemUid, 'IN_STOCK');
    return res.status(204).end();
  } catch (error) { await client.query('ROLLBACK').catch(() => undefined); return sendFailure(res,error); }
  finally { client.release(); }
});
app.post('/api/store/coupons/validate', async (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  const subtotal = Number(req.body?.subtotalPkr);
  if (!code || !Number.isFinite(subtotal) || subtotal < 0) return res.status(400).json({ error: 'INVALID_COUPON_REQUEST' });
  try {
    const result = await pool.query("SELECT discount_percent::float AS \"discountPercent\" FROM store_coupons WHERE code=$1 AND active=TRUE AND (starts_at IS NULL OR starts_at<=now()) AND (ends_at IS NULL OR ends_at>=now()) AND minimum_subtotal_pkr<=$2", [code, subtotal]);
    return result.rowCount ? res.json({ valid: true, code, discountPercent: result.rows[0].discountPercent }) : res.status(404).json({ valid: false, error: 'COUPON_INVALID' });
  } catch (error) { return sendFailure(res,error); }
});
app.post('/api/store/orders', async (req, res) => {
  const tokens = Array.isArray(req.body?.reservationTokens) ? req.body.reservationTokens.filter((value: unknown) => typeof value === 'string') as string[] : [];
  const customer = req.body?.customer;
  const paymentMethod = req.body?.paymentMethod;
  if (!tokens.length || tokens.length > 12 || !customer?.name || !customer?.phone || !customer?.city || !customer?.address || !['COD','RAAST'].includes(paymentMethod)) return res.status(400).json({ error: 'INVALID_ORDER' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const holds = await client.query(`SELECT r.reservation_token,i.item_uid,i.brand,i.model,i.size,i.condition_grade,i.price_pkr
      FROM store_reservations r JOIN inventory_items i ON i.item_uid=r.item_uid
      WHERE r.reservation_token=ANY($1::uuid[]) AND r.status='ACTIVE' AND r.expires_at>now() AND i.status='RESERVED'
      ORDER BY i.item_uid FOR UPDATE OF r,i`, [tokens]);
    if (holds.rowCount !== tokens.length) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'RESERVATION_EXPIRED' }); }
    const subtotal = holds.rows.reduce((sum,row) => sum + Number(row.price_pkr), 0);
    const code = typeof req.body?.couponCode === 'string' ? req.body.couponCode.trim().toUpperCase() : null;
    let discount = 0;
    if (code) {
      const coupon = await client.query("SELECT discount_percent FROM store_coupons WHERE code=$1 AND active=TRUE AND (starts_at IS NULL OR starts_at<=now()) AND (ends_at IS NULL OR ends_at>=now()) AND minimum_subtotal_pkr<=$2 FOR SHARE", [code,subtotal]);
      if (!coupon.rowCount) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'COUPON_INVALID' }); }
      discount = Math.round(subtotal * Number(coupon.rows[0].discount_percent) / 100);
    }
    const total = subtotal - discount;
    const orderNo = `FML-${new Date().getFullYear()}-${randomUUID().replaceAll('-','').slice(0,4).toUpperCase()}`;
    const inserted = await client.query(`INSERT INTO store_orders(order_no,customer_name,phone,email,city,address,delivery_notes,payment_method,coupon_code,subtotal_pkr,discount_pkr,total_pkr,payment_status,status)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'PENDING') RETURNING id,created_at`, [orderNo,String(customer.name).trim(),String(customer.phone).trim(),customer.email||null,String(customer.city).trim(),String(customer.address).trim(),customer.notes||null,paymentMethod,code,subtotal,discount,total,paymentMethod==='RAAST'?'PENDING':'COD_DUE']);
    const orderId = inserted.rows[0].id;
    for (const row of holds.rows) {
      await client.query('INSERT INTO store_order_items(order_id,item_uid,unit_price_pkr,brand,model,size,condition_grade) VALUES($1,$2,$3,$4,$5,$6,$7)', [orderId,row.item_uid,row.price_pkr,row.brand,row.model,String(row.size),row.condition_grade]);
      await client.query("UPDATE inventory_items SET status='SOLD',reserved_by=NULL,reserved_until=NULL,updated_at=now() WHERE item_uid=$1", [row.item_uid]);
      await client.query("UPDATE store_reservations SET status='CONVERTED',order_id=$2 WHERE reservation_token=$1", [row.reservation_token,orderId]);
    }
    await client.query('COMMIT');
    for (const row of holds.rows) publishStock(row.item_uid,'SOLD');
    publishStoreEvent({ type:'order:created',order_no:orderNo,orderNo,customer_name:customer.name,customerName:customer.name,city:String(customer.city),payment_method:paymentMethod,paymentMethod,total_pkr:total,totalPkr:total,status:'PENDING',created_at:inserted.rows[0].created_at,createdAt:inserted.rows[0].created_at });
    return res.status(201).json({ orderNo,customer:{name:customer.name,phone:customer.phone,email:customer.email||null,city:customer.city,address:customer.address,notes:customer.notes||null},paymentMethod,paymentStatus:paymentMethod==='RAAST'?'PENDING':'COD_DUE',subtotalPkr:subtotal,discountPkr:discount,totalPkr:total,status:'PENDING',createdAt:inserted.rows[0].created_at,items:holds.rows.map(row=>({itemUid:row.item_uid,brand:row.brand,model:row.model,size:String(row.size),conditionGrade:row.condition_grade,pricePkr:Number(row.price_pkr)})) });
  } catch (error) { await client.query('ROLLBACK').catch(() => undefined); return sendFailure(res,error); }
  finally { client.release(); }
});
app.post('/api/orders', async (req, res) => {
  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  const itemUids = rawItems.map((item: unknown) => typeof item === 'string' ? item : typeof item === 'object' && item !== null ? String((item as Record<string, unknown>).uid ?? (item as Record<string, unknown>).itemUid ?? '') : '').filter(Boolean);
  const customer = { name: String(req.body?.customerName ?? '').trim(), phone: String(req.body?.phone ?? '').trim(), email: String(req.body?.email ?? '').trim(), city: String(req.body?.city ?? '').trim(), address: String(req.body?.address ?? '').trim(), notes: String(req.body?.notes ?? '').trim() };
  const paymentMethod = req.body?.paymentMethod;
  if (!sessionId || !itemUids.length || itemUids.length > 12 || new Set(itemUids).size !== itemUids.length || !customer.name || !customer.phone || !customer.city || !customer.address || !['COD','RAAST'].includes(paymentMethod)) return res.status(400).json({ error: 'INVALID_ORDER' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const rows = await client.query(`SELECT item_uid,brand,model,size,condition_grade,price_pkr
      FROM inventory_items WHERE item_uid=ANY($1::text[]) AND status='RESERVED' AND reserved_by=$2 AND reserved_until>now()
      ORDER BY item_uid FOR UPDATE`, [itemUids,sessionId]);
    if (rows.rowCount !== itemUids.length) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'RESERVATION_EXPIRED_OR_NOT_OWNED' }); }
    const subtotal = rows.rows.reduce((sum,row) => sum + Number(row.price_pkr), 0);
    const code = typeof req.body?.couponCode === 'string' && req.body.couponCode.trim() ? req.body.couponCode.trim().toUpperCase() : null;
    let discount = 0;
    if (code) {
      const coupon = await client.query("SELECT discount_percent FROM store_coupons WHERE code=$1 AND active=TRUE AND (starts_at IS NULL OR starts_at<=now()) AND (ends_at IS NULL OR ends_at>=now()) AND minimum_subtotal_pkr<=$2 FOR SHARE", [code,subtotal]);
      if (!coupon.rowCount) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'COUPON_INVALID' }); }
      discount = Math.round(subtotal * Number(coupon.rows[0].discount_percent) / 100);
    }
    const total = subtotal - discount;
    const orderNo = `FML-${new Date().getFullYear()}-${randomUUID().replaceAll('-','').slice(0,4).toUpperCase()}`;
    const paymentStatus = paymentMethod === 'RAAST' ? 'PENDING' : 'COD_DUE';
    const inserted = await client.query(`INSERT INTO store_orders(order_no,customer_name,phone,email,city,address,delivery_notes,payment_method,coupon_code,subtotal_pkr,discount_pkr,total_pkr,payment_status,status)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'PENDING') RETURNING id,created_at`, [orderNo,customer.name,customer.phone,customer.email||null,customer.city,customer.address,customer.notes||null,paymentMethod,code,subtotal,discount,total,paymentStatus]);
    const orderId = inserted.rows[0].id;
    const itemStatus: StockStatus = paymentMethod === 'RAAST' ? 'PENDING_VERIFICATION' : 'SOLD';
    for (const row of rows.rows) {
      await client.query('INSERT INTO store_order_items(order_id,item_uid,unit_price_pkr,brand,model,size,condition_grade) VALUES($1,$2,$3,$4,$5,$6,$7)', [orderId,row.item_uid,row.price_pkr,row.brand,row.model,String(row.size),row.condition_grade]);
      await client.query('UPDATE inventory_items SET status=$2,reserved_by=NULL,reserved_until=NULL,updated_at=now() WHERE item_uid=$1', [row.item_uid,itemStatus]);
      await client.query("UPDATE store_reservations SET status='CONVERTED',order_id=$2 WHERE item_uid=$1 AND status='ACTIVE' AND reserved_by=$3", [row.item_uid,orderId,sessionId]);
    }
    await client.query('COMMIT');
    for (const row of rows.rows) publishStock(row.item_uid,itemStatus);
    publishStoreEvent({ type:'order:created',order_no:orderNo,orderNo,customer_name:customer.name,customerName:customer.name,city:customer.city,payment_method:paymentMethod,paymentMethod,total_pkr:total,totalPkr:total,status:'PENDING',created_at:inserted.rows[0].created_at,createdAt:inserted.rows[0].created_at });
    return res.status(201).json({ orderNo,customer:{name:customer.name,phone:customer.phone,email:customer.email||null,city:customer.city,address:customer.address,notes:customer.notes||null},paymentMethod,paymentStatus,subtotalPkr:subtotal,discountPkr:discount,totalPkr:total,status:'PENDING',createdAt:inserted.rows[0].created_at,items:rows.rows.map(row=>({itemUid:row.item_uid,brand:row.brand,model:row.model,size:String(row.size),conditionGrade:row.condition_grade,pricePkr:Number(row.price_pkr)})) });
  } catch (error) { await client.query('ROLLBACK').catch(() => undefined); return sendFailure(res,error); }
  finally { client.release(); }
});
app.get('/api/orders/:orderNo', async (req,res) => {
  try {
    const result = await pool.query(`SELECT o.order_no,o.status,o.tracking_note,o.city,o.subtotal_pkr::float AS subtotal_pkr,o.discount_pkr::float AS discount_pkr,o.total_pkr::float AS total_pkr,o.created_at,i.item_uid AS uid,i.brand,i.model,i.size AS eur_size,i.unit_price_pkr::float AS price_pkr FROM store_orders o JOIN store_order_items i ON i.order_id=o.id WHERE o.order_no=$1 ORDER BY i.item_uid`, [req.params.orderNo]);
    if (!result.rowCount) return res.status(404).json({error:'ORDER_NOT_FOUND'});
    const first=result.rows[0];
    return res.json({orderNo:first.order_no,order_no:first.order_no,status:first.status,trackingNote:first.tracking_note,tracking_note:first.tracking_note,city:first.city,subtotalPkr:first.subtotal_pkr,subtotal_pkr:first.subtotal_pkr,discountPkr:first.discount_pkr,discount_pkr:first.discount_pkr,totalPkr:first.total_pkr,total_pkr:first.total_pkr,createdAt:first.created_at,created_at:first.created_at,items:result.rows.map(row=>({itemUid:row.uid,uid:row.uid,brand:row.brand,model:row.model,size:String(row.eur_size),eur_size:String(row.eur_size),pricePkr:row.price_pkr,price_pkr:row.price_pkr}))});
  } catch(error) { return sendFailure(res,error); }
});
app.get('/api/admin/orders', authenticate, allow('ADMIN','EMPLOYEE'), async (_req,res) => {
  try {
    const result = await pool.query(`SELECT o.order_no AS "orderNo",o.customer_name AS "customerName",o.phone,o.email,o.city,o.address,o.delivery_notes AS "deliveryNotes",o.payment_method AS "paymentMethod",o.payment_status AS "paymentStatus",o.subtotal_pkr::float AS "subtotalPkr",o.discount_pkr::float AS "discountPkr",o.total_pkr::float AS "totalPkr",o.status,o.tracking_note AS "trackingNote",o.created_at AS "createdAt",o.updated_at AS "updatedAt",
      COALESCE((SELECT json_agg(json_build_object('itemUid',oi.item_uid,'brand',oi.brand,'model',oi.model,'size',oi.size,'conditionGrade',oi.condition_grade,'pricePkr',oi.unit_price_pkr) ORDER BY oi.item_uid) FROM store_order_items oi WHERE oi.order_id=o.id),'[]'::json) AS items
      FROM store_orders o ORDER BY o.created_at DESC`);
    return res.json(result.rows);
  } catch(error) { return sendFailure(res,error); }
});
app.get('/api/admin/orders/:orderNo', authenticate, allow('ADMIN','EMPLOYEE'), async (req,res) => {
  try {
    const r=await pool.query(`SELECT o.order_no AS "orderNo",o.customer_name AS "customerName",o.phone,o.email,o.city,o.address,o.delivery_notes AS "deliveryNotes",o.payment_method AS "paymentMethod",o.payment_status AS "paymentStatus",o.subtotal_pkr::float AS "subtotalPkr",o.discount_pkr::float AS "discountPkr",o.total_pkr::float AS "totalPkr",o.status,o.tracking_note AS "trackingNote",o.created_at AS "createdAt",
      COALESCE((SELECT json_agg(json_build_object('itemUid',oi.item_uid,'brand',oi.brand,'model',oi.model,'size',oi.size,'conditionGrade',oi.condition_grade,'pricePkr',oi.unit_price_pkr) ORDER BY oi.item_uid) FROM store_order_items oi WHERE oi.order_id=o.id),'[]'::json) AS items
      FROM store_orders o WHERE o.order_no=$1`,[String(req.params.orderNo)]);
    return r.rowCount?res.json(r.rows[0]):res.status(404).json({error:'ORDER_NOT_FOUND'});
  }catch(e){return sendFailure(res,e);}
});
app.patch('/api/admin/orders/:orderNo/status', authenticate, allow('ADMIN','EMPLOYEE'), async (req,res) => {
  const nextStatus = typeof req.body?.status === 'string' ? req.body.status.toUpperCase() : '';
  const action = typeof req.body?.action === 'string' ? req.body.action.toUpperCase() : '';
  const trackingNote = typeof req.body?.trackingNote === 'string' ? req.body.trackingNote.trim().slice(0,500) : null;
  const actor = (req as AuthRequest).user!.email;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const order = await client.query('SELECT id,order_no,status,payment_method,payment_status,total_pkr::float AS total_pkr FROM store_orders WHERE order_no=$1 FOR UPDATE', [req.params.orderNo]);
    if (!order.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({error:'ORDER_NOT_FOUND'}); }
    const current = order.rows[0];
    if (action === 'CONFIRM_PAYMENT') {
      if (current.payment_method !== 'RAAST' || current.payment_status === 'PAID') { await client.query('ROLLBACK'); return res.status(409).json({error:'PAYMENT_NOT_PENDING'}); }
      const paymentUpdate = await client.query("UPDATE store_orders SET payment_status='PAID',tracking_note=COALESCE($2,tracking_note),updated_at=now() WHERE id=$1 RETURNING updated_at,tracking_note", [current.id,trackingNote]);
      await client.query("INSERT INTO store_payment_events(order_id,event_type,amount_pkr,created_by) VALUES($1,'RAAST_PAYMENT_CONFIRMED',$2,$3) ON CONFLICT(order_id,event_type) DO NOTHING", [current.id,current.total_pkr,actor]);
      const sold = await client.query("UPDATE inventory_items i SET status='SOLD',updated_at=now() FROM store_order_items oi WHERE oi.order_id=$1 AND oi.item_uid=i.item_uid AND i.status='PENDING_VERIFICATION' RETURNING i.item_uid", [current.id]);
      await client.query('COMMIT');
      for (const row of sold.rows) publishStock(row.item_uid,'SOLD');
      publishStoreEvent({type:'order:updated',order_no:current.order_no,orderNo:current.order_no,status:current.status,payment_status:'PAID',paymentStatus:'PAID',tracking_note:paymentUpdate.rows[0].tracking_note,trackingNote:paymentUpdate.rows[0].tracking_note,updated_at:paymentUpdate.rows[0].updated_at,updatedAt:paymentUpdate.rows[0].updated_at});
      return res.json({orderNo:current.order_no,status:current.status,paymentStatus:'PAID',trackingNote:paymentUpdate.rows[0].tracking_note,updatedAt:paymentUpdate.rows[0].updated_at});
    }
    // Normalize legacy rows too, so an API process running across a migration
    // boundary can still progress an order that was previously CONFIRMED.
    const currentStatus = current.status === 'CONFIRMED' ? 'PENDING' : current.status === 'DELIVERED' ? 'COMPLETED' : current.status;
    const valid = ['PENDING','PACKING','DISPATCHED','COMPLETED','CANCELLED','RETURNED'];
    const transitions:Record<string,string[]> = {PENDING:['PACKING','CANCELLED'],PACKING:['DISPATCHED','CANCELLED','RETURNED'],DISPATCHED:['COMPLETED','CANCELLED','RETURNED'],COMPLETED:['RETURNED']};
    if (!valid.includes(nextStatus) || nextStatus === currentStatus || (!(transitions[currentStatus] || []).includes(nextStatus))) { await client.query('ROLLBACK'); return res.status(409).json({error:'INVALID_ORDER_STATUS_TRANSITION',currentStatus,requestedStatus:nextStatus}); }
    if (nextStatus === 'PACKING' && current.payment_method === 'RAAST' && current.payment_status !== 'PAID') { await client.query('ROLLBACK'); return res.status(409).json({error:'RAAST_PAYMENT_NOT_CONFIRMED'}); }
    if (nextStatus === 'RETURNED' || nextStatus === 'CANCELLED') {
      const guarantee = await client.query("SELECT created_at > now()-interval '4 days' AS eligible FROM store_orders WHERE id=$1", [current.id]);
      if (!guarantee.rows[0]?.eligible) { await client.query('ROLLBACK'); return res.status(409).json({error:'RETURN_GUARANTEE_EXPIRED'}); }
    }
    const updated = await client.query('UPDATE store_orders SET status=$2,tracking_note=COALESCE($3,tracking_note),updated_at=now(),payment_status=CASE WHEN $2=\'COMPLETED\' AND payment_method=\'COD\' THEN \'PAID\' ELSE payment_status END WHERE id=$1 RETURNING updated_at,payment_status,tracking_note', [current.id,nextStatus,trackingNote]);
    const restocked = nextStatus === 'CANCELLED' || nextStatus === 'RETURNED'
      ? await client.query("UPDATE inventory_items i SET status='IN_STOCK',reserved_by=NULL,reserved_until=NULL,updated_at=now() FROM store_order_items oi WHERE oi.order_id=$1 AND oi.item_uid=i.item_uid RETURNING i.item_uid", [current.id])
      : { rows: [] as Array<{item_uid:string}> };
    if (nextStatus === 'COMPLETED' && current.payment_method === 'COD') await client.query("INSERT INTO store_payment_events(order_id,event_type,amount_pkr,created_by) VALUES($1,'COD_COLLECTED',$2,$3) ON CONFLICT(order_id,event_type) DO NOTHING", [current.id,current.total_pkr,actor]);
    await client.query('COMMIT');
    for (const row of restocked.rows) publishStock(row.item_uid,'IN_STOCK');
    publishStoreEvent({type:'order:updated',order_no:current.order_no,orderNo:current.order_no,status:nextStatus,tracking_note:updated.rows[0].tracking_note,trackingNote:updated.rows[0].tracking_note,payment_status:updated.rows[0].payment_status,paymentStatus:updated.rows[0].payment_status,updated_at:updated.rows[0].updated_at,updatedAt:updated.rows[0].updated_at});
    return res.json({orderNo:current.order_no,status:nextStatus,paymentStatus:updated.rows[0].payment_status,trackingNote:updated.rows[0].tracking_note,updatedAt:updated.rows[0].updated_at});
  } catch(error) { await client.query('ROLLBACK').catch(() => undefined); return sendFailure(res,error); }
  finally { client.release(); }
});
app.get('/api/store/orders/:orderNo', async (req,res) => {
  try {
    const result = await pool.query(`SELECT o.order_no,o.status,o.tracking_note,o.city,o.subtotal_pkr::float AS subtotal_pkr,o.discount_pkr::float AS discount_pkr,o.total_pkr::float AS total_pkr,o.created_at,i.item_uid AS uid,i.brand,i.model,i.size AS eur_size,i.unit_price_pkr::float AS price_pkr FROM store_orders o JOIN store_order_items i ON i.order_id=o.id WHERE o.order_no=$1 ORDER BY i.item_uid`, [req.params.orderNo]);
    if (!result.rowCount) return res.status(404).json({error:'ORDER_NOT_FOUND'});
    const first=result.rows[0]; return res.json({order_no:first.order_no,status:first.status,tracking_note:first.tracking_note,city:first.city,subtotal_pkr:first.subtotal_pkr,discount_pkr:first.discount_pkr,total_pkr:first.total_pkr,created_at:first.created_at,items:result.rows.map(row=>({uid:row.uid,brand:row.brand,model:row.model,eur_size:String(row.eur_size),price_pkr:row.price_pkr}))});
  } catch(error) { return sendFailure(res,error); }
});
app.get('/api/inventory', authenticate, async (_req, res) => {
  try {
    const result = await pool.query(`SELECT item_uid AS "itemUid", sku, brand, model, size, color,
      condition_grade AS "conditionGrade", status, unit_cost_pkr AS "unitCostPkr",
      price_pkr AS "pricePkr", bin_location AS "binLocation", image_urls AS "imageUrls",
      COUNT(*) FILTER (WHERE status='IN_STOCK') OVER (PARTITION BY sku)::integer AS "availableQuantity"
      FROM inventory_items ORDER BY updated_at DESC, item_uid`);
    return res.json(result.rows as InventoryCatalogItem[]);
  } catch (error) { return sendFailure(res, error); }
});
app.get('/api/inventory/:itemUid', authenticate, async (req, res) => {
  try {
    const uid = String(req.params.itemUid).trim();
    const expired = await pool.query("UPDATE inventory_items SET status='IN_STOCK',reserved_by=NULL,reserved_until=NULL,updated_at=now() WHERE item_uid=$1 AND status='RESERVED' AND reserved_until IS NOT NULL AND reserved_until<=now() RETURNING item_uid", [uid]);
    if (expired.rowCount) {
      await pool.query("UPDATE store_reservations SET status='EXPIRED' WHERE item_uid=$1 AND status='ACTIVE' AND expires_at<=now()", [uid]);
      publishStock(uid, 'IN_STOCK');
    }
    const result = await pool.query(`SELECT item_uid AS "itemUid", sku, brand, model, size, color,
      condition_grade AS "conditionGrade", status, unit_cost_pkr AS "unitCostPkr",
      price_pkr AS "pricePkr", bin_location AS "binLocation", image_urls AS "imageUrls",
      COUNT(*) FILTER (WHERE status='IN_STOCK') OVER (PARTITION BY sku)::integer AS "availableQuantity"
      FROM inventory_items WHERE item_uid=$1`, [uid]);
    if (!result.rowCount) return res.status(404).json({ error: 'ITEM_NOT_FOUND', message: 'No inventory item matches this UID.' });
    return res.json(result.rows[0] as InventoryCatalogItem);
  } catch (error) { return sendFailure(res, error); }
});
app.patch('/api/inventory/:itemUid/status', authenticate, allow('ADMIN'), async (req, res) => {
  const itemUid = String(req.params.itemUid);
  const status = req.body?.status;
  if (status !== 'IN_STOCK' && status !== 'RESERVED' && status !== 'SOLD') return res.status(400).json({ error: 'INVALID_STOCK_STATUS' });
  try {
    const result = await pool.query('UPDATE inventory_items SET status=$2, updated_at=now() WHERE item_uid=$1 RETURNING item_uid', [itemUid, status]);
    if (!result.rowCount) return res.status(404).json({ error: 'NOT_FOUND' });
    publishStock(itemUid, status);
    return res.status(204).end();
  } catch (error) { return sendFailure(res, error); }
});

// Admin operations share the same PostgreSQL pool and response conventions as sales.
const inventorySelect = `item_uid AS "itemUid",sku,brand,model,size,color,condition_grade AS "conditionGrade",status,unit_cost_pkr AS "unitCostPkr",price_pkr AS "pricePkr",bin_location AS "binLocation",category,image_urls AS "imageUrls",alias,class_silhouette AS "classSilhouette",supplier,active,sale_discount_percent AS "saleDiscountPercent",qr_payload AS "qrPayload",qr_verification_code AS "qrVerificationCode"`;
const validUid = (uid: string) => /^FM-LX-[A-Z0-9]{4}-[A-Z0-9]{3}$/i.test(uid);
const adminPage = (req: Request) => ({ limit: Math.min(200, Math.max(1, Number(req.query.limit) || 50)), offset: Math.max(0, Number(req.query.offset) || 0), search: typeof req.query.search === 'string' ? req.query.search.trim() : '' });
type ItemQrRow = { itemUid: string; qrPayload: string | null; qrVerificationCode: string | null };
async function ensureItemQr(item: ItemQrRow) {
  let code = item.qrVerificationCode || randomUUID();
  let payload = item.qrPayload;
  if (!payload) {
    const apiBase = (process.env.PUBLIC_API_URL || 'https://fm-luxe-backend.vercel.app').replace(/\/$/, '');
    const verificationUrl = `${apiBase}/api/items/verify/${encodeURIComponent(item.itemUid)}?code=${encodeURIComponent(code)}`;
    payload = JSON.stringify({ uid: item.itemUid, verificationUrl, code });
    await pool.query('UPDATE inventory_items SET qr_verification_code=$2,qr_payload=$3 WHERE item_uid=$1 AND qr_payload IS NULL', [item.itemUid, code, payload]);
    const saved = await pool.query('SELECT qr_payload AS "qrPayload",qr_verification_code AS "qrVerificationCode" FROM inventory_items WHERE item_uid=$1', [item.itemUid]);
    payload = saved.rows[0]?.qrPayload || payload;
    code = saved.rows[0]?.qrVerificationCode || code;
  }
  const finalPayload = payload || JSON.stringify({ uid: item.itemUid, code });
  return { qrPayload: finalPayload, qrVerificationCode: code, qrDataUrl: await QRCode.toDataURL(finalPayload, { errorCorrectionLevel: 'H', margin: 1, width: 220 }), qrSvg: await QRCode.toString(finalPayload, { type: 'svg', errorCorrectionLevel: 'H', margin: 1 }) };
}
app.get('/api/items/verify/:uid', async (req, res) => {
  try {
    const result = await pool.query(`SELECT item_uid AS "itemUid",brand,model,size,condition_grade AS "conditionGrade",status FROM inventory_items WHERE item_uid=$1 AND qr_verification_code=$2`, [req.params.uid, String(req.query.code || '')]);
    return result.rowCount ? res.json({ verified: true, item: result.rows[0] }) : res.status(404).json({ verified: false, error: 'ITEM_VERIFICATION_FAILED' });
  } catch (error) { return sendFailure(res, error); }
});
app.get('/api/items', authenticate, allow('ADMIN'), async (req, res) => {
  try {
    const { limit, offset, search } = adminPage(req);
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const result = await pool.query(`SELECT ${inventorySelect} FROM inventory_items WHERE ($1='' OR concat_ws(' ',item_uid,sku,brand,model,category,alias,supplier) ILIKE '%'||$1||'%') AND ($2='' OR status=$2) AND ($3='' OR category=$3) ORDER BY updated_at DESC LIMIT $4 OFFSET $5`, [search, status, category, limit, offset]);
    const rows = await Promise.all(result.rows.map(async row => ({ ...row, ...(await ensureItemQr(row as ItemQrRow)) })));
    return res.json(rows);
  } catch (error) { return sendFailure(res, error); }
});
app.get('/api/items/:uid', authenticate, allow('ADMIN'), async (req, res) => {
  try {
    const result = await pool.query(`SELECT ${inventorySelect} FROM inventory_items WHERE item_uid=$1`, [req.params.uid]);
    if (!result.rowCount) return res.status(404).json({ error: 'ITEM_NOT_FOUND' });
    const item = result.rows[0];
    return res.json({ ...item, ...(await ensureItemQr(item as ItemQrRow)) });
  } catch (error) { return sendFailure(res, error); }
});
app.post('/api/items', authenticate, allow('ADMIN'), async (req, res) => {
  const parsed = ItemMasterRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_ITEM', details: parsed.error.flatten() });
  const item = parsed.data;
  const itemUid = item.itemUid || `FM-LX-${randomUUID().replaceAll('-', '').slice(0, 4).toUpperCase()}-${randomUUID().replaceAll('-', '').slice(0, 3).toUpperCase()}`;
  const qrVerificationCode = randomUUID();
  const apiBase = (process.env.PUBLIC_API_URL || 'https://fm-luxe-backend.vercel.app').replace(/\/$/, '');
  const qrPayload = JSON.stringify({ uid: itemUid, verificationUrl: `${apiBase}/api/items/verify/${encodeURIComponent(itemUid)}?code=${encodeURIComponent(qrVerificationCode)}`, code: qrVerificationCode });
  try {
    await pool.query('INSERT INTO item_categories(name) VALUES($1) ON CONFLICT(name) DO NOTHING', [item.category]);
    const result = await pool.query(`INSERT INTO inventory_items(item_uid,sku,brand,model,size,color,condition_grade,status,unit_cost_pkr,price_pkr,sale_price_pkr,bin_location,category,alias,class_silhouette,supplier,active,sale_discount_percent,qr_payload,qr_verification_code)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::integer,$10::numeric,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING ${inventorySelect}`,
    [itemUid,item.sku,item.brand,item.model,item.size,item.color,item.conditionGrade,item.status,item.unitCostPkr,item.pricePkr,item.binLocation,item.category,item.alias,item.classSilhouette,item.supplier,item.active,item.saleDiscountPercent,qrPayload,qrVerificationCode]);
    const qrDataUrl = await QRCode.toDataURL(qrPayload, { errorCorrectionLevel: 'H', margin: 1, width: 220 });
    const qrSvg = await QRCode.toString(qrPayload, { type: 'svg', errorCorrectionLevel: 'H', margin: 1 });
    if (item.status === 'IN_STOCK' || item.status === 'RESERVED' || item.status === 'SOLD') publishStock(itemUid, item.status);
    return res.status(201).json({ ...result.rows[0], qrPayload, qrVerificationCode, qrDataUrl, qrSvg });
  } catch (error) {
    if ((error as { code?: string }).code === '23505') return res.status(409).json({ error: 'UID_EXISTS', message: 'This UID already exists. Choose another UID.' });
    return sendFailure(res, error);
  }
});
app.patch('/api/items/:uid', authenticate, allow('ADMIN'), async (req, res) => {
  const fields: Record<string, string> = { sku:'sku',brand:'brand',model:'model',size:'size',color:'color',conditionGrade:'condition_grade',status:'status',unitCostPkr:'unit_cost_pkr',pricePkr:'price_pkr',binLocation:'bin_location',category:'category',alias:'alias',classSilhouette:'class_silhouette',supplier:'supplier',active:'active',saleDiscountPercent:'sale_discount_percent' };
  const entries = Object.entries(req.body || {}).filter(([key]) => key in fields);
  if (!entries.length) return res.status(400).json({ error: 'NO_FIELDS' });
  try {
    const category = entries.find(([key]) => key === 'category')?.[1];
    if (typeof category === 'string' && category.trim()) await pool.query('INSERT INTO item_categories(name) VALUES($1) ON CONFLICT(name) DO NOTHING', [category.trim()]);
    const values = [req.params.uid, ...entries.map(([,value]) => value)];
    const set = entries.map(([key], index) => `${fields[key]}=$${index + 2}`).join(',');
    const result = await pool.query(`UPDATE inventory_items SET ${set},updated_at=now() WHERE item_uid=$1 RETURNING ${inventorySelect}`, values);
    if (!result.rowCount) return res.status(404).json({ error: 'ITEM_NOT_FOUND' });
    const item = result.rows[0];
    publishStock(item.itemUid, item.status);
    return res.json({ ...item, ...(await ensureItemQr(item as ItemQrRow)) });
  } catch (error) { return sendFailure(res, error); }
});
app.get('/api/admin/categories', authenticate, allow('ADMIN'), async (req,res) => {
  try { const {limit,offset,search}=adminPage(req); const r=await pool.query(`SELECT c.id,c.name,c.description,c.created_at AS "createdAt",c.updated_at AS "updatedAt",count(i.item_uid)::int AS "itemCount" FROM item_categories c LEFT JOIN inventory_items i ON i.category=c.name WHERE ($1='' OR c.name ILIKE '%'||$1||'%' OR c.description ILIKE '%'||$1||'%') GROUP BY c.id ORDER BY c.name LIMIT $2 OFFSET $3`,[search,limit,offset]); return res.json(r.rows); } catch(e){return sendFailure(res,e);}
});
app.post('/api/admin/categories', authenticate, allow('ADMIN'), async (req,res) => {
  const name=typeof req.body?.name==='string'?req.body.name.trim():''; if(!name||name.length>100)return res.status(400).json({error:'INVALID_CATEGORY'});
  try { const r=await pool.query('INSERT INTO item_categories(name,description) VALUES($1,$2) RETURNING id,name,description,created_at AS "createdAt",updated_at AS "updatedAt"',[name,req.body.description||null]); return res.status(201).json({...r.rows[0],itemCount:0}); } catch(e){if((e as {code?:string}).code==='23505')return res.status(409).json({error:'CATEGORY_EXISTS'});return sendFailure(res,e);}
});
app.patch('/api/admin/categories/:id', authenticate, allow('ADMIN'), async (req,res) => {
  const name=typeof req.body?.name==='string'?req.body.name.trim():''; if(!name||name.length>100)return res.status(400).json({error:'INVALID_CATEGORY'});
  const client=await pool.connect(); try{await client.query('BEGIN');const old=await client.query('SELECT name FROM item_categories WHERE id=$1 FOR UPDATE',[req.params.id]);if(!old.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'CATEGORY_NOT_FOUND'});}await client.query('UPDATE inventory_items SET category=$2,updated_at=now() WHERE category=$1',[old.rows[0].name,name]);const r=await client.query('UPDATE item_categories SET name=$2,description=$3,updated_at=now() WHERE id=$1 RETURNING id,name,description,updated_at AS "updatedAt"',[req.params.id,name,req.body.description||null]);await client.query('COMMIT');return res.json({...r.rows[0],itemCount:(await pool.query('SELECT count(*)::int AS n FROM inventory_items WHERE category=$1',[name])).rows[0].n});}catch(e){await client.query('ROLLBACK').catch(()=>undefined);return sendFailure(res,e);}finally{client.release();}
});
app.delete('/api/admin/categories/:id', authenticate, allow('ADMIN'), async (req,res) => {try{const r=await pool.query('DELETE FROM item_categories c WHERE c.id=$1 AND NOT EXISTS(SELECT 1 FROM inventory_items i WHERE i.category=c.name) RETURNING c.id',[req.params.id]);if(r.rowCount)return res.status(204).end();const exists=await pool.query('SELECT 1 FROM item_categories WHERE id=$1',[req.params.id]);return exists.rowCount?res.status(409).json({error:'CATEGORY_IN_USE'}):res.status(404).json({error:'CATEGORY_NOT_FOUND'});}catch(e){return sendFailure(res,e);}});
app.get('/api/admin/items', authenticate, allow('ADMIN'), async (req,res)=>{try{const {limit,offset,search}=adminPage(req);const status=typeof req.query.status==='string'?req.query.status:'';const r=await pool.query(`SELECT ${inventorySelect} FROM inventory_items WHERE ($1='' OR concat_ws(' ',item_uid,sku,brand,model,category) ILIKE '%'||$1||'%') AND ($2='' OR status=$2) ORDER BY updated_at DESC LIMIT $3 OFFSET $4`,[search,status,limit,offset]);return res.json(r.rows);}catch(e){return sendFailure(res,e);}});
app.get('/api/admin/items/:uid', authenticate, allow('ADMIN'), async (req,res)=>{try{const r=await pool.query(`SELECT ${inventorySelect} FROM inventory_items WHERE item_uid=$1`,[req.params.uid]);return r.rowCount?res.json(r.rows[0]):res.status(404).json({error:'ITEM_NOT_FOUND'});}catch(e){return sendFailure(res,e);}});
app.post('/api/admin/items', authenticate, allow('ADMIN'), async(req,res)=>{const x=req.body||{};const uid=String(x.itemUid||'').trim().toUpperCase();if(!validUid(uid)||!x.sku||!x.brand||!x.model||!x.size||!x.conditionGrade||!x.category||!Number.isFinite(Number(x.pricePkr))||Number(x.pricePkr)<0)return res.status(400).json({error:'INVALID_ITEM'});try{const cat=await pool.query('SELECT 1 FROM item_categories WHERE name=$1',[x.category]);if(!cat.rowCount)return res.status(400).json({error:'INVALID_CATEGORY'});if(!/^(A|B|C|A\s*[•-]|B\s*[•-]|C\s*[•-])/i.test(String(x.conditionGrade)))return res.status(400).json({error:'INVALID_GRADE'});const r=await pool.query(`INSERT INTO inventory_items(item_uid,sku,brand,model,size,color,condition_grade,status,unit_cost_pkr,price_pkr,bin_location,category) VALUES($1,$2,$3,$4,$5,$6,$7,'IN_STOCK',$8,$9,$10,$11) RETURNING ${inventorySelect}`,[uid,x.sku,x.brand,x.model,String(x.size),x.color||'',x.conditionGrade,Number(x.unitCostPkr)||0,Number(x.pricePkr),x.binLocation||null,x.category]);publishStock(uid,'IN_STOCK');return res.status(201).json(r.rows[0]);}catch(e){if((e as {code?:string}).code==='23505')return res.status(409).json({error:'UID_OR_SKU_EXISTS'});return sendFailure(res,e);}});
app.patch('/api/admin/items/:uid', authenticate, allow('ADMIN'), async(req,res)=>{const allowed=['sku','brand','model','size','color','conditionGrade','unitCostPkr','pricePkr','binLocation','category'];const cols:Record<string,string>={sku:'sku',brand:'brand',model:'model',size:'size',color:'color',conditionGrade:'condition_grade',unitCostPkr:'unit_cost_pkr',pricePkr:'price_pkr',binLocation:'bin_location',category:'category'};const entries=Object.entries(req.body||{}).filter(([k])=>allowed.includes(k));if(!entries.length)return res.status(400).json({error:'NO_FIELDS'});try{if(entries.some(([k,v])=>k==='category'&&v)){const c=await pool.query('SELECT 1 FROM item_categories WHERE name=$1',[entries.find(([k])=>k==='category')?.[1]]);if(!c.rowCount)return res.status(400).json({error:'INVALID_CATEGORY'});}const vals=[req.params.uid,...entries.map(([,v])=>v)];const set=entries.map(([k],i)=>`${cols[k]}=$${i+2}`).join(',');const r=await pool.query(`UPDATE inventory_items SET ${set},updated_at=now() WHERE item_uid=$1 RETURNING ${inventorySelect}`,vals);return r.rowCount?res.json(r.rows[0]):res.status(404).json({error:'ITEM_NOT_FOUND'});}catch(e){return sendFailure(res,e);}});
app.patch('/api/admin/items/:uid/status', authenticate, allow('ADMIN'), async(req,res)=>{const uid=String(req.params.uid);const status=String(req.body?.status||'');if(!['IN_STOCK','RESERVED','SOLD','DAMAGED','QUARANTINED'].includes(status))return res.status(400).json({error:'INVALID_STOCK_STATUS'});try{const r=await pool.query('UPDATE inventory_items SET status=$2,updated_at=now() WHERE item_uid=$1 RETURNING item_uid',[uid,status]);if(!r.rowCount)return res.status(404).json({error:'ITEM_NOT_FOUND'});publishStock(uid,status as StockStatus);return res.json({itemUid:uid,status});}catch(e){return sendFailure(res,e);}});
app.get('/api/admin/stock-ledger', authenticate, allow('ADMIN'), async(req,res)=>{try{const {limit,offset,search}=adminPage(req);const type=typeof req.query.movement_type==='string'?req.query.movement_type:'';const uid=typeof req.query.uid==='string'?req.query.uid:'';const from=typeof req.query.from==='string'?req.query.from:null;const to=typeof req.query.to==='string'?req.query.to:null;const r=await pool.query(`SELECT sm.id,sm.item_uid AS "itemUid",sm.movement_type AS "movementType",sm.quantity_delta AS "quantityDelta",sm.reference_id AS "referenceId",sm.created_by AS "createdBy",sm.created_at AS "createdAt",sm.payload,i.brand,i.model FROM stock_movements sm LEFT JOIN inventory_items i ON i.item_uid=sm.item_uid WHERE ($1='' OR sm.item_uid=$1) AND ($2='' OR sm.movement_type=$2) AND ($3::timestamptz IS NULL OR sm.created_at >= $3) AND ($4::timestamptz IS NULL OR sm.created_at < $4::timestamptz+interval '1 day') AND ($5='' OR concat_ws(' ',sm.item_uid,sm.reference_id,sm.created_by,sm.movement_type,i.brand,i.model) ILIKE '%'||$5||'%') ORDER BY sm.created_at DESC LIMIT $6 OFFSET $7`,[uid,type,from,to,search,limit,offset]);return res.json(r.rows);}catch(e){return sendFailure(res,e);}});
app.get('/api/admin/reports/summary', authenticate, allow('ADMIN'), async(_req,res)=>{try{const r=await pool.query(`SELECT COALESCE((SELECT sum(total_pkr) FROM sales WHERE status='COMPLETED'),0)::float AS revenue_pkr,COALESCE((SELECT sum(si.unit_price_pkr) FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.status='COMPLETED'),0)::float AS sales_pkr,COALESCE((SELECT sum(i.unit_cost_pkr) FROM sale_items si JOIN sales s ON s.id=si.sale_id JOIN inventory_items i ON i.item_uid=si.item_uid WHERE s.status='COMPLETED'),0)::float AS cogs_pkr,(SELECT count(*) FROM store_orders WHERE status IN ('PENDING','PACKING','DISPATCHED'))::int AS pending_orders,(SELECT count(*) FROM inventory_items WHERE status='IN_STOCK')::int AS in_stock,(SELECT count(*) FROM inventory_items)::int AS total_items,(SELECT count(*) FROM sales WHERE created_at>=date_trunc('month',now()) AND status='COMPLETED')::int AS sales_count`);return res.json(r.rows[0]);}catch(e){return sendFailure(res,e);}});
app.get('/api/admin/settings', authenticate, allow('ADMIN'), async(_req,res)=>{try{const r=await pool.query("SELECT value FROM app_settings WHERE setting_key='desktop' ");return res.json(r.rows[0]?.value||{});}catch(e){return sendFailure(res,e);}});
app.put('/api/admin/settings', authenticate, allow('ADMIN'), async(req,res)=>{if(!req.body||typeof req.body!=='object'||Array.isArray(req.body))return res.status(400).json({error:'INVALID_SETTINGS'});try{const r=await pool.query("INSERT INTO app_settings(setting_key,value,updated_at,updated_by) VALUES('desktop',$1::jsonb,now(),$2) ON CONFLICT(setting_key) DO UPDATE SET value=EXCLUDED.value,updated_at=now(),updated_by=EXCLUDED.updated_by RETURNING value",[JSON.stringify(req.body),(req as AuthRequest).user?.email]);return res.json(r.rows[0].value);}catch(e){return sendFailure(res,e);}});

function authenticate(req: Request, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  const token = auth?.startsWith('Bearer ') ? auth.slice(7) : '';
  const user = token ? sessions.get(token) : undefined;
  if (!user || user.expiresAt <= Date.now()) {
    if (token) sessions.delete(token);
    return res.status(401).json({ error: 'UNAUTHENTICATED' });
  }
  (req as AuthRequest).user = user;
  (req as AuthRequest).bearer = token;
  return next();
}
function allow(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = (req as AuthRequest).user;
    if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });
    if (!roles.includes(user.role)) return res.status(403).json({ error: 'FORBIDDEN' });
    return next();
  };
}
function sendFailure(res: Response, error: unknown) {
  const value = error as { status?: number; code?: string; message?: string };
  if (value?.status === 409) return res.status(409).json({ error: value.code, message: value.message });
  console.error(error);
  return res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    ...(process.env.NODE_ENV !== 'production' && value?.message ? { message: value.message } : {}),
  });
}

app.post('/api/auth/login', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) return res.status(400).json({ error: 'EMAIL_AND_PASSWORD_REQUIRED' });
  try {
    const result = await pool.query('SELECT id, email, password_hash, role FROM users WHERE email = $1 AND active = TRUE', [email]);
    const row = result.rows[0] as { id: string; email: string; password_hash: string; role: Role } | undefined;
    if (!row || !(await bcrypt.compare(password, row.password_hash))) return res.status(401).json({ error: 'INVALID_CREDENTIALS' });
    const token = randomUUID();
    const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
    sessions.set(token, { id: row.id, email: row.email, role: row.role, expiresAt });
    return res.json({ token, user: { id: row.id, email: row.email, role: row.role }, expiresAt: new Date(expiresAt).toISOString() });
  } catch (error) { return sendFailure(res, error); }
});
app.post('/api/auth/logout', authenticate, (req, res) => {
  const auth = req as AuthRequest;
  if (auth.bearer) sessions.delete(auth.bearer);
  return res.status(204).end();
});
app.get('/api/auth/me', authenticate, (req, res) => {
  const { id, email, role } = (req as AuthRequest).user!;
  return res.json({ user: { id, email, role } });
});

app.get('/api/products', async (_req, res) => {
  try {
    const result = await pool.query('SELECT id, sku, name, size, color, quantity, price::float, status FROM products ORDER BY updated_at DESC LIMIT 200');
    return res.json(result.rows);
  } catch (error) { return sendFailure(res, error); }
});
app.post('/api/products', authenticate, allow('ADMIN'), async (req, res) => {
  const parsed = ProductSchema.omit({ id: true }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_PRODUCT', details: parsed.error.flatten() });
  try {
    const p = parsed.data;
    const result = await pool.query('INSERT INTO products (sku,name,size,color,quantity,price,status) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *', [p.sku,p.name,p.size,p.color,p.quantity,p.price,p.status]);
    return res.status(201).json(result.rows[0]);
  } catch (error) { return sendFailure(res, error); }
});
app.patch('/api/products/:id', authenticate, allow('ADMIN'), async (req, res) => {
  const parsed = ProductSchema.omit({ id: true }).partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_PRODUCT', details: parsed.error.flatten() });
  const updates = parsed.data;
  const fields = Object.entries(updates);
  if (!fields.length) return res.status(400).json({ error: 'NO_FIELDS' });
  try {
    const set = fields.map(([key], index) => `${key} = $${index + 2}`).join(', ');
    const result = await pool.query(`UPDATE products SET ${set}, updated_at = now() WHERE id = $1 RETURNING *`, [req.params.id, ...fields.map(([, value]) => value)]);
    return result.rowCount ? res.json(result.rows[0]) : res.status(404).json({ error: 'NOT_FOUND' });
  } catch (error) { return sendFailure(res, error); }
});
app.delete('/api/products/:id', authenticate, allow('ADMIN'), async (req, res) => {
  try { const result = await pool.query("UPDATE products SET status = 'archived', updated_at = now() WHERE id = $1", [req.params.id]); return result.rowCount ? res.status(204).end() : res.status(404).json({ error: 'NOT_FOUND' }); }
  catch (error) { return sendFailure(res, error); }
});

const adminModules = ['/api/purchases', '/api/purchase-history', '/api/purchase-returns', '/api/labels', '/api/ledger/audits', '/api/hardware/settings'];
for (const route of adminModules) app.use(route, authenticate, allow('ADMIN'));

app.get('/api/admin/purchases', authenticate, allow('ADMIN'), async (_req, res) => {
  try {
    const result = await pool.query(`SELECT p.purchase_no,p.created_at,p.supplier AS supplier_name,p.supplier_phone,p.source_type,p.payment_method,p.payment_status,p.notes,p.total_cost_pkr,p.paid_amount_pkr,GREATEST(p.total_cost_pkr-p.paid_amount_pkr,0) AS balance_due_pkr,p.qc_verified_by,
      COALESCE((SELECT json_agg(json_build_object('uid',i.item_uid,'brand',i.brand,'model',i.model,'eur_size',i.size,'condition_grade',i.condition_grade,'cost_pkr',pi.unit_cost_pkr,'retail_price_pkr',i.price_pkr) ORDER BY i.item_uid)
        FROM purchase_items pi LEFT JOIN inventory_items i ON i.item_uid=pi.item_uid WHERE pi.purchase_id=p.id),'[]'::json) AS items
      FROM purchases p ORDER BY p.created_at DESC`);
    return res.json(result.rows);
  } catch (error) { return sendFailure(res, error); }
});
app.get('/api/admin/purchases/:purchaseNo', authenticate, allow('ADMIN'), async (req, res) => {
  try {
    const result = await pool.query(`SELECT p.purchase_no,p.created_at,p.supplier AS supplier_name,p.supplier_phone,p.source_type,p.payment_method,p.payment_status,p.notes,p.total_cost_pkr,p.paid_amount_pkr,GREATEST(p.total_cost_pkr-p.paid_amount_pkr,0) AS balance_due_pkr,p.qc_verified_by,
      COALESCE((SELECT json_agg(json_build_object('uid',i.item_uid,'brand',i.brand,'model',i.model,'eur_size',i.size,'condition_grade',i.condition_grade,'cost_pkr',pi.unit_cost_pkr,'retail_price_pkr',i.price_pkr) ORDER BY i.item_uid)
        FROM purchase_items pi LEFT JOIN inventory_items i ON i.item_uid=pi.item_uid WHERE pi.purchase_id=p.id),'[]'::json) AS items
      FROM purchases p WHERE p.purchase_no=$1`, [req.params.purchaseNo]);
    if (!result.rowCount) return res.status(404).json({ error: 'PURCHASE_NOT_FOUND' });
    return res.json(result.rows[0]);
  } catch (error) { return sendFailure(res, error); }
});

app.get('/api/purchases', async (_req, res) => {
  try {
    const search = typeof _req.query.search === 'string' ? _req.query.search.trim() : '';
    const result = await pool.query(`SELECT p.id AS "purchaseId",p.purchase_no AS "purchaseNo",p.invoice_no AS "invoiceNo",p.status,p.posted,COALESCE(p.arrival_date::text,p.created_at::date::text) AS "date",p.print_counter AS "printCounter",p.godown,p.supplier AS "supplierName",p.supplier_phone AS "supplierPhone",p.invoice_ref AS "supplierInvoiceNo",p.supplier_invoice_date::text AS "supplierInvoiceDate",p.supplier_amount_pkr AS "supplierAmountPkr",p.grn_no AS "grnNo",p.ntn,p.notes AS remarks,p.print_balance AS "printBalance",p.discount_percent AS "discountPercent",p.flat_discount_pkr AS "flatDiscountPkr",p.misc_pkr AS "miscPkr",p.total_cost_pkr AS "totalPkr",
      COALESCE(json_agg(json_build_object('itemUid',i.item_uid,'itemCode',i.sku,'itemName',i.model,'brand',i.brand,'size',i.size,'conditionGrade',i.condition_grade,'quantity',pi.quantity,'purchasePricePkr',COALESCE(NULLIF(pi.purchase_price_pkr,0),pi.unit_cost_pkr),'discountPercent',pi.discount_percent,'discountPkr',pi.discount_pkr,'lineTotalPkr',CASE WHEN pi.purchase_price_pkr=0 AND pi.line_total_pkr=0 THEN pi.unit_cost_pkr ELSE pi.line_total_pkr END,'color',i.color,'category',i.category,'alias',i.alias,'classSilhouette',i.class_silhouette,'pricePkr',i.price_pkr,'status',i.status) ORDER BY i.item_uid) FILTER (WHERE pi.id IS NOT NULL),'[]'::json) AS items
      FROM purchases p LEFT JOIN purchase_items pi ON pi.purchase_id=p.id LEFT JOIN inventory_items i ON i.item_uid=pi.item_uid
      WHERE ($1='' OR concat_ws(' ',p.invoice_no,p.purchase_no,p.supplier,p.invoice_ref,p.grn_no,p.ntn) ILIKE '%'||$1||'%') GROUP BY p.id ORDER BY p.created_at DESC LIMIT 500`, [search]);
    return res.json(result.rows);
  } catch (error) { return sendFailure(res, error); }
});
app.get('/api/purchases/:invoiceNo', async (req, res) => {
  try {
    const result = await pool.query(`SELECT p.id AS "purchaseId",p.purchase_no AS "purchaseNo",p.invoice_no AS "invoiceNo",p.status,p.posted,COALESCE(p.arrival_date::text,p.created_at::date::text) AS "date",p.print_counter AS "printCounter",p.godown,p.supplier AS "supplierName",p.supplier_phone AS "supplierPhone",p.invoice_ref AS "supplierInvoiceNo",p.supplier_invoice_date::text AS "supplierInvoiceDate",p.supplier_amount_pkr AS "supplierAmountPkr",p.grn_no AS "grnNo",p.ntn,p.notes AS remarks,p.print_balance AS "printBalance",p.discount_percent AS "discountPercent",p.flat_discount_pkr AS "flatDiscountPkr",p.misc_pkr AS "miscPkr",p.total_cost_pkr AS "totalPkr",
      COALESCE(json_agg(json_build_object('itemUid',i.item_uid,'itemCode',i.sku,'itemName',i.model,'brand',i.brand,'size',i.size,'conditionGrade',i.condition_grade,'quantity',pi.quantity,'purchasePricePkr',COALESCE(NULLIF(pi.purchase_price_pkr,0),pi.unit_cost_pkr),'discountPercent',pi.discount_percent,'discountPkr',pi.discount_pkr,'lineTotalPkr',CASE WHEN pi.purchase_price_pkr=0 AND pi.line_total_pkr=0 THEN pi.unit_cost_pkr ELSE pi.line_total_pkr END,'color',i.color,'category',i.category,'alias',i.alias,'classSilhouette',i.class_silhouette,'pricePkr',i.price_pkr,'status',i.status) ORDER BY i.item_uid) FILTER (WHERE pi.id IS NOT NULL),'[]'::json) AS items
      FROM purchases p LEFT JOIN purchase_items pi ON pi.purchase_id=p.id LEFT JOIN inventory_items i ON i.item_uid=pi.item_uid WHERE p.invoice_no=$1 OR p.purchase_no=$1 GROUP BY p.id`, [req.params.invoiceNo]);
    return result.rowCount ? res.json(result.rows[0]) : res.status(404).json({ error: 'PURCHASE_NOT_FOUND' });
  } catch (error) { return sendFailure(res, error); }
});
app.post('/api/purchases/:invoiceNo/print', authenticate, allow('ADMIN'), async (req, res) => {
  try {
    const result = await pool.query('UPDATE purchases SET print_counter=print_counter+1 WHERE invoice_no=$1 OR purchase_no=$1 RETURNING print_counter AS "printCounter"', [req.params.invoiceNo]);
    return result.rowCount ? res.json(result.rows[0]) : res.status(404).json({ error: 'PURCHASE_NOT_FOUND' });
  } catch (error) { return sendFailure(res, error); }
});
app.get('/api/purchase-history/legacy', async (_req, res) => {
  try {
    const result = await pool.query(`SELECT p.id AS "purchaseId",p.supplier,p.invoice_ref AS "invoiceRef",p.arrival_date::text AS "arrivalDate",i.item_uid AS "itemUid",i.brand,i.model,i.size,i.condition_grade AS "conditionGrade",pi.unit_cost_pkr AS "unitCostPkr",p.total_cost_pkr AS "totalCostPkr",p.created_at AS "createdAt" FROM purchases p JOIN purchase_items pi ON pi.purchase_id=p.id JOIN inventory_items i ON i.item_uid=pi.item_uid WHERE p.status='RECEIVED' ORDER BY p.created_at DESC,i.item_uid LIMIT 500`);
    return res.json(result.rows as PurchaseRecord[]);
  } catch (error) { return sendFailure(res, error); }
});
const createPurchase: import('express').RequestHandler = async (req, res) => {
  const parsed = PurchaseRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_PURCHASE', details: parsed.error.flatten() });
  const purchase = parsed.data;
  const client = await pool.connect();
  try {
    const user = (req as AuthRequest).user!;
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [purchase.clientTxnId]);
    const existing = await client.query('SELECT id,purchase_no,invoice_no,total_cost_pkr FROM purchases WHERE client_txn_id=$1', [purchase.clientTxnId]);
    if (existing.rowCount) { await client.query('COMMIT'); return res.status(200).json({ purchaseId: existing.rows[0].id, purchaseNo: existing.rows[0].purchase_no, invoiceNo: existing.rows[0].invoice_no, itemCount: purchase.items.length, totalCostPkr: existing.rows[0].total_cost_pkr }); }
    const lineDiscounts = purchase.items.map(item => item.discountPkr || Math.round(item.unitCostPkr * item.discountPercent / 100));
    const lineTotals = purchase.items.map((item, index) => Math.max(0, item.unitCostPkr - lineDiscounts[index]));
    const lineSubtotal = lineTotals.reduce((sum, value) => sum + value, 0);
    const flatDiscount = purchase.flatDiscountPkr;
    const globalDiscount = Math.min(lineSubtotal, Math.round(lineSubtotal * purchase.discountPercent / 100) + flatDiscount);
    const totalCost = Math.max(0, lineSubtotal - globalDiscount + purchase.miscPkr + purchase.freightCostPkr + purchase.cleaningCostPkr);
    if (purchase.paidAmountPkr > totalCost) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'PAID_AMOUNT_EXCEEDS_TOTAL' }); }
    const paymentStatus = purchase.paidAmountPkr >= totalCost ? 'PAID' : purchase.paidAmountPkr > 0 ? 'PARTIAL' : 'UNPAID';
    const generated = await client.query("SELECT 'PUR-' || to_char(current_date,'YYYY') || '-' || lpad(nextval('purchase_no_seq')::text,4,'0') AS value");
    const purchaseNo = generated.rows[0].value as string;
    const invoiceNo = purchase.invoiceNo.trim() || purchaseNo;
    const created = await client.query(`INSERT INTO purchases
      (purchase_no,invoice_no,client_txn_id,supplier,supplier_phone,source_type,invoice_ref,arrival_date,total_cost_pkr,freight_cost_pkr,cleaning_cost_pkr,payment_method,payment_status,paid_amount_pkr,notes,qc_verified_by,created_by,godown,supplier_invoice_date,supplier_amount_pkr,grn_no,ntn,print_balance,discount_percent,flat_discount_pkr,misc_pkr,posted)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,TRUE) RETURNING id,purchase_no,invoice_no`,
      [purchaseNo,invoiceNo,purchase.clientTxnId,purchase.supplier,purchase.supplierPhone||null,purchase.sourceType,purchase.invoiceRef,purchase.arrivalDate,totalCost,purchase.freightCostPkr,purchase.cleaningCostPkr,purchase.paymentMethod,paymentStatus,purchase.paidAmountPkr,purchase.notes||null,purchase.qcVerified?user.email:null,user.email,purchase.godown,purchase.supplierInvoiceDate,purchase.supplierAmountPkr,purchase.grnNo||null,purchase.ntn||null,purchase.printBalance,purchase.discountPercent,purchase.flatDiscountPkr,purchase.miscPkr]);
    const purchaseId = created.rows[0].id as string;
    const freightPerItem = Math.floor(purchase.freightCostPkr / purchase.items.length);
    const freightRemainder = purchase.freightCostPkr % purchase.items.length;
    const cleaningPerItem = Math.floor(purchase.cleaningCostPkr / purchase.items.length);
    const cleaningRemainder = purchase.cleaningCostPkr % purchase.items.length;
    const miscPerItem = Math.floor(purchase.miscPkr / purchase.items.length);
    const miscRemainder = purchase.miscPkr % purchase.items.length;
    const globalDiscountPerItem = Math.floor(globalDiscount / purchase.items.length);
    const globalDiscountRemainder = globalDiscount % purchase.items.length;
    for (const [index, item] of purchase.items.entries()) {
      const landedCost = Math.max(0,lineTotals[index]-globalDiscountPerItem-(index<globalDiscountRemainder?1:0)+miscPerItem+(index<miscRemainder?1:0)+freightPerItem+(index<freightRemainder?1:0)+cleaningPerItem+(index<cleaningRemainder?1:0));
      const qrVerificationCode = randomUUID();
      const apiBase = (process.env.PUBLIC_API_URL || 'https://fm-luxe-backend.vercel.app').replace(/\/$/, '');
      const qrPayload = JSON.stringify({ uid:item.itemUid, verificationUrl:`${apiBase}/api/items/verify/${encodeURIComponent(item.itemUid)}?code=${encodeURIComponent(qrVerificationCode)}`, code:qrVerificationCode });
      if (item.existingItem) {
        const current = await client.query(`SELECT i.status,EXISTS(SELECT 1 FROM purchase_items pi WHERE pi.item_uid=i.item_uid) AS "alreadyPurchased" FROM inventory_items i WHERE i.item_uid=$1 FOR UPDATE`,[item.itemUid]);
        if (!current.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({error:'ITEM_NOT_FOUND',message:`Item ${item.itemUid} no longer exists.`}); }
        if (current.rows[0].alreadyPurchased || ['SOLD','RESERVED'].includes(current.rows[0].status)) { await client.query('ROLLBACK'); return res.status(409).json({error:'ITEM_NOT_PURCHASABLE',message:`Item ${item.itemUid} is already purchased, reserved, or sold.`}); }
        await client.query(`UPDATE inventory_items SET sku=$2,brand=$3,model=$4,size=$5,color=$6,condition_grade=$7,status='IN_STOCK',unit_cost_pkr=$8,price_pkr=$9::integer,sale_price_pkr=$9::numeric,bin_location=$10,category=NULLIF($11,''),alias=$12,class_silhouette=$13,supplier=$14,active=$15,qr_payload=COALESCE(qr_payload,$16),qr_verification_code=COALESCE(qr_verification_code,$17),updated_at=now() WHERE item_uid=$1`,[item.itemUid,item.sku,item.brand,item.model,item.size,item.color,item.conditionGrade,landedCost,item.pricePkr,item.binLocation||null,item.category,item.alias,item.classSilhouette,purchase.supplier,item.active,qrPayload,qrVerificationCode]);
      } else {
        await client.query(`INSERT INTO inventory_items
          (item_uid,sku,brand,model,size,color,condition_grade,status,unit_cost_pkr,price_pkr,sale_price_pkr,bin_location,category,alias,class_silhouette,supplier,active,qr_payload,qr_verification_code)
          VALUES ($1,$2,$3,$4,$5,$6,$7,'IN_STOCK',$8,$9::integer,$9::numeric,$10,NULLIF($11,''),$12,$13,$14,$15,$16,$17)`,
          [item.itemUid,item.sku,item.brand,item.model,item.size,item.color,item.conditionGrade,landedCost,item.pricePkr,item.binLocation||null,item.category,item.alias,item.classSilhouette,purchase.supplier,item.active,qrPayload,qrVerificationCode]);
      }
      const itemDiscount = lineDiscounts[index];
      await client.query('INSERT INTO purchase_items (id,purchase_id,item_uid,unit_cost_pkr,purchase_price_pkr,quantity,discount_percent,discount_pkr,line_total_pkr) VALUES ($1,$2,$3,$4,$5,1,$6,$7,$8)',
        [randomUUID(),purchaseId,item.itemUid,landedCost,item.unitCostPkr,item.discountPercent,itemDiscount,lineTotals[index]]);
      await client.query(`INSERT INTO stock_movements (id,client_txn_id,movement_type,item_uid,quantity_delta,delta,reference_id,payload,created_by)
        VALUES ($1,$2,'PURCHASE_IN',$3,1,1,$4,$5::jsonb,$6)`,
        [randomUUID(), randomUUID(), item.itemUid, invoiceNo, JSON.stringify({ purchaseId, invoiceNo, supplier: purchase.supplier }), user.email]);
    }
    await client.query('COMMIT');
    for (const item of purchase.items) publishStock(item.itemUid, 'IN_STOCK');
    return res.status(201).json({ purchaseId, purchaseNo: created.rows[0].purchase_no, invoiceNo:created.rows[0].invoice_no, itemCount: purchase.items.length, totalCostPkr: totalCost });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    const pgError = error as { code?: string; constraint?: string };
    if (pgError.code === '23505') return res.status(409).json({ error: 'DUPLICATE_ITEM_UID', message: 'One or more item UIDs already exist in inventory.' });
    return sendFailure(res, error);
  } finally { client.release(); }
};
app.post('/api/purchases', authenticate, allow('ADMIN'), createPurchase);
app.post('/api/admin/purchases', authenticate, allow('ADMIN'), createPurchase);
app.use('/api/admin/purchase-returns', authenticate, allow('ADMIN'), (req,res,next)=>{req.url=req.url.replace(/^\/api\/admin\/purchase-returns/,'/api/purchase-returns');next();});
app.get('/api/purchase-returns', authenticate, allow('ADMIN'), async (_req, res) => {
  try {
    const result = await pool.query(`SELECT pr.id AS "returnId", pr.purchase_id AS "purchaseId", pr.supplier,
      pr.debit_note_ref AS "debitNoteRef", pr.total_credit_pkr AS "totalCreditPkr", pr.reason,
      pri.item_uid AS "itemUid", i.brand, i.model, i.size, pri.debit_value_pkr AS "debitValuePkr",
      pr.created_at AS "createdAt"
      FROM purchase_returns pr JOIN purchase_return_items pri ON pri.purchase_return_id=pr.id
      JOIN inventory_items i ON i.item_uid=pri.item_uid ORDER BY pr.created_at DESC, pri.item_uid LIMIT 500`);
    return res.json(result.rows as PurchaseReturnRecord[]);
  } catch (error) { return sendFailure(res, error); }
});
app.post('/api/purchase-returns', authenticate, allow('ADMIN'), async (req, res) => {
  const parsed = PurchaseReturnRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_PURCHASE_RETURN', details: parsed.error.flatten() });
  const purchaseReturn = parsed.data;
  const client = await pool.connect();
  try {
    const user = (req as AuthRequest).user!;
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [purchaseReturn.clientTxnId]);
    const prior = await client.query('SELECT id,total_credit_pkr FROM purchase_returns WHERE client_txn_id=$1', [purchaseReturn.clientTxnId]);
    if (prior.rowCount) { await client.query('COMMIT'); return res.json({ returnId: prior.rows[0].id, totalCreditPkr: prior.rows[0].total_credit_pkr }); }
    const selected = await client.query(`SELECT i.item_uid,i.status,p.supplier FROM purchase_items pi
      JOIN purchases p ON p.id=pi.purchase_id JOIN inventory_items i ON i.item_uid=pi.item_uid
      WHERE pi.purchase_id=$1 AND i.item_uid=ANY($2::text[]) FOR UPDATE OF i`,
      [purchaseReturn.purchaseId, purchaseReturn.items.map(item => item.itemUid)]);
    if (selected.rowCount !== purchaseReturn.items.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'PURCHASE_ITEMS_MISMATCH', message: 'Select items that belong to this purchase.' });
    }
    const unavailable = selected.rows.find(row => row.status !== 'IN_STOCK');
    if (unavailable) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'ITEM_NOT_IN_STOCK', message: `Item ${unavailable.item_uid} cannot be returned because it is ${unavailable.status}.` });
    }
    const supplier = selected.rows[0].supplier as string;
    const totalCreditPkr = purchaseReturn.items.reduce((sum, item) => sum + item.debitValuePkr, 0);
    const created = await client.query(`INSERT INTO purchase_returns
      (client_txn_id,purchase_id,supplier,debit_note_ref,total_credit_pkr,reason,created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [purchaseReturn.clientTxnId, purchaseReturn.purchaseId, supplier, purchaseReturn.debitNoteRef, totalCreditPkr, purchaseReturn.reason, user.email]);
    const returnId = created.rows[0].id as string;
    for (const item of purchaseReturn.items) {
      await client.query(`INSERT INTO purchase_return_items (purchase_return_id,item_uid,debit_value_pkr,reason)
        VALUES ($1,$2,$3,$4)`, [returnId, item.itemUid, item.debitValuePkr, item.reason]);
      await client.query("UPDATE inventory_items SET status='RETURNED',updated_at=now() WHERE item_uid=$1", [item.itemUid]);
      await client.query(`INSERT INTO stock_movements
        (id,client_txn_id,movement_type,item_uid,quantity_delta,delta,reference_id,payload,created_by)
        VALUES ($1,$2,'PURCHASE_RETURN',$3,-1,-1,$4,$5::jsonb,$6)`,
        [randomUUID(), randomUUID(), item.itemUid, purchaseReturn.debitNoteRef ?? returnId,
          JSON.stringify({ purchaseReturnId: returnId, reason: item.reason }), user.email]);
    }
    await client.query('COMMIT');
    return res.status(201).json({ returnId, totalCreditPkr, itemCount: purchaseReturn.items.length });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    return sendFailure(res, error);
  } finally { client.release(); }
});

app.post('/api/sales', authenticate, allow('ADMIN', 'EMPLOYEE'), async (req, res) => {
  const parsed = CompleteSaleRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_SALE', details: parsed.error.flatten() });
  const client = await pool.connect();
  try {
    const user = (req as AuthRequest).user!;
    const sale = parsed.data;
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [sale.client_txn_id]);
    const prior = await client.query('SELECT metadata FROM sales WHERE client_txn_id = $1', [sale.client_txn_id]);
    if (prior.rowCount) { await client.query('COMMIT'); return res.json(prior.rows[0].metadata); }
    const items = await client.query('SELECT item_uid, sku, brand, model, size, status, price_pkr FROM inventory_items WHERE item_uid = ANY($1::text[]) FOR UPDATE', [sale.items.map(item => item.itemUid)]);
    if (items.rowCount !== sale.items.length) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'STATUS_MISMATCH', message: 'One or more item UIDs are missing from inventory.' }); }
    const byUid = new Map(items.rows.map(row => [row.item_uid as string, row]));
    const unavailable = sale.items.find(item => byUid.get(item.itemUid)?.status !== 'IN_STOCK');
    if (unavailable) {
      const status = byUid.get(unavailable.itemUid)?.status === 'SOLD' ? 'ALREADY_SOLD' : 'STATUS_MISMATCH';
      await client.query('ROLLBACK');
      return res.status(409).json({ error: status, message: `Item ${unavailable.itemUid} is ${byUid.get(unavailable.itemUid)?.status ?? 'missing'} in inventory.` });
    }
    const selectedUnits = new Set<string>();
    const expanded = [] as Array<{ itemUid: string; name: string; size: string; quantity: 1; unitPricePkr: number }>;
    const lines = [] as Array<{ itemUid: string; name: string; size: string; quantity: number; unitPricePkr: number; lineTotalPkr: number }>;
    for (const item of sale.items) {
      const base = byUid.get(item.itemUid)!;
      const stock = await client.query('SELECT item_uid, brand, model, size, price_pkr FROM inventory_items WHERE sku=$1 AND status=\'IN_STOCK\' ORDER BY item_uid FOR UPDATE', [base.sku]);
      const available = stock.rows.filter(row => !selectedUnits.has(row.item_uid as string));
      if (available.length < item.quantity) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'INSUFFICIENT_STOCK', itemUid: item.itemUid, available: available.length });
      }
      const chosen = [base, ...available.filter(row => row.item_uid !== base.item_uid)].filter(row => !selectedUnits.has(row.item_uid as string)).slice(0, item.quantity);
      for (const row of chosen) {
        selectedUnits.add(row.item_uid as string);
        expanded.push({ itemUid: row.item_uid as string, name: `${row.brand} ${row.model}`.trim(), size: String(row.size), quantity: 1, unitPricePkr: Number(row.price_pkr) });
      }
      const name = `${base.brand} ${base.model}`.trim();
      lines.push({ itemUid: item.itemUid, name, size: String(base.size), quantity: item.quantity, unitPricePkr: Number(base.price_pkr), lineTotalPkr: Number(base.price_pkr) * item.quantity });
    }
    const subtotalPkr = lines.reduce((sum, item) => sum + item.lineTotalPkr, 0);
    const discountPkr = Math.round(subtotalPkr * sale.discountPercent / 100);
    const totalPkr = subtotalPkr - discountPkr;
    const createdAt = new Date().toISOString();
    const receipt = {
      receiptNumber: `FM-${createdAt.slice(0,10).replaceAll('-','')}-${sale.client_txn_id.slice(0,10).toUpperCase()}`,
      client_txn_id: sale.client_txn_id,
      paymentMethod: sale.paymentMethod,
      paymentStatus: sale.paymentMethod === 'CREDIT' ? 'PAY_LATER_BALANCE_DUE' : 'PAID',
      cashReceivedPkr: sale.cashReceivedPkr,
      changeDuePkr: sale.changeDuePkr,
      customerName: sale.customerName?.trim() || null,
      customerPhone: sale.customerPhone?.trim() || null,
      couponCode: sale.couponCode?.trim().toUpperCase() || null,
      subtotalPkr, discountPercent: sale.discountPercent, discountPkr, totalPkr,
      balanceDuePkr: sale.paymentMethod === 'CREDIT' ? totalPkr : 0,
      createdAt, lines,
    };
    const inserted = await client.query(`INSERT INTO sales (id,client_txn_id,receipt_number,payment_method,subtotal_pkr,discount_percent,discount_pkr,coupon_code,total_pkr,customer_name,customer_phone,created_by,cash_received_pkr,change_due_pkr,metadata)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb) RETURNING id`, [randomUUID(),sale.client_txn_id,receipt.receiptNumber,sale.paymentMethod,subtotalPkr,sale.discountPercent,discountPkr,receipt.couponCode,totalPkr,receipt.customerName,receipt.customerPhone,user.id,sale.cashReceivedPkr,sale.changeDuePkr,JSON.stringify(receipt)]);
    const saleId = inserted.rows[0].id as string;
    for (const line of expanded) {
      await client.query('INSERT INTO sale_items (id,sale_id,item_uid,item_name,size,quantity,unit_price_pkr) VALUES ($1,$2,$3,$4,$5,1,$6)', [randomUUID(),saleId,line.itemUid,line.name,line.size,line.unitPricePkr]);
      await client.query("UPDATE inventory_items SET status='SOLD', updated_at=now() WHERE item_uid=$1", [line.itemUid]);
    }
    await client.query(`INSERT INTO stock_movements (id,client_txn_id,movement_type,quantity_delta,delta,reference_id,payload,created_by)
      VALUES ($1,$2,'SALE_OUT',$3,$3,$4,$5::jsonb,$6)`, [randomUUID(),sale.client_txn_id,-expanded.length,receipt.receiptNumber,JSON.stringify({ item_uids: expanded.map(line => line.itemUid), receipt }),user.id]);
    await client.query('INSERT INTO sync_mutations (id,kind,payload,created_at,synced_at) VALUES ($1,$2,$3::jsonb,$4,now()) ON CONFLICT (id) DO NOTHING', [sale.client_txn_id,'SALE_OUT',JSON.stringify({ movement_type:'SALE_OUT', receipt }),createdAt]);
    await client.query('COMMIT');
    for (const line of expanded) publishStock(line.itemUid, 'SOLD');
    return res.status(201).json(receipt);
  } catch (error) { await client.query('ROLLBACK').catch(() => undefined); return sendFailure(res,error); }
  finally { client.release(); }
});

app.post('/api/sync/replay', authenticate, async (req, res) => {
  const mutation = req.body as { id?: string; kind?: string; payload?: { movement_type?: string; receipt?: Record<string, unknown> }; createdAt?: string };
  if (!mutation?.id || mutation.kind !== 'SALE_OUT' || !mutation.payload?.receipt) return res.status(400).json({ error: 'UNSUPPORTED_MUTATION' });
  const receipt = mutation.payload.receipt;
  const lineValues = Array.isArray(receipt.lines) ? receipt.lines as Array<Record<string, unknown>> : [];
  const replay = CompleteSaleRequestSchema.safeParse({
    client_txn_id: mutation.id,
    items: lineValues.map(line => ({ itemUid: line.itemUid, name: line.name, size: line.size, unitPricePkr: line.unitPricePkr, quantity: line.quantity ?? 1 })),
    discountPercent: receipt.discountPercent,
    customerName: receipt.customerName ?? undefined,
    customerPhone: receipt.customerPhone ?? undefined,
    couponCode: receipt.couponCode ?? undefined,
    paymentMethod: receipt.paymentMethod,
    cashReceivedPkr: receipt.cashReceivedPkr ?? 0,
    changeDuePkr: receipt.changeDuePkr ?? 0,
  });
  if (!replay.success) return res.status(400).json({ error: 'INVALID_MUTATION', details: replay.error.flatten() });
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/sales`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: req.headers.authorization ?? '' }, body: JSON.stringify(replay.data) });
    const result = await response.json();
    return res.status(response.status).json(result);
  } catch (error) { return sendFailure(res,error); }
});

app.get('/api/sales-returns', authenticate, allow('ADMIN','EMPLOYEE'), async (_req, res) => {
  try {
    const result = await pool.query(`SELECT * FROM (SELECT sr.id::text AS "returnId", s.receipt_number AS "receiptNumber", sr.item_uid AS "itemUid",
      i.brand,i.model,i.size,sr.resolution,sr.amount_pkr AS "amountPkr",sr.reason,sr.created_at AS "createdAt"
      FROM sales_returns sr JOIN sales s ON s.id=sr.sale_id JOIN inventory_items i ON i.item_uid=sr.item_uid
      UNION ALL
      SELECT osr.id::text AS "returnId",o.order_no AS "receiptNumber",osr.item_uid AS "itemUid",i.brand,i.model,i.size,osr.resolution,osr.amount_pkr AS "amountPkr",osr.reason,osr.created_at AS "createdAt"
      FROM online_sales_returns osr JOIN store_orders o ON o.order_no=osr.order_no JOIN inventory_items i ON i.item_uid=osr.item_uid
      ) returns ORDER BY "createdAt" DESC LIMIT 500`);
    return res.json(result.rows as SalesReturnRecord[]);
  } catch (error) { return sendFailure(res,error); }
});
app.get('/api/admin/sales-returns', authenticate, allow('ADMIN','EMPLOYEE'), async (_req,res) => {
  try { const r=await pool.query(`SELECT * FROM (SELECT sr.id::text AS "returnId",s.receipt_number AS "receiptNumber",sr.item_uid AS "itemUid",i.brand,i.model,i.size,sr.resolution,sr.amount_pkr AS "amountPkr",sr.reason,sr.created_at AS "createdAt" FROM sales_returns sr JOIN sales s ON s.id=sr.sale_id JOIN inventory_items i ON i.item_uid=sr.item_uid UNION ALL SELECT osr.id::text AS "returnId",o.order_no AS "receiptNumber",osr.item_uid AS "itemUid",i.brand,i.model,i.size,osr.resolution,osr.amount_pkr AS "amountPkr",osr.reason,osr.created_at AS "createdAt" FROM online_sales_returns osr JOIN store_orders o ON o.order_no=osr.order_no JOIN inventory_items i ON i.item_uid=osr.item_uid) returns ORDER BY "createdAt" DESC LIMIT 500`);return res.json(r.rows); } catch(e){return sendFailure(res,e);}
});
app.get('/api/admin/sales-returns/candidates', authenticate, allow('ADMIN','EMPLOYEE'), async (_req,res) => {
  try { const r=await pool.query(`SELECT * FROM (SELECT DISTINCT 'COUNTER'::text AS source,i.item_uid AS "itemUid",i.brand,i.model,i.size,i.price_pkr::float AS "pricePkr",s.receipt_number AS "referenceNo",NULL::text AS "orderNo" FROM sale_items si JOIN sales s ON s.id=si.sale_id JOIN inventory_items i ON i.item_uid=si.item_uid WHERE s.status='COMPLETED' AND i.status='SOLD' AND NOT EXISTS(SELECT 1 FROM sales_returns sr WHERE sr.item_uid=i.item_uid) UNION ALL SELECT DISTINCT 'ONLINE'::text AS source,i.item_uid AS "itemUid",i.brand,i.model,i.size,i.price_pkr::float AS "pricePkr",o.order_no AS "referenceNo",o.order_no AS "orderNo" FROM store_order_items oi JOIN store_orders o ON o.id=oi.order_id JOIN inventory_items i ON i.item_uid=oi.item_uid WHERE o.status IN ('DISPATCHED','COMPLETED') AND i.status='SOLD' AND NOT EXISTS(SELECT 1 FROM online_sales_returns osr WHERE osr.order_no=o.order_no AND osr.item_uid=i.item_uid)) candidates ORDER BY source,"itemUid"`);return res.json(r.rows); } catch(e){return sendFailure(res,e);}
});
app.post('/api/admin/sales-returns/online', authenticate, allow('ADMIN','EMPLOYEE'), async(req,res)=>{
  const parsed=SalesReturnRequestSchema.safeParse(req.body);const orderNo=typeof req.body?.orderNo==='string'?req.body.orderNo.trim():'';
  if(!parsed.success||!orderNo)return res.status(400).json({error:'INVALID_ONLINE_SALES_RETURN'});
  const body=parsed.data;const client=await pool.connect();
  try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[body.clientTxnId]);const prior=await client.query('SELECT * FROM online_sales_returns WHERE client_txn_id=$1',[body.clientTxnId]);if(prior.rowCount){await client.query('COMMIT');return res.json(prior.rows[0]);}
    const found=await client.query(`SELECT o.id,o.status,i.status AS item_status FROM store_orders o JOIN store_order_items oi ON oi.order_id=o.id JOIN inventory_items i ON i.item_uid=oi.item_uid WHERE o.order_no=$1 AND i.item_uid=$2 FOR UPDATE OF o,i`,[orderNo,body.itemUid]);
    if(!found.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'ONLINE_ORDER_ITEM_NOT_FOUND'});}if(!['DISPATCHED','COMPLETED'].includes(found.rows[0].status)||found.rows[0].item_status!=='SOLD'){await client.query('ROLLBACK');return res.status(409).json({error:'ONLINE_ITEM_NOT_RETURNABLE',message:'This online order item is not dispatched or completed and sold.'});}
    const inserted=await client.query(`INSERT INTO online_sales_returns(client_txn_id,order_no,item_uid,resolution,amount_pkr,reason,created_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,created_at`,[body.clientTxnId,orderNo,body.itemUid,body.resolution,body.amountPkr,body.reason,(req as AuthRequest).user!.id]);
    await client.query("UPDATE inventory_items SET status='IN_STOCK',updated_at=now() WHERE item_uid=$1",[body.itemUid]);
    await client.query(`INSERT INTO stock_movements(id,client_txn_id,movement_type,item_uid,quantity_delta,delta,reference_id,payload,created_by) VALUES($1,$2,'SALES_RETURN_IN',$3,1,1,$4,$5::jsonb,$6)`,[randomUUID(),randomUUID(),body.itemUid,orderNo,JSON.stringify({onlineOrderNo:orderNo,returnId:inserted.rows[0].id,reason:body.reason}), (req as AuthRequest).user!.email]);
    const count=await client.query(`SELECT count(*)::int AS total,(SELECT count(*)::int FROM online_sales_returns WHERE order_no=$1) AS returned FROM store_order_items WHERE order_id=$2`,[orderNo,found.rows[0].id]);let orderUpdate;
    if(count.rows[0].total===count.rows[0].returned)orderUpdate=await client.query("UPDATE store_orders SET status='RETURNED',updated_at=now() WHERE id=$1 RETURNING order_no,status,updated_at",[found.rows[0].id]);
    await client.query('COMMIT');publishStock(body.itemUid,'IN_STOCK');if(orderUpdate?.rowCount)publishStoreEvent({type:'order:updated',order_no:orderNo,orderNo,status:'RETURNED',updated_at:orderUpdate.rows[0].updated_at,updatedAt:orderUpdate.rows[0].updated_at});
    return res.status(201).json({returnId:inserted.rows[0].id,receiptNumber:orderNo,itemUid:body.itemUid,resolution:body.resolution,amountPkr:body.amountPkr});
  }catch(e){await client.query('ROLLBACK').catch(()=>undefined);if((e as {code?:string}).code==='23505')return res.status(409).json({error:'ALREADY_RETURNED',message:'This online order item already has a sales return.'});return sendFailure(res,e);}finally{client.release();}
});
app.post('/api/admin/sales-returns', authenticate, allow('ADMIN','EMPLOYEE'), (req,res,next)=>{req.url='/api/sales-returns';next();});
app.post('/api/sales-returns', authenticate, allow('ADMIN','EMPLOYEE'), async (req, res) => {
  const parsed = SalesReturnRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_SALES_RETURN', details: parsed.error.flatten() });
  const body = parsed.data;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [body.clientTxnId]);
    const prior = await client.query('SELECT * FROM sales_returns WHERE client_txn_id=$1', [body.clientTxnId]);
    if (prior.rowCount) { await client.query('COMMIT'); return res.json(prior.rows[0]); }
    const alreadyReturned = await client.query('SELECT id FROM sales_returns WHERE item_uid=$1 FOR SHARE', [body.itemUid]);
    if (alreadyReturned.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({ error:'ALREADY_RETURNED', message:'This item already has a recorded sales return.' }); }
    const found = await client.query(`SELECT i.status,si.sale_id FROM inventory_items i JOIN sale_items si ON si.item_uid=i.item_uid JOIN sales s ON s.id=si.sale_id WHERE i.item_uid=$1 AND s.status='COMPLETED' ORDER BY s.created_at DESC LIMIT 1 FOR UPDATE OF i`, [body.itemUid]);
    if (!found.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({ error:'ITEM_NOT_IN_POS_SALE', message:'This UID is not linked to a completed counter sale. Online orders must be returned from Online Orders.' }); }
    if (found.rows[0].status !== 'SOLD') { await client.query('ROLLBACK'); return res.status(409).json({ error:'ITEM_NOT_SOLD', message:`This UID is currently ${String(found.rows[0].status).replaceAll('_',' ')} and cannot be returned as a sold item.` }); }
    const user = (req as AuthRequest).user!;
    const result = await client.query(`INSERT INTO sales_returns (client_txn_id,sale_id,item_uid,resolution,amount_pkr,reason,created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [body.clientTxnId,found.rows[0].sale_id,body.itemUid,body.resolution,body.amountPkr,body.reason,user.id]);
    await client.query("UPDATE inventory_items SET status='IN_STOCK',updated_at=now() WHERE item_uid=$1", [body.itemUid]);
    await client.query(`INSERT INTO stock_movements (id,client_txn_id,movement_type,item_uid,quantity_delta,delta,reference_id,payload,created_by)
      VALUES ($1,$2,'SALE_RETURN',$3,1,1,$4,$5::jsonb,$6)`, [randomUUID(),randomUUID(),body.itemUid,body.clientTxnId,JSON.stringify(result.rows[0]),user.id]);
    await client.query('COMMIT');
    publishStock(body.itemUid, 'IN_STOCK');
    return res.status(201).json({ returnId: result.rows[0].id, receiptNumber: result.rows[0].sale_id, itemUid: body.itemUid, resolution: body.resolution, amountPkr: body.amountPkr });
  } catch (error) { await client.query('ROLLBACK').catch(() => undefined); return sendFailure(res,error); }
  finally { client.release(); }
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => sendFailure(res,error));
app.use((_req, res) => res.status(404).json({ error: 'API_ROUTE_NOT_FOUND', message: 'This route is not available on the running FM IMS API. Restart backend with the current source.' }));
await runPostgresMigrations(pool);
const server = createServer(app);
server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`FM IMS API cannot start: port ${port} is already in use. Stop the existing API process, then run npm run dev:storefront.`);
    process.exitCode = 1;
    return;
  }
  console.error('FM IMS API server error', error);
  process.exitCode = 1;
});
const sockets = new WebSocketServer({ server, path: '/ws/stock' });
sockets.on('error', error => console.error('FM IMS WebSocket server error', error));
const socketRooms = new WeakMap<WebSocket, string | null>();
sockets.on('connection', (socket, request) => {
  const url = new URL(request.url ?? '/ws/stock', `http://${request.headers.host ?? 'localhost'}`);
  socketRooms.set(socket, url.searchParams.get('room'));
  socket.send(JSON.stringify({ type: 'stock.ready' }));
});
function publishStock(itemUid: string, status: StockStatus, reservedUntil: Date | string | null = null) {
  const updatedAt = new Date().toISOString();
  const event = StockUpdateSchema.parse({ type: 'stock.update', itemUid, status, updatedAt });
  const payload = JSON.stringify(event);
  for (const socket of sockets.clients) if (socket.readyState === WebSocket.OPEN) socket.send(payload);
  publishStoreEvent({ type:'item:status_changed',uid:itemUid,itemUid,status,reserved_until:reservedUntil,reservedUntil,updated_at:updatedAt,updatedAt });
}
function publishStoreEvent(event: Record<string, unknown>) {
  const payload = JSON.stringify(event);
  const eventRoom = typeof event.order_no === 'string' ? `order:${event.order_no}` : null;
  for (const socket of sockets.clients) {
    if (socket.readyState !== WebSocket.OPEN) continue;
    const room = socketRooms.get(socket);
    if (room && room !== eventRoom) continue;
    socket.send(payload);
  }
}
let expirationSweepRunning = false;
const expirationSweep = setInterval(async () => {
  if (expirationSweepRunning) return;
  expirationSweepRunning = true;
  const client = await pool.connect().catch(() => null);
  if (!client) { expirationSweepRunning = false; return; }
  try {
    await client.query('BEGIN');
    const expired = await client.query("UPDATE inventory_items i SET status='IN_STOCK',reserved_by=NULL,reserved_until=NULL,updated_at=now() WHERE i.status='RESERVED' AND (i.reserved_until<=now() OR EXISTS (SELECT 1 FROM store_reservations r WHERE r.item_uid=i.item_uid AND r.status='ACTIVE' AND r.expires_at<=now())) RETURNING i.item_uid");
    await client.query("UPDATE store_reservations SET status='EXPIRED' WHERE status='ACTIVE' AND expires_at<=now()");
    await client.query('COMMIT');
    for (const row of expired.rows) publishStock(row.item_uid,'IN_STOCK');
  } catch (error) { await client.query('ROLLBACK').catch(() => undefined); console.error('Store reservation expiry sweep failed',error); }
  finally { client.release(); expirationSweepRunning = false; }
}, 30_000);
expirationSweep.unref();
void publishStock;
server.listen(port, () => console.log(`FM IMS API listening on http://localhost:${port}`));
