import { existsSync, readFileSync } from 'node:fs';
import { createPostgresPool, runPostgresMigrations } from '@fm-ims/db';

const envFile = new URL('../.env', import.meta.url);
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2').replace(/\s+#.*$/, '');
    }
  }
}

const shoes = [
  ['Adidas', 'Samba OG', 'Lifestyle', 42, 'White / Black', 'A • Excellent', 28000, 'Clean leather upper; gum outsole has light wear.'],
  ['Adidas', 'Ultraboost 22', 'Running', 44, 'Core Black', 'A+ • Like New', 32000, 'Boost midsole resilient; knit and tread barely worn.'],
  ['Nike', "Air Force 1 '07", 'Sneakers', 43, 'White', 'A • Excellent', 26500, 'Light toe creasing; sole and heel counter secure.'],
  ['Nike', 'Pegasus 40', 'Running', 42, 'Black / White', 'B • Very Good', 24000, 'Even outsole wear; cushioning and mesh inspected.'],
  ['Nike', 'Dunk Low', 'Sneakers', 41, 'Grey / White', 'A+ • Like New', 30000, 'Minimal use; panels and stitching clean.'],
  ['Puma', 'RS-X Reinvention', 'Sneakers', 43, 'Grey / Red', 'A • Excellent', 21000, 'Upper clean; midsole and tread intact.'],
  ['New Balance', '550', 'Lifestyle', 42, 'White / Green', 'A • Excellent', 24500, 'Leather cleaned; only minor outsole marks.'],
  ['New Balance', '574 Core', 'Casual Trainers', 40, 'Grey', 'B • Very Good', 22000, 'Suede brushed; heel lining intact with light wear.'],
  ['Skechers', 'Go Walk Flex', 'Casual Trainers', 41, 'Navy', 'A+ • Like New', 15000, 'Lightweight sole and slip-on upper in excellent shape.'],
  ['Asics', 'Gel-Kayano 29', 'Running', 44, 'Blue / Lime', 'A • Excellent', 30000, 'Gel cushioning verified; mesh and tread clean.'],
  ['Reebok', 'Classic Leather', 'Lifestyle', 41, 'Chalk / Green', 'A • Excellent', 17500, 'Soft leather upper; light, even sole wear.'],
  ['Vans', 'Old Skool', 'Casual Trainers', 40, 'Black / White', 'B • Very Good', 19000, 'Canvas clean; waffle outsole retains good grip.'],
  ['Bata', 'Power Runner', 'Joggers', 39, 'Black / Grey', 'A • Excellent', 4500, 'Mesh panels intact; lightweight tread checked.'],
  ['Servis', 'Cheetah Jogger', 'Joggers', 42, 'Navy / Lime', 'B • Very Good', 5200, 'Moderate tread wear; upper and laces in good shape.'],
  ['Puma', 'Velocity Nitro 2', 'Running', 45, 'Blue / White', 'A • Excellent', 23500, 'Nitro foam responsive; outsole wear is light.'],
  ['Asics', 'Gel-Nimbus 25', 'Running', 43, 'Black / Orange', 'A+ • Like New', 29000, 'Soft cushioning; very light use and clean upper.'],
  ['Adidas', 'Gazelle Indoor', 'Lifestyle', 39, 'Blue / White', 'A • Excellent', 20500, 'Suede brushed clean; gum sole lightly worn.'],
  ['New Balance', '327', 'Casual Trainers', 44, 'Navy / White', 'B • Very Good', 26000, 'Suede and nylon upper clean; tread remains sound.'],
  ['Nike', 'Revolution 6', 'Joggers', 40, 'Black', 'A • Excellent', 14500, 'Breathable mesh clean; midsole and heel inspected.'],
  ['Reebok', 'Floatride Energy 5', 'Running', 45, 'White / Blue', 'A • Excellent', 22500, 'Responsive foam; outsole and upper show light wear.'],
];

