import pg from 'pg';
const { Pool } = pg;
let pool: pg.Pool | null = null;
let initialized = false;
export function hasPostgres(){return Boolean(process.env.DATABASE_URL);}
export async function checkPostgres(): Promise<boolean> { const db=getPool(); if(!db || !initialized) return false; try { const result=await db.query("SELECT to_regclass('public.axi_users') AS users_table, to_regclass('public.axi_balance_ledger') AS ledger_table"); return Boolean(result.rows[0]?.users_table && result.rows[0]?.ledger_table); } catch { return false; } }
export function getPool(){if(!process.env.DATABASE_URL)return null;if(!pool)pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.NODE_ENV==='production'?{rejectUnauthorized:false}:undefined,max:5,idleTimeoutMillis:30000,connectionTimeoutMillis:5000});return pool;}


export async function initPostgres(){const db=getPool();if(!db||initialized)return false;await db.query(`CREATE TABLE IF NOT EXISTS axi_users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,name TEXT NOT NULL DEFAULT '',phone TEXT NOT NULL DEFAULT '',country TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'Pending',verification_status TEXT NOT NULL DEFAULT 'Pending',kyc_status TEXT NOT NULL DEFAULT 'NOT_STARTED',balance NUMERIC(20,8) NOT NULL DEFAULT 0,demo_balance NUMERIC(20,8) NOT NULL DEFAULT 0,provider TEXT NOT NULL DEFAULT 'Email / Portal Auth',registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),last_active TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());CREATE TABLE IF NOT EXISTS axi_audit_logs(id BIGSERIAL PRIMARY KEY,actor TEXT NOT NULL DEFAULT 'system',action TEXT NOT NULL,target_user_id TEXT,target_email TEXT,metadata JSONB NOT NULL DEFAULT '{}'::jsonb,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());CREATE TABLE IF NOT EXISTS axi_payment_methods(id TEXT PRIMARY KEY,method_type TEXT NOT NULL,enabled BOOLEAN NOT NULL DEFAULT FALSE,details JSONB NOT NULL DEFAULT '{}'::jsonb,updated_by TEXT NOT NULL DEFAULT 'admin',updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());CREATE TABLE IF NOT EXISTS axi_funding_records(id TEXT PRIMARY KEY,user_id TEXT,user_email TEXT NOT NULL DEFAULT '',amount NUMERIC(20,8) NOT NULL DEFAULT 0,currency TEXT NOT NULL DEFAULT 'USD',method TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'Awaiting Admin Credit',external_reference TEXT,credited_by TEXT,credited_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());CREATE TABLE IF NOT EXISTS axi_balance_ledger(id BIGSERIAL PRIMARY KEY,user_id TEXT NOT NULL,user_email TEXT NOT NULL DEFAULT '',entry_type TEXT NOT NULL,amount NUMERIC(20,8) NOT NULL,balance_before NUMERIC(20,8) NOT NULL,balance_after NUMERIC(20,8) NOT NULL,reason TEXT NOT NULL DEFAULT '',reference_id TEXT,actor TEXT NOT NULL DEFAULT 'system',created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());CREATE INDEX IF NOT EXISTS axi_audit_created_idx ON axi_audit_logs(created_at DESC);CREATE INDEX IF NOT EXISTS axi_funding_status_idx ON axi_funding_records(status);CREATE INDEX IF NOT EXISTS axi_payment_methods_type_idx ON axi_payment_methods(method_type);CREATE INDEX IF NOT EXISTS axi_balance_ledger_user_idx ON axi_balance_ledger(user_id,created_at DESC);`);
  // Schema-drift hardening: tables created by older app versions can be missing
  // columns that newer queries reference (which made admin payment saves and KYC
  // reads fail with runtime errors even though Postgres was "configured").
  await db.query(`ALTER TABLE axi_payment_methods ADD COLUMN IF NOT EXISTS method_type TEXT NOT NULL DEFAULT 'other', ADD COLUMN IF NOT EXISTS enabled BOOLEAN NOT NULL DEFAULT FALSE, ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN IF NOT EXISTS updated_by TEXT NOT NULL DEFAULT 'admin', ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  ALTER TABLE axi_funding_records ADD COLUMN IF NOT EXISTS user_id TEXT, ADD COLUMN IF NOT EXISTS user_email TEXT NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS amount NUMERIC(20,8) NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD', ADD COLUMN IF NOT EXISTS method TEXT NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Awaiting Admin Credit', ADD COLUMN IF NOT EXISTS external_reference TEXT, ADD COLUMN IF NOT EXISTS credited_by TEXT, ADD COLUMN IF NOT EXISTS credited_at TIMESTAMPTZ, ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  ALTER TABLE axi_users ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Pending', ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'Pending', ADD COLUMN IF NOT EXISTS kyc_status TEXT NOT NULL DEFAULT 'NOT_STARTED', ADD COLUMN IF NOT EXISTS demo_balance NUMERIC(20,8) NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'Email / Portal Auth', ADD COLUMN IF NOT EXISTS last_active TIMESTAMPTZ NOT NULL DEFAULT NOW(), ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS totp_secret TEXT,
    ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS demo_granted BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS mfa_recovery_codes TEXT[] NOT NULL DEFAULT '{}';`);
  // Disable only payment methods that were created by the application's legacy
  // system seeder. Never override administrator-managed payment configuration:
  // admins own the enable/disable state and can maintain receiving addresses in the console.
  // In particular, do not match by address: an administrator may intentionally use
  // an address that also appeared in an older seed list.
  await db.query(
    "UPDATE axi_payment_methods SET enabled=FALSE,updated_by='system-safety-migration',updated_at=NOW() WHERE method_type='crypto' AND updated_by='system-seed'"
  );
  // Restore the seven administrator-configured receiving wallets explicitly
  // approved for production. Require a non-empty destination and never touch
  // system-seeded rows or fixed payment methods.
  await db.query(`
    WITH enabled_wallets AS (
      UPDATE axi_payment_methods
      SET enabled=TRUE,updated_by=COALESCE(NULLIF(updated_by,''),'admin'),updated_at=NOW()
      WHERE method_type='crypto'
        AND id = ANY(ARRAY['crypto-bnb','crypto-btc','crypto-eth','crypto-sol','crypto-usdc-erc20','crypto-usdt-trc20','crypto-xrp']::text[])
        AND COALESCE(NULLIF(details->>'address',''),NULLIF(details->>'walletAddress','')) IS NOT NULL
        AND enabled=FALSE
        AND updated_by <> 'system-seed'
      RETURNING id,details,updated_by
    )
    INSERT INTO axi_audit_logs(actor,action,metadata)
    SELECT updated_by,'PAYMENT_METHOD_ENABLED',
      jsonb_build_object('methodId',id,'asset',details->>'asset','network',details->>'network','source','explicit_admin_activation')
    FROM enabled_wallets
  `);
  initialized=true;return true;}
