import { safeStorage } from '../utils/storage';
import { authHeaders } from '../utils/authHeaders';

export interface CryptoWalletConfig {
  id?: string; address: string; network: string; memo?: string; active?: boolean;
  asset?: string; label?: string; name?: string;
}
export interface BankSettingsConfig {
  bankName: string; accountName: string; accountNumber: string; swiftBic: string;
  routingNumber?: string; bankAddress?: string; instructions: string; supportEmail?: string; active: boolean;
}
export interface PaymentMethodItem {
  id: string; name: string; type: 'crypto' | 'bank' | 'card' | 'wallet' | 'other';
  currency: string; active: boolean; minDeposit: number; maxDeposit: number; feePercent: number;
  processingTime: string; walletAddress?: string; account?: string; network?: string; memo?: string;
  bankName?: string; accountName?: string; accountNumber?: string; swiftBic?: string;
  routingNumber?: string; bankAddress?: string; walletIdentifier?: string; instructions?: string; iconName?: string;
}
export interface MaintenanceModeConfig { active: boolean; message: string; disableDeposits: boolean; disableTrading: boolean; }
export interface CentralPaymentConfig {
  updatedAt: number; cryptoWallets: Record<string,CryptoWalletConfig>; bankSettings: BankSettingsConfig;
  paymentMethods: PaymentMethodItem[]; autoApproveLimit?: number; requireKycForDeposit?: boolean;
  maintenanceMode?: MaintenanceModeConfig;
}

export const defaultMaintenanceMode: MaintenanceModeConfig = {
  active:false,
  message:'System Maintenance Active: Deposits and live trading execution are temporarily paused for scheduled platform upgrades. Please check back shortly.',
  disableDeposits:true, disableTrading:true
};
export const defaultCryptoWallets: Record<string,CryptoWalletConfig> = {
  usdc:{address:'0x12107F3eB874442301756daFBd3360418ae3C366',network:'Ethereum ERC20',active:true},
  btc:{address:'bc1qndch4p2dm8hdv4e4t0zm7jaf7ajasnjum25dhu',network:'Bitcoin',active:true},
  usdt:{address:'TBcivkHbpBh3fa14pPwYemqtNzg7bDQJZ4',network:'TRON TRC20',active:true},
  sol:{address:'7ds3cKbJNVXTLcsUea6qj1WsisdqRuqBTYENYi9vsd7F',network:'Solana',active:true},
  bnb:{address:'0x12107F3eB874442301756daFBd3360418ae3C366',network:'BNB Smart Chain',active:true},
  eth:{address:'0x12107F3eB874442301756daFBd3360418ae3C366',network:'Ethereum',active:true},
  xrp:{address:'rwyQp3eC5j6AumcptZhfmiXAykpeswZKeJ',network:'XRP Ledger',memo:'1476340',active:true}
};
export const defaultBankSettings: BankSettingsConfig = {
  bankName:'',accountName:'',accountNumber:'',swiftBic:'',routingNumber:'',bankAddress:'',
  instructions:'',supportEmail:'support@axitrades.com',active:false
};
export const defaultPaymentMethods: PaymentMethodItem[] = [
  {id:'card',name:'Card Payment',type:'card',currency:'USD',active:true,minDeposit:10,maxDeposit:100000,feePercent:0,processingTime:'Stripe confirmation',instructions:'Secure card payment processed by Stripe. Payment confirmation is required before the deposit can be reviewed by the platform.',iconName:'card'},
  {id:'crypto',name:'Crypto Wallet',type:'crypto',currency:'USDC / BTC / USDT / ETH / BNB / SOL / XRP',active:false,minDeposit:10,maxDeposit:1000000,feePercent:0,processingTime:'Blockchain confirmation',instructions:'Select a supported cryptocurrency, copy the displayed receiving wallet address, and send the payment from your external wallet or exchange.',iconName:'crypto'},
  {id:'skrill',name:'Skrill',type:'wallet',currency:'USD',active:false,minDeposit:10,maxDeposit:100000,feePercent:0,processingTime:'Provider confirmation',instructions:'Enable only after the live Skrill merchant account is configured.',iconName:'skrill'},
  {id:'neteller',name:'Neteller',type:'wallet',currency:'USD',active:false,minDeposit:10,maxDeposit:100000,feePercent:0,processingTime:'Provider confirmation',instructions:'Enable only after the live Neteller merchant account is configured.',iconName:'neteller'},
  {id:'paypal',name:'PayPal',type:'wallet',currency:'USD',active:false,minDeposit:10,maxDeposit:100000,feePercent:0,processingTime:'Provider confirmation',instructions:'Enable only after a live PayPal merchant integration is configured.',iconName:'paypal'}
];
const cryptoNames: Record<string,string> = {btc:'Bitcoin (BTC)',eth:'Ethereum (ETH)',usdt:'Tether (USDT)',usdc:'USD Coin (USDC)',sol:'Solana (SOL)',bnb:'BNB (BNB)',xrp:'XRP (XRP)'};