const pool = createPostgresPool();
await runPostgresMigrations(pool);
const client = await pool.connect();
try {
  await client.query('BEGIN');
  for (const [index, shoe] of shoes.entries()) {
    const [brand, model, category, size, color, grade, price, notes] = shoe;
    const uid = `FM-LX-2026-${String(101 + index).padStart(3, '0')}`;
    const sku = `LX-${brand.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)}-${String(index + 1).padStart(3, '0')}`;
    const imageUrls = ['Running','Joggers'].includes(category)
      ? ['/images/sneakers/grey-navy-running-sneaker.jpeg','/images/sneakers/navy-cream-jogger.jpeg','/images/sneakers/olive-running-sneaker.jpeg']
      : ['/images/sneakers/cream-casual-sneaker.jpeg','/images/sneakers/tan-casual-chukka.jpeg','/images/sneakers/grey-navy-running-sneaker.jpeg'];
    await client.query(`INSERT INTO inventory_items
      (item_uid,sku,brand,model,size,color,condition_grade,status,unit_cost_pkr,price_pkr,sale_price_pkr,bin_location,image_urls,inspection_notes,category)
      VALUES($1,$2,$3,$4,$5,$6,$7,'IN_STOCK',$8,$9,$10,$11,$12::jsonb,$13,$14)
      ON CONFLICT(item_uid) DO UPDATE SET sku=EXCLUDED.sku,brand=EXCLUDED.brand,model=EXCLUDED.model,size=EXCLUDED.size,
        color=EXCLUDED.color,condition_grade=EXCLUDED.condition_grade,unit_cost_pkr=EXCLUDED.unit_cost_pkr,
        price_pkr=EXCLUDED.price_pkr,sale_price_pkr=EXCLUDED.sale_price_pkr,bin_location=EXCLUDED.bin_location,
        image_urls=EXCLUDED.image_urls,inspection_notes=EXCLUDED.inspection_notes,category=EXCLUDED.category,
        status=CASE WHEN inventory_items.status IN ('RESERVED','SOLD','PENDING_VERIFICATION') THEN inventory_items.status ELSE 'IN_STOCK' END,
        updated_at=now()`,
    [uid,sku,brand,model,size.toFixed(1),color,grade,Math.round(price * 0.42),price,price,
      `R-${String(Math.floor(index / 5) + 1).padStart(2, '0')}-B${(index % 5) + 1}`,
      JSON.stringify(imageUrls),notes,category]);
  }

  const samples = [
    { no:'FML-2026-0201', name:'Ayesha Khan', phone:'+92 300 1234567', email:'ayesha.khan@example.com', city:'Lahore', address:'18 C Block, Gulberg III, Lahore', notes:'Please call before delivery.', method:'COD', status:'PENDING', payment:'COD_DUE', uids:['FM-LX-2026-101'] },
    { no:'FML-2026-0202', name:'Hamza Malik', phone:'+92 321 7654321', email:'hamza.malik@example.com', city:'Karachi', address:'42 Khayaban-e-Bukhari, DHA Phase VI, Karachi', notes:'Office delivery, weekdays only.', method:'RAAST', status:'PACKING', payment:'PAID', uids:['FM-LX-2026-103'] },
    { no:'FML-2026-0203', name:'Sara Ahmed', phone:'+92 333 4567890', email:'sara.ahmed@example.com', city:'Islamabad', address:'House 27, Street 8, F-7/2, Islamabad', notes:'Leave with reception if unavailable.', method:'COD', status:'DISPATCHED', payment:'COD_DUE', uids:['FM-LX-2026-104'] },
  ];
  for (const order of samples) {
    const inserted = await client.query(`INSERT INTO store_orders
      (order_no,customer_name,phone,email,city,address,delivery_notes,payment_method,subtotal_pkr,discount_pkr,total_pkr,payment_status,status,tracking_note)
      SELECT $1,$2,$3,$4,$5,$6,$7,$8,SUM(price_pkr),0,SUM(price_pkr),$9,$10,$11
      FROM inventory_items WHERE item_uid=ANY($12::text[]) ON CONFLICT(order_no) DO UPDATE SET
        status=EXCLUDED.status,tracking_note=EXCLUDED.tracking_note,updated_at=now() RETURNING id`,
    [order.no,order.name,order.phone,order.email,order.city,order.address,order.notes,order.method,order.payment,order.status,
      order.status === 'DISPATCHED' ? 'Leopard Courier · Tracking LHR-482019' : null,order.uids]);
    const found = inserted.rowCount ? inserted.rows[0] : (await client.query('SELECT id FROM store_orders WHERE order_no=$1',[order.no])).rows[0];
    if (!found) throw new Error(`Could not find or create sample order ${order.no}`);
    const rows = await client.query('SELECT item_uid,brand,model,size,condition_grade,price_pkr FROM inventory_items WHERE item_uid=ANY($1::text[])',[order.uids]);
    for (const item of rows.rows) {
      await client.query(`INSERT INTO store_order_items(order_id,item_uid,unit_price_pkr,brand,model,size,condition_grade)
        VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(order_id,item_uid) DO UPDATE SET
        unit_price_pkr=EXCLUDED.unit_price_pkr,brand=EXCLUDED.brand,model=EXCLUDED.model,size=EXCLUDED.size,condition_grade=EXCLUDED.condition_grade`,
      [found.id,item.item_uid,item.price_pkr,item.brand,item.model,item.size,item.condition_grade]);
      await client.query("UPDATE inventory_items SET status='SOLD',updated_at=now() WHERE item_uid=$1 AND status='IN_STOCK'",[item.item_uid]);
    }
    await client.query(`UPDATE store_orders o SET subtotal_pkr=items.total,total_pkr=items.total
      FROM (SELECT order_id,SUM(unit_price_pkr) AS total FROM store_order_items WHERE order_id=$1 GROUP BY order_id) items
      WHERE o.id=items.order_id AND o.order_no=$2`,[found.id,order.no]);
  }
  await client.query('COMMIT');
  console.log(`Upserted ${shoes.length} casual one-of-one footwear records and refreshed ${samples.length} sample online orders.`);
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  console.error('Footwear seed failed:', error);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