export async function dbUsers(){const db=getPool();if(!db)return null;const {rows}=await db.query('SELECT * FROM axi_users ORDER BY registered_at DESC');return rows;}
export async function dbFindUser(query:string){const db=getPool();if(!db)return null;if(!String(query||'').trim())return null;const {rows}=await db.query('SELECT * FROM axi_users WHERE id=$1 OR LOWER(email)=LOWER($1) ORDER BY registered_at DESC LIMIT 1',[String(query).trim()]);return rows[0]||null;}
export async function dbUpsertUser(user:any){const db=getPool();if(!db)return false;await db.query(`INSERT INTO axi_users(id,email,name,phone,country,status,verification_status,kyc_status,balance,demo_balance,provider,registered_at,last_active,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,COALESCE($12,NOW()),NOW(),NOW()) ON CONFLICT(id) DO UPDATE SET email=EXCLUDED.email,name=EXCLUDED.name,phone=EXCLUDED.phone,country=EXCLUDED.country,status=axi_users.status,verification_status=axi_users.verification_status,kyc_status=axi_users.kyc_status,balance=axi_users.balance,demo_balance=axi_users.demo_balance,provider=EXCLUDED.provider,last_active=NOW(),updated_at=NOW()`,[user.id,user.email,user.name||'',user.phone||'',user.country||'',user.status||'Pending',user.verificationStatus||'Pending',user.kycStatus||'NOT_STARTED',Number(user.balance||0),Number(user.demoBalance||0),user.provider||'Email / Portal Auth',user.registeredAt?new Date(user.registeredAt):null]);return true;}
export async function dbUpdateUser(id:string,patch:any){const db=getPool();if(!db)return false;await db.query(`UPDATE axi_users SET balance=COALESCE($2,balance),demo_balance=COALESCE($3,demo_balance),status=COALESCE($4,status),verification_status=COALESCE($5,verification_status),kyc_status=COALESCE($6,kyc_status),updated_at=NOW() WHERE id=$1 OR LOWER(email)=LOWER($1)`,[id,patch.balance??null,patch.demoBalance??null,patch.status??null,patch.verificationStatus??null,patch.kycStatus??null]);return true;}
export async function dbAdjustBalance(userId:string,delta:number,actor:string,reason:string,referenceId?:string){const db=getPool();if(!db)return null;if(!Number.isFinite(delta)||delta===0)throw new Error('Balance adjustment must be a non-zero number');const client=await db.connect();try{await client.query('BEGIN');const found=await client.query('SELECT id,email,balance FROM axi_users WHERE id=$1 OR LOWER(email)=LOWER($1) FOR UPDATE',[userId]);if(!found.rows[0])throw new Error('User not found');const u=found.rows[0];const before=Number(u.balance||0);const after=before+delta;if(after<0)throw new Error('Balance cannot be reduced below zero');const updated=await client.query('UPDATE axi_users SET balance=$2,updated_at=NOW() WHERE id=$1 RETURNING balance',[u.id,after]);const entry=await client.query(`INSERT INTO axi_balance_ledger(user_id,user_email,entry_type,amount,balance_before,balance_after,reason,reference_id,actor) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,[u.id,u.email,delta>0?'ADMIN_CREDIT':'ADMIN_DEBIT',delta,before,after,reason||'Admin balance adjustment',referenceId||null,actor||'admin']);await client.query(`INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'ADMIN_BALANCE_ADJUSTMENT',$2,$3,$4)`,[actor||'admin',u.id,u.email,JSON.stringify({amount:delta,balanceBefore:before,balanceAfter:after,reason:reason||'Admin balance adjustment',referenceId:referenceId||null})]);await client.query('COMMIT');return {userId:u.id,email:u.email,balanceBefore:before,balanceAfter:Number(updated.rows[0].balance),entry:entry.rows[0]};}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}
export async function dbBalanceLedger(userId:string,limit=100){const db=getPool();if(!db)return null;const {rows}=await db.query('SELECT * FROM axi_balance_ledger WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2',[userId,Math.min(Math.max(limit,1),500)]);return rows;}
export async function audit(action:string,data:any={}){const db=getPool();if(!db)return false;await db.query(`INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,$2,$3,$4,$5)`,[data.actor||'system',action,data.userId||null,data.email||null,JSON.stringify(data.metadata||{})]);return true;}
export async function dbAuditLogs(limit=200){const db=getPool();if(!db)return null;const {rows}=await db.query('SELECT * FROM axi_audit_logs ORDER BY created_at DESC LIMIT $1',[Math.min(Math.max(limit,1),500)]);return rows;}
export async function dbPaymentMethods(){const db=getPool();if(!db)return null;const {rows}=await db.query('SELECT id,method_type,enabled,details,updated_by,updated_at FROM axi_payment_methods ORDER BY method_type,id');return rows;}
export async function dbSavePaymentMethods(methods:any,actor='admin'){
  const db=getPool();if(!db)return false;
  const slug=(v:string)=>String(v||'').trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'-').slice(0,32)||'CRYPTO';
  const fixed:[string,any][]=[['bankTransfer',methods?.bankTransfer],['instantTransfer',methods?.instantTransfer],['paypal',methods?.paypal],['skrill',methods?.skrill],['neteller',methods?.neteller]];
  // Only an explicit `crypto` array replaces the wallet list. The global
  // catalogue editor does not manage wallets (they are edited in the Crypto
  // receiving wallets panel), and a payload that omits `crypto` used to be read
  // as "delete every wallet". A missing key now leaves the wallets untouched;
  // an explicit empty array still clears them.
  const hasCryptoPayload=Array.isArray(methods?.crypto)||(methods?.crypto&&typeof methods.crypto==='object');
  const crypto=Array.isArray(methods?.crypto)?methods.crypto:(methods?.crypto?[methods.crypto]:[]);
  const client=await db.connect();
  try{
    await client.query('BEGIN');
    for(const [type,details] of fixed){
      const d=(details&&typeof details==='object'&&!Array.isArray(details))?details:{};
      // Details are stored verbatim (the admin read path understands the same
      // shape, including instantTransfer: { enabled, methods: [...] }).
      await client.query(`INSERT INTO axi_payment_methods(id,method_type,enabled,details,updated_by,updated_at) VALUES($1,$2,$3,$4,$5,NOW()) ON CONFLICT(id) DO UPDATE SET enabled=EXCLUDED.enabled,details=EXCLUDED.details,updated_by=EXCLUDED.updated_by,updated_at=NOW()`,[type,type,Boolean(d.enabled),JSON.stringify(d),actor]);
    }
    const platformExisting = await client.query("SELECT details FROM axi_payment_methods WHERE id='platformConfig' FOR UPDATE");
    const previousPlatform = platformExisting.rows[0]?.details && typeof platformExisting.rows[0].details === 'object' ? platformExisting.rows[0].details : {};
    const platformDetails = {
      enabled:true,
      maintenanceMode:Object.prototype.hasOwnProperty.call(methods || {},'maintenanceMode') ? methods.maintenanceMode : (previousPlatform.maintenanceMode ?? null),
      requireKycForDeposit:Object.prototype.hasOwnProperty.call(methods || {},'requireKycForDeposit') ? Boolean(methods.requireKycForDeposit) : (previousPlatform.requireKycForDeposit ?? true)
    };
    await client.query(`INSERT INTO axi_payment_methods(id,method_type,enabled,details,updated_by,updated_at) VALUES('platformConfig','platformConfig',TRUE,$1,$2,NOW()) ON CONFLICT(id) DO UPDATE SET enabled=TRUE,details=EXCLUDED.details,updated_by=EXCLUDED.updated_by,updated_at=NOW()`,[JSON.stringify(platformDetails),actor]);
    // The global catalogue editor saves one blob keyed by catalogue id (card,
    // bank-transfer, mobile-money, pix, ...). Stored under its own method_type
    // so the older per-provider rows are untouched and either screen can save
    // without clobbering the other.
    const catalog = (methods?.paymentCatalog && typeof methods.paymentCatalog === 'object' && !Array.isArray(methods.paymentCatalog)) ? methods.paymentCatalog : null;
    if (catalog) {
      await client.query(`INSERT INTO axi_payment_methods(id,method_type,enabled,details,updated_by,updated_at) VALUES('paymentCatalog','paymentCatalog',TRUE,$1,$2,NOW()) ON CONFLICT(id) DO UPDATE SET enabled=TRUE,details=EXCLUDED.details,updated_by=EXCLUDED.updated_by,updated_at=NOW()`,[JSON.stringify(catalog),actor]);
    }
    // Idempotent crypto upsert: match existing wallets by (asset|network|address)
    // so saved ids are stable across saves (no delete + re-insert with new ids).
    // Skipped entirely when the payload carried no crypto key at all.
    if(hasCryptoPayload){
    const existing=await client.query("SELECT id,details FROM axi_payment_methods WHERE method_type='crypto'");
    const byAssetNetAddr=new Map<string,string>();
    const used=new Set<string>(existing.rows.map((r:any)=>String(r.id)));
    for(const r of existing.rows){const det=(r.details&&typeof r.details==='object')?r.details:{};byAssetNetAddr.set(`${slug(det.asset)}|${slug(det.network)}|${String(det.address||det.walletAddress||'').trim()}`,String(r.id));}
    const kept:string[]=[];
    for(let i=0;i<crypto.length;i++){
      const d=(crypto[i]&&typeof crypto[i]==='object')?crypto[i]:{};
      const asset=slug(d.asset);const network=slug(d.network);const address=String(d.address||d.walletAddress||'').trim();
      const key=`${asset}|${network}|${address}`;
      let id=byAssetNetAddr.get(key)||'';
      if(!id){
        const supplied=String(d.id||'').trim();
        id=(supplied&&!used.has(supplied))?supplied:`crypto-${asset}-${network}-${i+1}`;
      }
      id=String(id||'').replace(/[^A-Za-z0-9_.:-]/g,'-');
      if(!id.startsWith('crypto-'))id=`crypto-${id}`;
      used.add(id);kept.push(id);
      await client.query(`INSERT INTO axi_payment_methods(id,method_type,enabled,details,updated_by,updated_at) VALUES($1,'crypto',$2,$3,$4,NOW()) ON CONFLICT(id) DO UPDATE SET enabled=EXCLUDED.enabled,details=EXCLUDED.details,updated_by=EXCLUDED.updated_by,updated_at=NOW()`,[id,Boolean(d.enabled!==false),JSON.stringify({...d,id}),actor]);
    }
    if(kept.length){await client.query("DELETE FROM axi_payment_methods WHERE method_type='crypto' AND NOT (id = ANY($1::text[]))",[kept]);}
    else{await client.query("DELETE FROM axi_payment_methods WHERE method_type='crypto'");}
    }
    await client.query('COMMIT');
  }catch(error){try{await client.query('ROLLBACK');}catch(_e){/*noop*/}throw error;}
  finally{client.release();}
  return true;
}
// Inserts a funding record if its id does not already exist. Returns true only
// when THIS call created the row, so callers (Stripe webhook / verify-deposit)
// can suppress a second admin alert for a payment that was already queued.
export async function dbCreateFunding(record:any){const db=getPool();if(!db)return false;const result=await db.query(`INSERT INTO axi_funding_records(id,user_id,user_email,amount,currency,method,status,external_reference) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO NOTHING RETURNING id`,[record.id,record.userId||null,record.userEmail||'',Number(record.amount||0),record.currency||'USD',record.method||'',record.status||'Awaiting Admin Credit',record.externalReference||record.stripeRef||null]);return Number(result.rowCount||0)>0;}
export async function dbFundingPending(){const db=getPool();if(!db)return null;const {rows}=await db.query("SELECT * FROM axi_funding_records WHERE status NOT IN ('Credited','Rejected') ORDER BY created_at DESC");return rows;}
export async function dbCreditFunding(id:string,actor:string,creditedAt=new Date()){const db=getPool();if(!db)return null;const {rows}=await db.query(`UPDATE axi_funding_records SET status='Credited',credited_by=$2,credited_at=$3,updated_at=NOW() WHERE id=$1 AND status NOT IN ('Credited','Rejected') RETURNING *`,[id,actor,creditedAt]);return rows[0]||null;}