export function syncCryptoWalletPaymentMethods(wallets: Record<string,CryptoWalletConfig>, methods: PaymentMethodItem[] = defaultPaymentMethods): PaymentMethodItem[] {
  const keys = new Set(Object.keys(wallets));
  const configured = methods.filter(method => !method.id.startsWith('crypto-wallet-') && !keys.has(method.id));
  const walletMethods = Object.entries(wallets).filter(([,wallet]) => Boolean(wallet?.address) && wallet.active !== false).map(([key,wallet]) => {
    const existing = methods.find(method => method.id === key || method.id === `crypto-wallet-${key}` || (method.type === 'crypto' && method.currency?.toLowerCase() === key.toLowerCase()));
    return {
      ...existing,id:key,name:existing?.name || cryptoNames[key] || `${key.toUpperCase()} Crypto`,type:'crypto' as const,
      currency:existing?.currency || key.toUpperCase(),active:true,minDeposit:existing?.minDeposit ?? 10,
      maxDeposit:existing?.maxDeposit ?? 1000000,feePercent:existing?.feePercent ?? 0,
      processingTime:existing?.processingTime || 'Blockchain confirmation',walletAddress:wallet.address,
      network:wallet.network,memo:wallet.memo,
      instructions:existing?.instructions || `Send only ${key.toUpperCase()} on the ${wallet.network} network to the displayed receiving address.`,
      iconName:existing?.iconName || key
    };
  });
  return [...configured,...walletMethods];
}

