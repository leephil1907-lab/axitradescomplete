import { extraCuratedExactTranslation, extraCuratedTranslation } from './pageTranslations';

export const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English', nativeLabel: 'English', flag: '🇬🇧' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', flag: '🇫🇷' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', flag: '🇪🇸' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch', flag: '🇩🇪' },
  { code: 'it', label: 'Italian', nativeLabel: 'Italiano', flag: '🇮🇹' },
  { code: 'pt', label: 'Portuguese', nativeLabel: 'Português', flag: '🇵🇹' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', flag: '🇸🇦', rtl: true },
  { code: 'zh-CN', label: 'Simplified Chinese', nativeLabel: '简体中文', flag: '🇨🇳' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語', flag: '🇯🇵' },
] as const;

export type LanguageCode = typeof LANGUAGE_OPTIONS[number]['code'];
export type TranslatedLanguage = Exclude<LanguageCode, 'en'>;


const curatedPhraseMatchers = new Map<LanguageCode, Array<{ pattern: RegExp; value: string }>>();

function phraseMatchersFor(language: LanguageCode): Array<{ pattern: RegExp; value: string }> {
  const cached = curatedPhraseMatchers.get(language);
  if (cached) return cached;
  const dictionary = CURATED_TRANSLATIONS[language];
  const matchers = Object.entries(dictionary)
    .filter(([key]) => key.trim().length > 2)
    .sort(([a], [b]) => b.length - a.length)
    .map(([key, value]) => {
      const escaped = key.replace(/[|\\{}()[\]^$+*?.]/g, '\\export function normalizeLanguage(value: unknown): LanguageCode | undefined {');
      return {
        pattern: new RegExp('(^|[^\\p{L}\\p{N}_])(' + escaped + ')(?=$|[^\\p{L}\\p{N}_])', 'giu'),
        value,
      };
    });
  curatedPhraseMatchers.set(language, matchers);
  return matchers;
}

export function curatedPhraseTranslation(text: string, language: LanguageCode): string | undefined {
  const exact = curatedTranslation(text, language);
  if (exact) return exact;
  let result = text;
  for (const entry of phraseMatchersFor(language)) {
    result = result.replace(entry.pattern, (_match, prefix: string) => prefix + entry.value);
  }
  const pageResult = extraCuratedTranslation(result, language);
  if (pageResult) return pageResult;
  return result === text ? undefined : result;
}

export function normalizeLanguage(value: unknown): LanguageCode | undefined {
  const raw = String(value ?? '').trim().replace(/_/g, '-').toLowerCase();
  if (!raw) return undefined;
  const aliases: Record<string, LanguageCode> = { zh: 'zh-CN', 'zh-hans': 'zh-CN', en: 'en' };
  const candidate = aliases[raw] || raw;
  const exact = LANGUAGE_OPTIONS.find(option => option.code.toLowerCase() === candidate);
  if (exact) return exact.code;
  const base = raw.split('-')[0];
  const normalizedBase = aliases[base] || base;
  return LANGUAGE_OPTIONS.find(option => option.code.toLowerCase() === normalizedBase)?.code;
}

/**
 * Core public navigation is translated locally, so it works without a network
 * request. Longer copy uses the server-side non-Google fallback and remains
 * English when that fallback is unavailable.
 */
export const CURATED_TRANSLATIONS: Record<TranslatedLanguage, Record<string, string>> = {
  fr: {
    Markets: 'Marchés', Platforms: 'Plateformes', Accounts: 'Comptes', Funds: 'Fonds', Tools: 'Outils', Academy: 'Académie', Partners: 'Partenaires', Support: 'Assistance',
    Dashboard: 'Tableau de bord', Deposit: 'Déposer', 'Log in': 'Connexion', 'Open account': 'Ouvrir un compte', Search: 'Rechercher', Back: 'Retour', 'Dark mode': 'Mode sombre', 'Sign out': 'Déconnexion',
    'Profile and preferences': 'Profil et préférences', 'Trading accounts': 'Comptes de trading', 'Transaction history': 'Historique des transactions', 'Help and support': 'Aide et assistance', Funding: 'Financements',
    Forex: 'Forex', Crypto: 'Crypto', Indices: 'Indices', Commodities: 'Matières premières', Shares: 'Actions', 'All markets': 'Tous les marchés', Favorites: 'Favoris', Trade: 'Trader',
    Buy: 'Acheter', Sell: 'Vendre', Volume: 'Volume', Leverage: 'Effet de levier', Balance: 'Solde', Equity: 'Capitaux propres', Margin: 'Marge', 'Stop loss': 'Stop loss', 'Take profit': 'Prendre profit',
    Language: 'Langue', Preferences: 'Préférences', 'Display Currency': 'Devise d’affichage', 'Quick Links': 'Liens rapides', 'Help Centre': 'Centre d’aide', 'Legal Documents': 'Documents juridiques',
  },
  es: {
    Markets: 'Mercados', Platforms: 'Plataformas', Accounts: 'Cuentas', Funds: 'Fondos', Tools: 'Herramientas', Academy: 'Academia', Partners: 'Socios', Support: 'Soporte',
    Dashboard: 'Panel', Deposit: 'Depositar', 'Log in': 'Iniciar sesión', 'Open account': 'Abrir cuenta', Search: 'Buscar', Back: 'Atrás', 'Dark mode': 'Modo oscuro', 'Sign out': 'Cerrar sesión',
    'Profile and preferences': 'Perfil y preferencias', 'Trading accounts': 'Cuentas de trading', 'Transaction history': 'Historial de transacciones', 'Help and support': 'Ayuda y soporte', Funding: 'Financiación',
    Forex: 'Forex', Crypto: 'Cripto', Indices: 'Índices', Commodities: 'Materias primas', Shares: 'Acciones', 'All markets': 'Todos los mercados', Favorites: 'Favoritos', Trade: 'Operar',
    Buy: 'Comprar', Sell: 'Vender', Volume: 'Volumen', Leverage: 'Apalancamiento', Balance: 'Saldo', Equity: 'Patrimonio', Margin: 'Margen', 'Stop loss': 'Stop loss', 'Take profit': 'Tomar beneficios',
    Language: 'Idioma', Preferences: 'Preferencias', 'Display Currency': 'Moneda de visualización', 'Quick Links': 'Enlaces rápidos', 'Help Centre': 'Centro de ayuda', 'Legal Documents': 'Documentos legales',
  },
  de: {
    Markets: 'Märkte', Platforms: 'Plattformen', Accounts: 'Konten', Funds: 'Geld', Tools: 'Tools', Academy: 'Academy', Partners: 'Partner', Support: 'Support',
    Dashboard: 'Dashboard', Deposit: 'Einzahlen', 'Log in': 'Anmelden', 'Open account': 'Konto eröffnen', Search: 'Suche', Back: 'Zurück', 'Dark mode': 'Dunkelmodus', 'Sign out': 'Abmelden',
    'Profile and preferences': 'Profil und Einstellungen', 'Trading accounts': 'Trading-Konten', 'Transaction history': 'Transaktionsverlauf', 'Help and support': 'Hilfe und Support', Funding: 'Finanzierung',
    Forex: 'Forex', Crypto: 'Krypto', Indices: 'Indizes', Commodities: 'Rohstoffe', Shares: 'Aktien', 'All markets': 'Alle Märkte', Favorites: 'Favoriten', Trade: 'Handeln',
    Buy: 'Kaufen', Sell: 'Verkaufen', Volume: 'Volumen', Leverage: 'Hebel', Balance: 'Guthaben', Equity: 'Eigenkapital', Margin: 'Margin', 'Stop loss': 'Stop Loss', 'Take profit': 'Take Profit',
    Language: 'Sprache', Preferences: 'Einstellungen', 'Display Currency': 'Anzeigewährung', 'Quick Links': 'Schnelllinks', 'Help Centre': 'Hilfezentrum', 'Legal Documents': 'Rechtliche Dokumente',
  },
  it: {
    Markets: 'Mercati', Platforms: 'Piattaforme', Accounts: 'Account', Funds: 'Fondi', Tools: 'Strumenti', Academy: 'Accademia', Partners: 'Partner', Support: 'Supporto',
    Dashboard: 'Dashboard', Deposit: 'Deposita', 'Log in': 'Accedi', 'Open account': 'Apri un account', Search: 'Cerca', Back: 'Indietro', 'Dark mode': 'Modalità scura', 'Sign out': 'Esci',
    'Profile and preferences': 'Profilo e preferenze', 'Trading accounts': 'Conti di trading', 'Transaction history': 'Cronologia delle transazioni', 'Help and support': 'Aiuto e supporto', Funding: 'Finanziamenti',
    Forex: 'Forex', Crypto: 'Crypto', Indices: 'Indici', Commodities: 'Materie prime', Shares: 'Azioni', 'All markets': 'Tutti i mercati', Favorites: 'Preferiti', Trade: 'Opera',
    Buy: 'Acquista', Sell: 'Vendi', Volume: 'Volume', Leverage: 'Leva', Balance: 'Saldo', Equity: 'Patrimonio', Margin: 'Margine', 'Stop loss': 'Stop loss', 'Take profit': 'Prendi profitto',
    Language: 'Lingua', Preferences: 'Preferenze', 'Display Currency': 'Valuta di visualizzazione', 'Quick Links': 'Collegamenti rapidi', 'Help Centre': 'Centro assistenza', 'Legal Documents': 'Documenti legali',
  },
  pt: {
    Markets: 'Mercados', Platforms: 'Plataformas', Accounts: 'Contas', Funds: 'Fundos', Tools: 'Ferramentas', Academy: 'Academia', Partners: 'Parceiros', Support: 'Suporte',
    Dashboard: 'Painel', Deposit: 'Depositar', 'Log in': 'Entrar', 'Open account': 'Abrir conta', Search: 'Pesquisar', Back: 'Voltar', 'Dark mode': 'Modo escuro', 'Sign out': 'Sair',
    'Profile and preferences': 'Perfil e preferências', 'Trading accounts': 'Contas de trading', 'Transaction history': 'Histórico de transações', 'Help and support': 'Ajuda e suporte', Funding: 'Financiamento',
    Forex: 'Forex', Crypto: 'Cripto', Indices: 'Índices', Commodities: 'Matérias-primas', Shares: 'Ações', 'All markets': 'Todos os mercados', Favorites: 'Favoritos', Trade: 'Negociar',
    Buy: 'Comprar', Sell: 'Vender', Volume: 'Volume', Leverage: 'Alavancagem', Balance: 'Saldo', Equity: 'Patrimônio', Margin: 'Margem', 'Stop loss': 'Stop loss', 'Take profit': 'Tomar lucro',
    Language: 'Idioma', Preferences: 'Preferências', 'Display Currency': 'Moeda de exibição', 'Quick Links': 'Links rápidos', 'Help Centre': 'Central de ajuda', 'Legal Documents': 'Documentos legais',
  },
  ar: {
    Markets: 'الأسواق', Platforms: 'المنصات', Accounts: 'الحسابات', Funds: 'الأموال', Tools: 'الأدوات', Academy: 'الأكاديمية', Partners: 'الشركاء', Support: 'الدعم',
    Dashboard: 'لوحة التحكم', Deposit: 'إيداع', 'Log in': 'تسجيل الدخول', 'Open account': 'فتح حساب', Search: 'بحث', Back: 'رجوع', 'Dark mode': 'الوضع الداكن', 'Sign out': 'تسجيل الخروج',
    'Profile and preferences': 'الملف الشخصي والتفضيلات', 'Trading accounts': 'حسابات التداول', 'Transaction history': 'سجل المعاملات', 'Help and support': 'المساعدة والدعم', Funding: 'التمويل',
    Forex: 'الفوركس', Crypto: 'العملات الرقمية', Indices: 'المؤشرات', Commodities: 'السلع', Shares: 'الأسهم', 'All markets': 'جميع الأسواق', Favorites: 'المفضلة', Trade: 'تداول',
    Buy: 'شراء', Sell: 'بيع', Volume: 'الحجم', Leverage: 'الرافعة المالية', Balance: 'الرصيد', Equity: 'حقوق الملكية', Margin: 'الهامش', 'Stop loss': 'وقف الخسارة', 'Take profit': 'جني الأرباح',
    Language: 'اللغة', Preferences: 'التفضيلات', 'Display Currency': 'عملة العرض', 'Quick Links': 'روابط سريعة', 'Help Centre': 'مركز المساعدة', 'Legal Documents': 'المستندات القانونية',
  },
  'zh-CN': {
    Markets: '市场', Platforms: '平台', Accounts: '账户', Funds: '资金', Tools: '工具', Academy: '学院', Partners: '合作伙伴', Support: '支持',
    Dashboard: '仪表盘', Deposit: '存款', 'Log in': '登录', 'Open account': '开立账户', Search: '搜索', Back: '返回', 'Dark mode': '深色模式', 'Sign out': '退出登录',
    'Profile and preferences': '个人资料和偏好', 'Trading accounts': '交易账户', 'Transaction history': '交易记录', 'Help and support': '帮助与支持', Funding: '资金',
    Forex: '外汇', Crypto: '加密货币', Indices: '指数', Commodities: '大宗商品', Shares: '股票', 'All markets': '所有市场', Favorites: '收藏', Trade: '交易',
    Buy: '买入', Sell: '卖出', Volume: '交易量', Leverage: '杠杆', Balance: '余额', Equity: '净值', Margin: '保证金', 'Stop loss': '止损', 'Take profit': '止盈',
    Language: '语言', Preferences: '偏好设置', 'Display Currency': '显示货币', 'Quick Links': '快捷链接', 'Help Centre': '帮助中心', 'Legal Documents': '法律文件',
  },
  ja: {
    Markets: 'マーケット', Platforms: 'プラットフォーム', Accounts: 'アカウント', Funds: '資金', Tools: 'ツール', Academy: 'アカデミー', Partners: 'パートナー', Support: 'サポート',
    Dashboard: 'ダッシュボード', Deposit: '入金', 'Log in': 'ログイン', 'Open account': 'アカウントを開設', Search: '検索', Back: '戻る', 'Dark mode': 'ダークモード', 'Sign out': 'ログアウト',
    'Profile and preferences': 'プロフィールと設定', 'Trading accounts': '取引アカウント', 'Transaction history': '取引履歴', 'Help and support': 'ヘルプとサポート', Funding: '資金',
    Forex: '外国為替', Crypto: '暗号資産', Indices: '指数', Commodities: '商品', Shares: '株式', 'All markets': 'すべての市場', Favorites: 'お気に入り', Trade: '取引',
    Buy: '買い', Sell: '売り', Volume: '数量', Leverage: 'レバレッジ', Balance: '残高', Equity: '純資産', Margin: '証拠金', 'Stop loss': '損切り', 'Take profit': '利確',
    Language: '言語', Preferences: '設定', 'Display Currency': '表示通貨', 'Quick Links': 'クイックリンク', 'Help Centre': 'ヘルプセンター', 'Legal Documents': '法的文書',
  },
};

export function curatedTranslation(text: string, language: LanguageCode): string | undefined {
  if (language === 'en') return undefined;
  return CURATED_TRANSLATIONS[language][text] ?? extraCuratedExactTranslation(text, language);
}