function sanitizeBank(bank: any): BankSettingsConfig {
  if (!bank || bank.bankName === 'Axi Global Clearing Bank' || bank.accountNumber === '94820194821') return defaultBankSettings;
  return { ...defaultBankSettings,...bank,active:Boolean(bank.active ?? bank.enabled) };
}
export function getLocalPaymentConfig(): CentralPaymentConfig {
  try {
    const raw = safeStorage.getItem('axi_payment_config');
    const parsed = raw ? JSON.parse(raw) : {};
    const cryptoWallets = { ...defaultCryptoWallets,...(parsed.cryptoWallets || {}) };
    return {
      updatedAt:Number(parsed.updatedAt || Date.now()),cryptoWallets,
      bankSettings:sanitizeBank(parsed.bankSettings),
      paymentMethods:syncCryptoWalletPaymentMethods(cryptoWallets,parsed.paymentMethods || defaultPaymentMethods),
      autoApproveLimit:0,requireKycForDeposit:parsed.requireKycForDeposit ?? true,
      maintenanceMode:{...defaultMaintenanceMode,...(parsed.maintenanceMode || {})}
    };
  } catch {
    return {updatedAt:Date.now(),cryptoWallets:defaultCryptoWallets,bankSettings:defaultBankSettings,
      paymentMethods:syncCryptoWalletPaymentMethods(defaultCryptoWallets,defaultPaymentMethods),
      autoApproveLimit:0,requireKycForDeposit:true,maintenanceMode:defaultMaintenanceMode};
  }
}
export function saveLocalPaymentConfig(config: CentralPaymentConfig) {
  const normalized = {...config,paymentMethods:syncCryptoWalletPaymentMethods(config.cryptoWallets || {},config.paymentMethods || [])};
  safeStorage.setItem('axi_payment_config',JSON.stringify(normalized));
  safeStorage.setItem('axi_admin_wallet_settings',JSON.stringify(normalized.cryptoWallets));
  safeStorage.setItem('axi_admin_bank_settings',JSON.stringify(normalized.bankSettings));
  safeStorage.setItem('axi_payment_methods',JSON.stringify(normalized.paymentMethods));
  window.dispatchEvent(new Event('axi_payment_config_updated'));
  window.dispatchEvent(new Event('axi_admin_wallet_settings_updated'));
  window.dispatchEvent(new Event('axi_payment_methods_updated'));
}
function toServerMethods(config: CentralPaymentConfig) {
  const methods = config.paymentMethods || defaultPaymentMethods;
  const pick = (id:string) => methods.find(method => method.id === id);
  const walletRows = Object.entries(config.cryptoWallets || {}).map(([id,wallet]) => ({
    id,asset:wallet.asset || id.toUpperCase(),address:wallet.address,network:wallet.network,
    memo:wallet.memo || '',label:wallet.label || cryptoNames[id] || id.toUpperCase(),
    enabled:wallet.active !== false
  }));
  return {
    bankTransfer:{...(config.bankSettings || defaultBankSettings),enabled:Boolean(config.bankSettings?.active)},
    instantTransfer:{enabled:false},
    paypal:{...(pick('paypal') || {}),enabled:Boolean(pick('paypal')?.active)},
    skrill:{...(pick('skrill') || {}),enabled:Boolean(pick('skrill')?.active)},
    neteller:{...(pick('neteller') || {}),enabled:Boolean(pick('neteller')?.active)},
    crypto:walletRows,
    maintenanceMode:config.maintenanceMode || defaultMaintenanceMode,
    requireKycForDeposit:config.requireKycForDeposit ?? true
  };
}
function fromServerMethods(raw: any): CentralPaymentConfig {
  const methods = raw?.methods || {};
  const walletRows = Array.isArray(methods.crypto) ? methods.crypto : [];
  const wallets: Record<string,CryptoWalletConfig> = {};
  for (const row of walletRows) {
    if (!row || typeof row !== 'object') continue;
    const id = String(row.asset || row.id || '').toLowerCase().replace(/[^a-z0-9_-]/g,'');
    if (!id || !row.address || !row.network) continue;
    wallets[id] = {id,asset:row.asset || id.toUpperCase(),address:String(row.address),network:String(row.network),memo:String(row.memo || ''),label:String(row.label || ''),active:row.enabled !== false};
  }
  const bank = methods.bankTransfer || {};
  const bankSettings = sanitizeBank({...bank,active:Boolean(bank.enabled)});
  const paymentMethods = defaultPaymentMethods.map(method => {
    const saved = methods[method.id] || {};
    const active = method.id === 'card' ? Boolean(methods.cardEnabled) : method.id === 'crypto' ? walletRows.some((wallet:any)=>wallet?.address && wallet?.network && wallet.enabled !== false) : Boolean(saved.enabled);
    return {...method,active,...(saved.details || saved)};
  });
  const cryptoWallets = Object.keys(wallets).length ? wallets : {};
  return {
    updatedAt:Number(raw.updatedAt || Date.now()),cryptoWallets,bankSettings,
    paymentMethods:syncCryptoWalletPaymentMethods(cryptoWallets,paymentMethods),
    autoApproveLimit:0,requireKycForDeposit:methods.requireKycForDeposit ?? true,
    maintenanceMode:{...defaultMaintenanceMode,...(methods.maintenanceMode || {})}
  };
}
async function adminRequest(path:string,init:RequestInit = {}) {
  const headers = await authHeaders(init.headers ? Object.fromEntries(new Headers(init.headers).entries()) : {});
  return fetch(path,{...init,credentials:'include',cache:'no-store',headers});
}
export function subscribePaymentConfig(onData:(config:CentralPaymentConfig,isLiveFirestore:boolean)=>void):()=>void {
  let active = true;
  const refresh = async () => {
    try {
      const response = await adminRequest('/api/admin/payment-methods');
      const result = await response.json().catch(()=>({}));
      if (!response.ok || result.source !== 'postgres') throw new Error(result.error || 'PostgreSQL payment configuration is unavailable.');
      if (active) {
        const config = fromServerMethods(result);
        saveLocalPaymentConfig(config);
        onData(config,true);
      }
    } catch {
      if (active) onData(getLocalPaymentConfig(),false);
    }
  };
  void refresh();
  const timer = window.setInterval(() => { void refresh(); },15000);
  return () => { active = false; window.clearInterval(timer); };
}
export function subscribeSystemConfigWallets(onData:(wallets:Record<string,CryptoWalletConfig>,isLive:boolean)=>void):()=>void {
  return subscribePaymentConfig((config,isLive) => onData(config.cryptoWallets,isLive));
}
export async function updateSystemConfigWallets(wallets:Record<string,CryptoWalletConfig>):Promise<{success:boolean;firestoreSynced:boolean;message:string}> {
  const current = getLocalPaymentConfig();
  return updateCentralPaymentConfig({...current,cryptoWallets:wallets,paymentMethods:syncCryptoWalletPaymentMethods(wallets,current.paymentMethods)});
}
export async function updateCentralPaymentConfig(config:CentralPaymentConfig):Promise<{success:boolean;firestoreSynced:boolean;message:string}> {
  const normalized = {...config,paymentMethods:syncCryptoWalletPaymentMethods(config.cryptoWallets || {},config.paymentMethods || []),updatedAt:Date.now(),autoApproveLimit:0};
  try {
    const response = await adminRequest('/api/admin/payment-methods',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({methods:toServerMethods(normalized)})});
    const result = await response.json().catch(()=>({}));
    if (!response.ok || result.source !== 'postgres') throw new Error(result.error || 'Payment settings were not committed to PostgreSQL.');
    saveLocalPaymentConfig(normalized);
    return {success:true,firestoreSynced:true,message:'Payment configuration saved to PostgreSQL.'};
  } catch (error:any) {
    return {success:false,firestoreSynced:false,message:error?.message || 'Payment configuration could not be saved.'};
  }
}
