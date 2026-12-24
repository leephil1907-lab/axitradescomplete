type Dictionary = Record<string, string>;

const dictionaries: Record<string, Dictionary> = {
  es: {
    Markets:'Mercados', Platforms:'Plataformas', Accounts:'Cuentas', Funds:'Fondos', Tools:'Herramientas', Academy:'Academia', Partners:'Socios', Support:'Soporte',
    'All markets':'Todos los mercados', CFDs:'CFD', Perpetuals:'Perpetuos', 'Spot crypto':'Criptomonedas al contado', 'Economic calendar':'Calendario económico',
    'Live gold prices':'Precio del oro en vivo', 'Live oil prices':'Precio del petróleo en vivo', 'Live spreads':'Spreads en vivo',
    'Platform overview':'Resumen de plataformas', 'MetaTrader 4':'MetaTrader 4', 'MetaTrader 5':'MetaTrader 5', WebTrader:'WebTrader', 'Mobile trading':'Trading móvil', 'Platform guides':'Guías de plataformas',
    'Account types':'Tipos de cuenta', 'Axi Select':'Axi Select', 'Copy Trading':'Copy Trading', 'Trading fees':'Comisiones de trading', 'Islamic account':'Cuenta islámica', 'Demo account':'Cuenta demo',
    'Log in':'Iniciar sesión', 'Funding overview':'Resumen de depósitos', Deposit:'Depositar', 'Transaction history':'Historial de transacciones', 'Trading tools':'Herramientas de trading',
    'Trading simulator':'Simulador de trading', 'Holidays calendar':'Calendario de festivos', 'Dividend schedule':'Calendario de dividendos', 'Contract rollovers':'Vencimientos de contratos', 'Forex VPS':'VPS para Forex',
    Courses:'Cursos', 'Trading glossary':'Glosario de trading', 'Crypto glossary':'Glosario de criptomonedas', Webinars:'Seminarios web', eBooks:'Libros electrónicos', Insights:'Análisis', 'Getting started':'Primeros pasos',
    'Partner program':'Programa de socios', Promotions:'Promociones', 'Help centre':'Centro de ayuda', 'Contact us':'Contáctanos', 'About us':'Sobre nosotros', Careers:'Carreras', Legal:'Información legal',
    Featured:'Destacado', Dashboard:'Panel', 'Profile and preferences':'Perfil y preferencias', Funding:'Depósitos y retiros', 'Trading accounts':'Cuentas de trading', 'Help and support':'Ayuda y soporte',
    'Dark mode':'Modo oscuro', 'Sign out':'Cerrar sesión', 'Open account':'Abrir cuenta', Search:'Buscar', Back:'Atrás',
    'Ready to start trading?':'¿Listo para empezar a operar?', 'Open an account in minutes and access global markets.':'Abre una cuenta en minutos y accede a los mercados globales.',
    Essentials:'Información esencial', 'Payment Methods':'Métodos de pago', 'Download MT4':'Descargar MT4', 'Download MT5':'Descargar MT5', 'Download Axi App':'Descargar la app de Axi',
    Trading:'Trading', 'Account Types':'Tipos de cuenta', 'Live prices':'Precios en vivo', Education:'Educación', 'Axi Academy':'Axi Academy', 'Free eBooks':'eBooks gratuitos',
    Partnerships:'Asociaciones', 'Introducing Brokers':'Brokers introductores', 'Affiliate Programme':'Programa de afiliados', 'Legal Documentation':'Documentación legal',
    'Product Schedule':'Calendario de productos', 'Client Agreement':'Acuerdo del cliente', 'Complaints Handling':'Gestión de reclamaciones', 'Privacy Policy':'Política de privacidad',
    'Website Terms & Conditions':'Términos y condiciones del sitio web', Company:'Empresa', Responsibility:'Responsabilidad', 'Client support':'Atención al cliente',
    'Request a callback':'Solicitar una llamada', WhatsApp:'WhatsApp', 'Help Centre':'Centro de ayuda', Email:'Correo electrónico',
    'Explore available markets':'Explora los mercados disponibles', 'View all markets':'Ver todos los mercados', 'Choose your platform':'Elige tu plataforma', 'Compare platforms':'Comparar plataformas',
    'Explore trading accounts':'Explora las cuentas de trading', 'Get started':'Comenzar', 'Manage your funds':'Gestiona tus fondos', 'Deposit funds':'Depositar fondos',
    'Sharpen your edge':'Mejora tu estrategia', 'Explore tools':'Explorar herramientas', 'Learn about the markets':'Aprende sobre los mercados', 'Start learning':'Empezar a aprender',
    'Partner with us':'Conviértete en socio', 'Get help':'Obtener ayuda', 'Profile & Settings':'Perfil y configuración', Language:'Idioma', 'Display Currency':'Moneda de visualización',
    'Dark Mode':'Modo oscuro', 'Switch between light and dark theme':'Cambiar entre el tema claro y oscuro', 'Quick Links':'Enlaces rápidos'
  },
  fr: {
    Markets:'Marchés', Platforms:'Plateformes', Accounts:'Comptes', Funds:'Fonds', Tools:'Outils', Academy:'Académie', Partners:'Partenaires', Support:'Assistance',
    'All markets':'Tous les marchés', CFDs:'CFD', Perpetuals:'Contrats perpétuels', 'Spot crypto':'Crypto au comptant', 'Economic calendar':'Calendrier économique',
    'Live gold prices':'Cours de l’or en direct', 'Live oil prices':'Cours du pétrole en direct', 'Live spreads':'Spreads en direct',
    'Platform overview':'Présentation des plateformes', 'Mobile trading':'Trading mobile', 'Platform guides':'Guides des plateformes',
    'Account types':'Types de comptes', 'Trading fees':'Frais de trading', 'Islamic account':'Compte islamique', 'Demo account':'Compte démo',
    'Log in':'Connexion', 'Funding overview':'Aperçu des dépôts', Deposit:'Déposer', 'Transaction history':'Historique des transactions', 'Trading tools':'Outils de trading',
    'Trading simulator':'Simulateur de trading', 'Holidays calendar':'Calendrier des jours fériés', 'Dividend schedule':'Calendrier des dividendes', 'Contract rollovers':'Échéances des contrats', 'Forex VPS':'VPS Forex',
    Courses:'Cours', 'Trading glossary':'Glossaire du trading', 'Crypto glossary':'Glossaire crypto', Webinars:'Webinaires', eBooks:'Livres numériques', Insights:'Analyses', 'Getting started':'Pour commencer',
    'Partner program':'Programme partenaires', Promotions:'Promotions', 'Help centre':'Centre d’aide', 'Contact us':'Nous contacter', 'About us':'À propos', Careers:'Carrières', Legal:'Mentions légales',
    Featured:'À la une', Dashboard:'Tableau de bord', 'Profile and preferences':'Profil et préférences', Funding:'Dépôts et retraits', 'Trading accounts':'Comptes de trading', 'Help and support':'Aide et assistance',
    'Dark mode':'Mode sombre', 'Sign out':'Se déconnecter', 'Open account':'Ouvrir un compte', Search:'Rechercher', Back:'Retour',
    'Ready to start trading?':'Prêt à commencer à trader ?', 'Open an account in minutes and access global markets.':'Ouvrez un compte en quelques minutes et accédez aux marchés mondiaux.',
    Essentials:'Essentiel', 'Payment Methods':'Moyens de paiement', 'Download MT4':'Télécharger MT4', 'Download MT5':'Télécharger MT5', 'Download Axi App':'Télécharger l’application Axi',
    Trading:'Trading', 'Account Types':'Types de comptes', 'Live prices':'Cours en direct', Education:'Formation', 'Axi Academy':'Axi Academy', 'Free eBooks':'Livres numériques gratuits',
    Partnerships:'Partenariats', 'Introducing Brokers':'Courtiers introducteurs', 'Affiliate Programme':'Programme d’affiliation', 'Legal Documentation':'Documents juridiques',
    'Product Schedule':'Calendrier des produits', 'Client Agreement':'Convention client', 'Complaints Handling':'Traitement des réclamations', 'Privacy Policy':'Politique de confidentialité',
    'Website Terms & Conditions':'Conditions générales du site', Company:'Entreprise', Responsibility:'Responsabilité', 'Client support':'Assistance client',
    'Request a callback':'Demander à être rappelé', WhatsApp:'WhatsApp', 'Help Centre':'Centre d’aide', Email:'E-mail',
    'Explore available markets':'Découvrez les marchés disponibles', 'View all markets':'Voir tous les marchés', 'Choose your platform':'Choisissez votre plateforme', 'Compare platforms':'Comparer les plateformes',
    'Explore trading accounts':'Découvrez les comptes de trading', 'Get started':'Commencer', 'Manage your funds':'Gérez vos fonds', 'Deposit funds':'Déposer des fonds',
    'Sharpen your edge':'Affinez votre stratégie', 'Explore tools':'Découvrir les outils', 'Learn about the markets':'Découvrez les marchés', 'Start learning':'Commencer à apprendre',
    'Partner with us':'Devenez partenaire', 'Get help':'Obtenir de l’aide', 'Profile & Settings':'Profil et paramètres', Language:'Langue', 'Display Currency':'Devise d’affichage',
    'Dark Mode':'Mode sombre', 'Switch between light and dark theme':'Basculer entre le thème clair et sombre', 'Quick Links':'Liens rapides'
  },
  de: {
    Markets:'Märkte', Platforms:'Plattformen', Accounts:'Konten', Funds:'Guthaben', Tools:'Tools', Academy:'Akademie', Partners:'Partner', Support:'Support',
    'All markets':'Alle Märkte', CFDs:'CFDs', Perpetuals:'Perpetuals', 'Spot crypto':'Krypto-Spot', 'Economic calendar':'Wirtschaftskalender',
    'Live gold prices':'Goldkurse in Echtzeit', 'Live oil prices':'Ölkurse in Echtzeit', 'Live spreads':'Spreads in Echtzeit',
    'Platform overview':'Plattformübersicht', 'Mobile trading':'Mobiles Trading', 'Platform guides':'Plattformleitfäden',
    'Account types':'Kontotypen', 'Trading fees':'Trading-Gebühren', 'Islamic account':'Islamisches Konto', 'Demo account':'Demokonto',
    'Log in':'Anmelden', 'Funding overview':'Einzahlungsübersicht', Deposit:'Einzahlen', 'Transaction history':'Transaktionsverlauf', 'Trading tools':'Trading-Tools',
    'Trading simulator':'Trading-Simulator', 'Holidays calendar':'Feiertagskalender', 'Dividend schedule':'Dividendenkalender', 'Contract rollovers':'Kontraktwechsel', 'Forex VPS':'Forex-VPS',
    Courses:'Kurse', 'Trading glossary':'Trading-Glossar', 'Crypto glossary':'Krypto-Glossar', Webinars:'Webinare', eBooks:'E-Books', Insights:'Einblicke', 'Getting started':'Erste Schritte',
    'Partner program':'Partnerprogramm', Promotions:'Aktionen', 'Help centre':'Hilfe-Center', 'Contact us':'Kontakt', 'About us':'Über uns', Careers:'Karriere', Legal:'Rechtliches',
    Featured:'Empfohlen', Dashboard:'Dashboard', 'Profile and preferences':'Profil und Einstellungen', Funding:'Ein- und Auszahlungen', 'Trading accounts':'Trading-Konten', 'Help and support':'Hilfe und Support',
    'Dark mode':'Dunkelmodus', 'Sign out':'Abmelden', 'Open account':'Konto eröffnen', Search:'Suchen', Back:'Zurück',
    'Ready to start trading?':'Bereit für den Handel?', 'Open an account in minutes and access global markets.':'Eröffnen Sie in wenigen Minuten ein Konto und greifen Sie auf globale Märkte zu.',
    Essentials:'Wichtiges', 'Payment Methods':'Zahlungsmethoden', 'Download MT4':'MT4 herunterladen', 'Download MT5':'MT5 herunterladen', 'Download Axi App':'Axi-App herunterladen',
    Trading:'Trading', 'Account Types':'Kontotypen', 'Live prices':'Echtzeitkurse', Education:'Bildung', 'Axi Academy':'Axi Academy', 'Free eBooks':'Kostenlose E-Books',
    Partnerships:'Partnerschaften', 'Introducing Brokers':'Introducing Broker', 'Affiliate Programme':'Partnerprogramm', 'Legal Documentation':'Rechtliche Dokumente',
    'Product Schedule':'Produktübersicht', 'Client Agreement':'Kundenvereinbarung', 'Complaints Handling':'Beschwerdemanagement', 'Privacy Policy':'Datenschutzerklärung',
    'Website Terms & Conditions':'Website-Nutzungsbedingungen', Company:'Unternehmen', Responsibility:'Verantwortung', 'Client support':'Kundenservice',
    'Request a callback':'Rückruf anfordern', WhatsApp:'WhatsApp', 'Help Centre':'Hilfe-Center', Email:'E-Mail',
    'Explore available markets':'Verfügbare Märkte entdecken', 'View all markets':'Alle Märkte ansehen', 'Choose your platform':'Plattform auswählen', 'Compare platforms':'Plattformen vergleichen',
    'Explore trading accounts':'Trading-Konten entdecken', 'Get started':'Jetzt starten', 'Manage your funds':'Guthaben verwalten', 'Deposit funds':'Geld einzahlen',
    'Sharpen your edge':'Verbessern Sie Ihren Vorsprung', 'Explore tools':'Tools entdecken', 'Learn about the markets':'Mehr über die Märkte erfahren', 'Start learning':'Jetzt lernen',
    'Partner with us':'Partner werden', 'Get help':'Hilfe erhalten', 'Profile & Settings':'Profil und Einstellungen', Language:'Sprache', 'Display Currency':'Anzeigewährung',
    'Dark Mode':'Dunkelmodus', 'Switch between light and dark theme':'Zwischen hellem und dunklem Design wechseln', 'Quick Links':'Schnellzugriffe'
  },
  pt: {
    Markets:'Mercados', Platforms:'Plataformas', Accounts:'Contas', Funds:'Fundos', Tools:'Ferramentas', Academy:'Academia', Partners:'Parceiros', Support:'Suporte',
    'All markets':'Todos os mercados', CFDs:'CFDs', Perpetuals:'Perpétuos', 'Spot crypto':'Criptomoedas à vista', 'Economic calendar':'Calendário económico',
    'Live gold prices':'Preço do ouro em tempo real', 'Live oil prices':'Preço do petróleo em tempo real', 'Live spreads':'Spreads em tempo real',
    'Platform overview':'Visão geral das plataformas', 'Mobile trading':'Trading móvel', 'Platform guides':'Guias das plataformas',
    'Account types':'Tipos de conta', 'Trading fees':'Taxas de trading', 'Islamic account':'Conta islâmica', 'Demo account':'Conta de demonstração',
    'Log in':'Iniciar sessão', 'Funding overview':'Visão geral dos depósitos', Deposit:'Depositar', 'Transaction history':'Histórico de transações', 'Trading tools':'Ferramentas de trading',
    'Trading simulator':'Simulador de trading', 'Holidays calendar':'Calendário de feriados', 'Dividend schedule':'Calendário de dividendos', 'Contract rollovers':'Vencimentos de contratos', 'Forex VPS':'VPS Forex',
    Courses:'Cursos', 'Trading glossary':'Glossário de trading', 'Crypto glossary':'Glossário de cripto', Webinars:'Webinars', eBooks:'eBooks', Insights:'Análises', 'Getting started':'Primeiros passos',
    'Partner program':'Programa de parceiros', Promotions:'Promoções', 'Help centre':'Centro de ajuda', 'Contact us':'Contacte-nos', 'About us':'Sobre nós', Careers:'Carreiras', Legal:'Informações legais',
    Featured:'Em destaque', Dashboard:'Painel', 'Profile and preferences':'Perfil e preferências', Funding:'Depósitos e levantamentos', 'Trading accounts':'Contas de trading', 'Help and support':'Ajuda e suporte',
    'Dark mode':'Modo escuro', 'Sign out':'Terminar sessão', 'Open account':'Abrir conta', Search:'Pesquisar', Back:'Voltar',
    'Ready to start trading?':'Pronto para começar a negociar?', 'Open an account in minutes and access global markets.':'Abra uma conta em minutos e aceda aos mercados globais.',
    Essentials:'Essenciais', 'Payment Methods':'Métodos de pagamento', 'Download MT4':'Transferir MT4', 'Download MT5':'Transferir MT5', 'Download Axi App':'Transferir a aplicação Axi',
    Trading:'Trading', 'Account Types':'Tipos de conta', 'Live prices':'Preços em tempo real', Education:'Educação', 'Axi Academy':'Axi Academy', 'Free eBooks':'eBooks gratuitos',
    Partnerships:'Parcerias', 'Introducing Brokers':'Parceiros introdutores', 'Affiliate Programme':'Programa de afiliados', 'Legal Documentation':'Documentação legal',
    'Product Schedule':'Calendário de produtos', 'Client Agreement':'Acordo do cliente', 'Complaints Handling':'Gestão de reclamações', 'Privacy Policy':'Política de privacidade',
    'Website Terms & Conditions':'Termos e condições do website', Company:'Empresa', Responsibility:'Responsabilidade', 'Client support':'Apoio ao cliente',
    'Request a callback':'Solicitar uma chamada', WhatsApp:'WhatsApp', 'Help Centre':'Centro de ajuda', Email:'E-mail',
    'Explore available markets':'Explore os mercados disponíveis', 'View all markets':'Ver todos os mercados', 'Choose your platform':'Escolha a sua plataforma', 'Compare platforms':'Comparar plataformas',
    'Explore trading accounts':'Explore as contas de trading', 'Get started':'Começar', 'Manage your funds':'Gira os seus fundos', 'Deposit funds':'Depositar fundos',
    'Sharpen your edge':'Melhore a sua estratégia', 'Explore tools':'Explorar ferramentas', 'Learn about the markets':'Conheça os mercados', 'Start learning':'Começar a aprender',
    'Partner with us':'Seja nosso parceiro', 'Get help':'Obter ajuda', 'Profile & Settings':'Perfil e definições', Language:'Idioma', 'Display Currency':'Moeda de apresentação',
    'Dark Mode':'Modo escuro', 'Switch between light and dark theme':'Alternar entre tema claro e escuro', 'Quick Links':'Ligações rápidas'
  },
  ar: {
    Markets:'الأسواق', Platforms:'المنصات', Accounts:'الحسابات', Funds:'الأموال', Tools:'الأدوات', Academy:'الأكاديمية', Partners:'الشركاء', Support:'الدعم',
    'All markets':'جميع الأسواق', CFDs:'عقود الفروقات', Perpetuals:'العقود الدائمة', 'Spot crypto':'العملات الرقمية الفورية', 'Economic calendar':'التقويم الاقتصادي',
    'Live gold prices':'أسعار الذهب المباشرة', 'Live oil prices':'أسعار النفط المباشرة', 'Live spreads':'فروق الأسعار المباشرة',
    'Platform overview':'نظرة عامة على المنصات', 'Mobile trading':'التداول عبر الهاتف', 'Platform guides':'أدلة المنصات',
    'Account types':'أنواع الحسابات', 'Trading fees':'رسوم التداول', 'Islamic account':'حساب إسلامي', 'Demo account':'حساب تجريبي',
    'Log in':'تسجيل الدخول', 'Funding overview':'نظرة عامة على الإيداع', Deposit:'إيداع', 'Transaction history':'سجل المعاملات', 'Trading tools':'أدوات التداول',
    'Trading simulator':'محاكي التداول', 'Holidays calendar':'تقويم العطلات', 'Dividend schedule':'جدول توزيعات الأرباح', 'Contract rollovers':'تواريخ تجديد العقود', 'Forex VPS':'خادم فوركس افتراضي',
    Courses:'الدورات', 'Trading glossary':'مسرد التداول', 'Crypto glossary':'مسرد العملات الرقمية', Webinars:'الندوات عبر الإنترنت', eBooks:'كتب إلكترونية', Insights:'رؤى السوق', 'Getting started':'البدء',
    'Partner program':'برنامج الشركاء', Promotions:'العروض الترويجية', 'Help centre':'مركز المساعدة', 'Contact us':'اتصل بنا', 'About us':'من نحن', Careers:'الوظائف', Legal:'المعلومات القانونية',
    Featured:'مميز', Dashboard:'لوحة التحكم', 'Profile and preferences':'الملف الشخصي والتفضيلات', Funding:'الإيداع والسحب', 'Trading accounts':'حسابات التداول', 'Help and support':'المساعدة والدعم',
    'Dark mode':'الوضع الداكن', 'Sign out':'تسجيل الخروج', 'Open account':'افتح حساباً', Search:'بحث', Back:'رجوع',
    'Ready to start trading?':'هل أنت مستعد لبدء التداول؟', 'Open an account in minutes and access global markets.':'افتح حساباً خلال دقائق وتمتع بالوصول إلى الأسواق العالمية.',
    Essentials:'الأساسيات', 'Payment Methods':'طرق الدفع', 'Download MT4':'تنزيل MT4', 'Download MT5':'تنزيل MT5', 'Download Axi App':'تنزيل تطبيق Axi',
    Trading:'التداول', 'Account Types':'أنواع الحسابات', 'Live prices':'الأسعار المباشرة', Education:'التعليم', 'Axi Academy':'أكاديمية Axi', 'Free eBooks':'كتب إلكترونية مجانية',
    Partnerships:'الشراكات', 'Introducing Brokers':'وسطاء التعريف', 'Affiliate Programme':'برنامج التسويق بالعمولة', 'Legal Documentation':'المستندات القانونية',
    'Product Schedule':'جدول المنتجات', 'Client Agreement':'اتفاقية العميل', 'Complaints Handling':'معالجة الشكاوى', 'Privacy Policy':'سياسة الخصوصية',
    'Website Terms & Conditions':'شروط وأحكام الموقع', Company:'الشركة', Responsibility:'المسؤولية', 'Client support':'دعم العملاء',
    'Request a callback':'طلب معاودة الاتصال', WhatsApp:'واتساب', 'Help Centre':'مركز المساعدة', Email:'البريد الإلكتروني',
    'Explore available markets':'استكشف الأسواق المتاحة', 'View all markets':'عرض جميع الأسواق', 'Choose your platform':'اختر منصتك', 'Compare platforms':'مقارنة المنصات',
    'Explore trading accounts':'استكشف حسابات التداول', 'Get started':'ابدأ الآن', 'Manage your funds':'إدارة أموالك', 'Deposit funds':'إيداع الأموال',
    'Sharpen your edge':'عزز ميزتك', 'Explore tools':'استكشف الأدوات', 'Learn about the markets':'تعرف على الأسواق', 'Start learning':'ابدأ التعلم',
    'Partner with us':'كن شريكاً لنا', 'Get help':'احصل على المساعدة', 'Profile & Settings':'الملف الشخصي والإعدادات', Language:'اللغة', 'Display Currency':'عملة العرض',
    'Dark Mode':'الوضع الداكن', 'Switch between light and dark theme':'التبديل بين المظهر الفاتح والداكن', 'Quick Links':'روابط سريعة'
  },
  'zh-CN': {
    Markets:'市场', Platforms:'交易平台', Accounts:'账户', Funds:'资金', Tools:'工具', Academy:'学院', Partners:'合作伙伴', Support:'支持',
    'All markets':'全部市场', CFDs:'差价合约', Perpetuals:'永续合约', 'Spot crypto':'现货加密货币', 'Economic calendar':'经济日历',
    'Live gold prices':'实时黄金价格', 'Live oil prices':'实时原油价格', 'Live spreads':'实时点差',
    'Platform overview':'平台概览', 'Mobile trading':'移动交易', 'Platform guides':'平台指南',
    'Account types':'账户类型', 'Trading fees':'交易费用', 'Islamic account':'伊斯兰账户', 'Demo account':'模拟账户',
    'Log in':'登录', 'Funding overview':'资金概览', Deposit:'存款', 'Transaction history':'交易记录', 'Trading tools':'交易工具',
    'Trading simulator':'交易模拟器', 'Holidays calendar':'假期日历', 'Dividend schedule':'股息日程', 'Contract rollovers':'合约展期', 'Forex VPS':'外汇 VPS',
    Courses:'课程', 'Trading glossary':'交易术语表', 'Crypto glossary':'加密货币术语表', Webinars:'网络研讨会', eBooks:'电子书', Insights:'市场洞察', 'Getting started':'入门指南',
    'Partner program':'合作伙伴计划', Promotions:'促销活动', 'Help centre':'帮助中心', 'Contact us':'联系我们', 'About us':'关于我们', Careers:'职业机会', Legal:'法律信息',
    Featured:'精选', Dashboard:'控制面板', 'Profile and preferences':'个人资料与偏好设置', Funding:'存款与取款', 'Trading accounts':'交易账户', 'Help and support':'帮助与支持',
    'Dark mode':'深色模式', 'Sign out':'退出登录', 'Open account':'开立账户', Search:'搜索', Back:'返回',
    'Ready to start trading?':'准备开始交易了吗？', 'Open an account in minutes and access global markets.':'只需几分钟即可开立账户，进入全球市场。',
    Essentials:'基础信息', 'Payment Methods':'付款方式', 'Download MT4':'下载 MT4', 'Download MT5':'下载 MT5', 'Download Axi App':'下载 Axi 应用',
    Trading:'交易', 'Account Types':'账户类型', 'Live prices':'实时价格', Education:'教育', 'Axi Academy':'Axi 学院', 'Free eBooks':'免费电子书',
    Partnerships:'合作伙伴关系', 'Introducing Brokers':'介绍经纪商', 'Affiliate Programme':'联盟计划', 'Legal Documentation':'法律文件',
    'Product Schedule':'产品日程', 'Client Agreement':'客户协议', 'Complaints Handling':'投诉处理', 'Privacy Policy':'隐私政策',
    'Website Terms & Conditions':'网站条款与条件', Company:'公司', Responsibility:'责任', 'Client support':'客户支持',
    'Request a callback':'申请回电', WhatsApp:'WhatsApp', 'Help Centre':'帮助中心', Email:'电子邮件',
    'Explore available markets':'探索可交易市场', 'View all markets':'查看全部市场', 'Choose your platform':'选择您的平台', 'Compare platforms':'比较平台',
    'Explore trading accounts':'探索交易账户', 'Get started':'开始使用', 'Manage your funds':'管理资金', 'Deposit funds':'存入资金',
    'Sharpen your edge':'提升交易优势', 'Explore tools':'探索工具', 'Learn about the markets':'了解市场', 'Start learning':'开始学习',
    'Partner with us':'成为我们的合作伙伴', 'Get help':'获取帮助', 'Profile & Settings':'个人资料与设置', Language:'语言', 'Display Currency':'显示货币',
    'Dark Mode':'深色模式', 'Switch between light and dark theme':'切换浅色和深色主题', 'Quick Links':'快捷链接'
  },
  ja: {
    Markets:'マーケット', Platforms:'取引プラットフォーム', Accounts:'口座', Funds:'資金', Tools:'ツール', Academy:'アカデミー', Partners:'パートナー', Support:'サポート',
    'All markets':'すべてのマーケット', CFDs:'CFD', Perpetuals:'無期限契約', 'Spot crypto':'暗号資産現物', 'Economic calendar':'経済カレンダー',
    'Live gold prices':'金価格（リアルタイム）', 'Live oil prices':'原油価格（リアルタイム）', 'Live spreads':'スプレッド（リアルタイム）',
    'Platform overview':'プラットフォーム概要', 'Mobile trading':'モバイル取引', 'Platform guides':'プラットフォームガイド',
    'Account types':'口座タイプ', 'Trading fees':'取引手数料', 'Islamic account':'イスラム口座', 'Demo account':'デモ口座',
    'Log in':'ログイン', 'Funding overview':'入出金の概要', Deposit:'入金', 'Transaction history':'取引履歴', 'Trading tools':'取引ツール',
    'Trading simulator':'取引シミュレーター', 'Holidays calendar':'休場日カレンダー', 'Dividend schedule':'配当スケジュール', 'Contract rollovers':'限月切替', 'Forex VPS':'Forex VPS',
    Courses:'コース', 'Trading glossary':'取引用語集', 'Crypto glossary':'暗号資産用語集', Webinars:'ウェビナー', eBooks:'電子書籍', Insights:'マーケット分析', 'Getting started':'はじめに',
    'Partner program':'パートナープログラム', Promotions:'キャンペーン', 'Help centre':'ヘルプセンター', 'Contact us':'お問い合わせ', 'About us':'会社概要', Careers:'採用情報', Legal:'法的情報',
    Featured:'おすすめ', Dashboard:'ダッシュボード', 'Profile and preferences':'プロフィールと設定', Funding:'入出金', 'Trading accounts':'取引口座', 'Help and support':'ヘルプとサポート',
    'Dark mode':'ダークモード', 'Sign out':'ログアウト', 'Open account':'口座開設', Search:'検索', Back:'戻る',
    'Ready to start trading?':'取引を始める準備はできていますか？', 'Open an account in minutes and access global markets.':'数分で口座を開設し、世界のマーケットにアクセスできます。',
    Essentials:'基本情報', 'Payment Methods':'入金方法', 'Download MT4':'MT4をダウンロード', 'Download MT5':'MT5をダウンロード', 'Download Axi App':'Axiアプリをダウンロード',
    Trading:'取引', 'Account Types':'口座タイプ', 'Live prices':'リアルタイム価格', Education:'学習', 'Axi Academy':'Axi Academy', 'Free eBooks':'無料電子書籍',
    Partnerships:'パートナーシップ', 'Introducing Brokers':'紹介ブローカー', 'Affiliate Programme':'アフィリエイトプログラム', 'Legal Documentation':'法的書類',
    'Product Schedule':'商品スケジュール', 'Client Agreement':'顧客契約', 'Complaints Handling':'苦情対応', 'Privacy Policy':'プライバシーポリシー',
    'Website Terms & Conditions':'ウェブサイト利用規約', Company:'会社', Responsibility:'企業責任', 'Client support':'お客様サポート',
    'Request a callback':'折り返し電話を依頼', WhatsApp:'WhatsApp', 'Help Centre':'ヘルプセンター', Email:'メール',
    'Explore available markets':'取引可能なマーケットを見る', 'View all markets':'すべてのマーケットを見る', 'Choose your platform':'プラットフォームを選択', 'Compare platforms':'プラットフォームを比較',
    'Explore trading accounts':'取引口座を見る', 'Get started':'始める', 'Manage your funds':'資金を管理', 'Deposit funds':'資金を入金',
    'Sharpen your edge':'取引力を高める', 'Explore tools':'ツールを見る', 'Learn about the markets':'マーケットを学ぶ', 'Start learning':'学習を始める',
    'Partner with us':'パートナーになる', 'Get help':'サポートを受ける', 'Profile & Settings':'プロフィールと設定', Language:'言語', 'Display Currency':'表示通貨',
    'Dark Mode':'ダークモード', 'Switch between light and dark theme':'ライトテーマとダークテーマを切り替える', 'Quick Links':'クイックリンク'
  },
};

// Preserve source-key capitalization used by the Axi footer while keeping one translation per phrase.
for (const language of ['es', 'fr', 'de', 'pt', 'ar', 'zh-CN', 'ja'] as string[]) {
  const dictionary = dictionaries[language];
  if (dictionary?.['Open account']) dictionary['Open Account'] = dictionary['Open account'];
}


/*
 * Axi page copy: auth, registration, funding, markets and customer workspace.
 * These keys are deliberately independent of the older Blockchain Bullhorn
 * project. Unknown copy remains in English rather than being mistranslated.
 */
const pageCopy: Record<string, Dictionary> = {
  es: {
    Welcome:'Bienvenido', 'Email address':'Dirección de correo electrónico', Password:'Contraseña',
    'Forgot password?':'¿Olvidaste tu contraseña?', 'Logging in…':'Iniciando sesión…', 'Verify and continue':'Verificar y continuar',
    'Log In':'Iniciar sesión', 'No Axi account yet?':'¿Aún no tienes una cuenta Axi?', 'Sign up':'Registrarse',
    'Log In with Google':'Iniciar sesión con Google', 'Log In with Apple':'Iniciar sesión con Apple',
    'Try Google again':'Intentar con Google de nuevo', 'Back to home':'Volver al inicio',
    'Create your account':'Crea tu cuenta', 'Open an account':'Abrir una cuenta', 'First name':'Nombre',
    'Last name':'Apellido', Country:'País', 'Phone number':'Número de teléfono', Continue:'Continuar',
    'Deposits and Withdrawals':'Depósitos y retiros', 'Choose from a range of simple and convenient payment methods from top global providers.':'Elige entre métodos de pago sencillos y cómodos de proveedores globales.',
    'See payment options available':'Consulta las opciones de pago disponibles', 'in your region.':'en tu región.',
    'Availability is reported from payment methods enabled for this site.':'La disponibilidad se basa en los métodos de pago habilitados en este sitio.',
    Africa:'África', Asia:'Asia', Europe:'Europa', 'Latin America':'América Latina',
    'Middle East & North Africa':'Oriente Medio y Norte de África', 'North America':'América del Norte',
    'Local bank transfers, instant wallets and crypto across the continent.':'Transferencias bancarias locales, monederos instantáneos y criptomonedas en todo el continente.',
    'Wallets, bank rails and cards across Asian markets.':'Monederos, transferencias bancarias y tarjetas en los mercados asiáticos.',
    'Cards, bank transfer and e-wallets for European clients.':'Tarjetas, transferencias bancarias y monederos electrónicos para clientes europeos.',
    'Local payment rails and crypto across the region.':'Métodos de pago locales y criptomonedas en toda la región.',
    'Bank transfer, cards and wallets across MENA.':'Transferencias bancarias, tarjetas y monederos en MENA.',
    'Card and crypto funding for North American clients.':'Depósitos con tarjeta y criptomonedas para clientes de América del Norte.',
    'Hide payment options':'Ocultar opciones de pago', 'See Payment Options':'Ver opciones de pago',
    'Checking configured methods…':'Comprobando métodos configurados…',
    'No method is currently enabled for this region.':'No hay métodos habilitados actualmente para esta región.',
    'Availability':'Disponibilidad', 'Select a region above':'Selecciona una región arriba',
    'Choose a region to see which payment methods are configured for it.':'Elige una región para ver los métodos de pago configurados.',
    Method:'Método', Type:'Tipo', Limits:'Límites', 'How you pay':'Cómo pagas',
    'Details issued on request':'Datos facilitados bajo solicitud', 'Details shown at checkout':'Datos mostrados al pagar',
    'Before you deposit':'Antes de depositar', 'Nothing is credited automatically.':'Nada se acredita automáticamente.',
    'A deposit request is recorded as pending. Your balance does not change until it is verified.':'La solicitud de depósito queda pendiente. Tu saldo no cambia hasta que se verifique.',
    'Fund your account':'Depositar fondos', 'Fund an existing account':'Ingresar en una cuenta existente',
    'Market snapshot':'Resumen del mercado', 'Live prices':'Precios en vivo', Instruments:'Instrumentos',
    'Trading higher today':'Subiendo hoy', 'Trading lower today':'Bajando hoy', 'Max leverage':'Apalancamiento máximo',
    Instrument:'Instrumento', Bid:'Compra', Ask:'Venta', Spread:'Diferencial', Change:'Variación', Leverage:'Apalancamiento',
    'Open an account in minutes and access global markets.':'Abre una cuenta en minutos y accede a los mercados globales.',
    'Open the terminal':'Abrir la plataforma', 'Market overview':'Resumen del mercado',
    'Account overview':'Resumen de la cuenta', Balance:'Saldo', Equity:'Patrimonio', Margin:'Margen',
    'Free margin':'Margen libre', 'Open positions':'Posiciones abiertas', 'Order history':'Historial de órdenes',
    'Transaction history':'Historial de transacciones', 'Price alerts':'Alertas de precios', 'Copy trading':'Copy trading',
    'Set Alert for':'Crear alerta para', 'Add Alert':'Añadir alerta', 'No active price alerts set.':'No hay alertas de precios activas.',
    Remove:'Eliminar', 'Order execution':'Ejecución de órdenes', 'Open Lots':'Lotes abiertos',
    'Platform Time':'Hora de la plataforma', 'Modify Position':'Modificar posición', 'Stop Loss Price (SL)':'Precio de stop loss (SL)',
    'Take Profit Price (TP)':'Precio de take profit (TP)', Cancel:'Cancelar', 'Save Changes':'Guardar cambios',
    'Maintenance Mode Active':'Modo de mantenimiento activo', Unavailable:'No disponible', 'Demo · practice fills':'Demo · operaciones de práctica',
    'Margin required':'Margen requerido', Commission:'Comisión', 'Estimated margin':'Margen estimado',
    'Not published by feed':'No publicado por el feed', 'Working orders':'Órdenes pendientes'
  },
  fr: {
    Welcome:'Bienvenue', 'Email address':'Adresse e-mail', Password:'Mot de passe',
    'Forgot password?':'Mot de passe oublié ?', 'Logging in…':'Connexion…', 'Verify and continue':'Vérifier et continuer',
    'Log In':'Se connecter', 'No Axi account yet?':'Vous n’avez pas encore de compte Axi ?', 'Sign up':'S’inscrire',
    'Log In with Google':'Se connecter avec Google', 'Log In with Apple':'Se connecter avec Apple',
    'Try Google again':'Réessayer Google', 'Back to home':'Retour à l’accueil',
    'Create your account':'Créer votre compte', 'Open an account':'Ouvrir un compte', 'First name':'Prénom',
    'Last name':'Nom', Country:'Pays', 'Phone number':'Numéro de téléphone', Continue:'Continuer',
    'Deposits and Withdrawals':'Dépôts et retraits', 'Choose from a range of simple and convenient payment methods from top global providers.':'Choisissez parmi des moyens de paiement simples et pratiques proposés par des prestataires internationaux.',
    'See payment options available':'Voir les moyens de paiement disponibles', 'in your region.':'dans votre région.',
    'Availability is reported from payment methods enabled for this site.':'La disponibilité dépend des moyens de paiement activés sur ce site.',
    Africa:'Afrique', Asia:'Asie', Europe:'Europe', 'Latin America':'Amérique latine',
    'Middle East & North Africa':'Moyen-Orient et Afrique du Nord', 'North America':'Amérique du Nord',
    'Hide payment options':'Masquer les moyens de paiement', 'See Payment Options':'Voir les moyens de paiement',
    'Checking configured methods…':'Vérification des moyens configurés…',
    'No method is currently enabled for this region.':'Aucun moyen n’est actuellement activé pour cette région.',
    Availability:'Disponibilité', 'Select a region above':'Sélectionnez une région ci-dessus',
    Method:'Moyen', Type:'Type', Limits:'Limites', 'How you pay':'Comment payer',
    'Details issued on request':'Coordonnées fournies sur demande', 'Details shown at checkout':'Coordonnées affichées au paiement',
    'Before you deposit':'Avant de déposer', 'Nothing is credited automatically.':'Aucun fonds n’est crédité automatiquement.',
    'A deposit request is recorded as pending. Your balance does not change until it is verified.':'La demande de dépôt reste en attente. Votre solde ne change pas avant sa vérification.',
    'Fund your account':'Approvisionner votre compte', 'Fund an existing account':'Approvisionner un compte existant',
    'Market snapshot':'Aperçu du marché', 'Live prices':'Cours en direct', Instruments:'Instruments',
    'Trading higher today':'En hausse aujourd’hui', 'Trading lower today':'En baisse aujourd’hui', 'Max leverage':'Effet de levier max.',
    Instrument:'Instrument', Bid:'Achat', Ask:'Vente', Spread:'Spread', Change:'Variation', Leverage:'Effet de levier',
    'Open the terminal':'Ouvrir la plateforme', 'Account overview':'Aperçu du compte', Balance:'Solde', Equity:'Capitaux propres',
    Margin:'Marge', 'Free margin':'Marge disponible', 'Open positions':'Positions ouvertes', 'Order history':'Historique des ordres',
    'Transaction history':'Historique des transactions', 'Price alerts':'Alertes de prix', 'Copy trading':'Copy trading',
    'Set Alert for':'Créer une alerte pour', 'Add Alert':'Ajouter une alerte', 'No active price alerts set.':'Aucune alerte de prix active.',
    Remove:'Supprimer', 'Order execution':'Exécution des ordres', 'Open Lots':'Lots ouverts',
    'Platform Time':'Heure de la plateforme', 'Modify Position':'Modifier la position', 'Stop Loss Price (SL)':'Prix stop loss (SL)',
    'Take Profit Price (TP)':'Prix take profit (TP)', Cancel:'Annuler', 'Save Changes':'Enregistrer les modifications',
    'Maintenance Mode Active':'Mode maintenance actif', Unavailable:'Indisponible', 'Margin required':'Marge requise',
    Commission:'Commission', 'Estimated margin':'Marge estimée', 'Not published by feed':'Non publié par le flux',
    'Working orders':'Ordres en attente'
  },
  de: {
    Welcome:'Willkommen', 'Email address':'E-Mail-Adresse', Password:'Passwort',
    'Forgot password?':'Passwort vergessen?', 'Logging in…':'Anmeldung läuft…', 'Verify and continue':'Bestätigen und fortfahren',
    'Log In':'Anmelden', 'No Axi account yet?':'Noch kein Axi-Konto?', 'Sign up':'Registrieren',
    'Log In with Google':'Mit Google anmelden', 'Log In with Apple':'Mit Apple anmelden',
    'Try Google again':'Google erneut versuchen', 'Back to home':'Zurück zur Startseite',
    'Create your account':'Konto erstellen', 'Open an account':'Konto eröffnen', 'First name':'Vorname',
    'Last name':'Nachname', Country:'Land', 'Phone number':'Telefonnummer', Continue:'Weiter',
    'Deposits and Withdrawals':'Ein- und Auszahlungen', 'Choose from a range of simple and convenient payment methods from top global providers.':'Wählen Sie aus einfachen und bequemen Zahlungsmethoden führender globaler Anbieter.',
    'See payment options available':'Verfügbare Zahlungsmethoden anzeigen', 'in your region.':'in Ihrer Region.',
    'Availability is reported from payment methods enabled for this site.':'Die Verfügbarkeit basiert auf den für diese Website aktivierten Zahlungsmethoden.',
    Africa:'Afrika', Asia:'Asien', Europe:'Europa', 'Latin America':'Lateinamerika',
    'Middle East & North Africa':'Naher Osten und Nordafrika', 'North America':'Nordamerika',
    'Hide payment options':'Zahlungsoptionen ausblenden', 'See Payment Options':'Zahlungsoptionen anzeigen',
    'Checking configured methods…':'Konfigurierte Methoden werden geprüft…',
    'No method is currently enabled for this region.':'Für diese Region ist derzeit keine Methode aktiviert.',
    Availability:'Verfügbarkeit', 'Select a region above':'Wählen Sie oben eine Region aus',
    Method:'Methode', Type:'Typ', Limits:'Limits', 'How you pay':'Zahlungsart',
    'Details issued on request':'Details auf Anfrage', 'Details shown at checkout':'Details beim Bezahlen anzeigen',
    'Before you deposit':'Vor der Einzahlung', 'Nothing is credited automatically.':'Es wird nichts automatisch gutgeschrieben.',
    'A deposit request is recorded as pending. Your balance does not change until it is verified.':'Eine Einzahlungsanfrage bleibt ausstehend. Ihr Kontostand ändert sich erst nach der Prüfung.',
    'Fund your account':'Konto aufladen', 'Fund an existing account':'Bestehendes Konto aufladen',
    'Market snapshot':'Marktüberblick', 'Live prices':'Live-Kurse', Instruments:'Instrumente',
    'Trading higher today':'Heute im Plus', 'Trading lower today':'Heute im Minus', 'Max leverage':'Maximaler Hebel',
    Instrument:'Instrument', Bid:'Geldkurs', Ask:'Briefkurs', Spread:'Spread', Change:'Änderung', Leverage:'Hebel',
    'Open the terminal':'Handelsplattform öffnen', 'Account overview':'Kontoübersicht', Balance:'Kontostand', Equity:'Eigenkapital',
    Margin:'Margin', 'Free margin':'Freie Margin', 'Open positions':'Offene Positionen', 'Order history':'Orderverlauf',
    'Transaction history':'Transaktionsverlauf', 'Price alerts':'Kursalarme', 'Copy trading':'Copy Trading',
    'Set Alert for':'Alarm setzen für', 'Add Alert':'Alarm hinzufügen', 'No active price alerts set.':'Keine aktiven Kursalarme.',
    Remove:'Entfernen', 'Order execution':'Orderausführung', 'Open Lots':'Offene Lots',
    'Platform Time':'Plattformzeit', 'Modify Position':'Position ändern', 'Stop Loss Price (SL)':'Stop-Loss-Kurs (SL)',
    'Take Profit Price (TP)':'Take-Profit-Kurs (TP)', Cancel:'Abbrechen', 'Save Changes':'Änderungen speichern',
    'Maintenance Mode Active':'Wartungsmodus aktiv', Unavailable:'Nicht verfügbar', 'Margin required':'Erforderliche Margin',
    Commission:'Kommission', 'Estimated margin':'Geschätzte Margin', 'Not published by feed':'Nicht im Feed veröffentlicht',
    'Working orders':'Offene Aufträge'
  },
  pt: {
    Welcome:'Bem-vindo', 'Email address':'Endereço de e-mail', Password:'Senha',
    'Forgot password?':'Esqueceu a senha?', 'Logging in…':'Entrando…', 'Verify and continue':'Verificar e continuar',
    'Log In':'Entrar', 'No Axi account yet?':'Ainda não tem uma conta Axi?', 'Sign up':'Criar conta',
    'Log In with Google':'Entrar com Google', 'Log In with Apple':'Entrar com Apple',
    'Try Google again':'Tentar Google novamente', 'Back to home':'Voltar ao início',
    'Create your account':'Crie sua conta', 'Open an account':'Abrir uma conta', 'First name':'Nome',
    'Last name':'Sobrenome', Country:'País', 'Phone number':'Número de telefone', Continue:'Continuar',
    'Deposits and Withdrawals':'Depósitos e saques', 'Choose from a range of simple and convenient payment methods from top global providers.':'Escolha entre métodos de pagamento simples e convenientes de provedores globais.',
    'See payment options available':'Ver opções de pagamento disponíveis', 'in your region.':'na sua região.',
    'Availability is reported from payment methods enabled for this site.':'A disponibilidade considera os métodos de pagamento ativados neste site.',
    Africa:'África', Asia:'Ásia', Europe:'Europa', 'Latin America':'América Latina',
    'Middle East & North Africa':'Oriente Médio e Norte da África', 'North America':'América do Norte',
    'Hide payment options':'Ocultar opções de pagamento', 'See Payment Options':'Ver opções de pagamento',
    'Checking configured methods…':'Verificando métodos configurados…',
    'No method is currently enabled for this region.':'Nenhum método está ativado para esta região.',
    Availability:'Disponibilidade', 'Select a region above':'Selecione uma região acima',
    Method:'Método', Type:'Tipo', Limits:'Limites', 'How you pay':'Como pagar',
    'Details issued on request':'Dados fornecidos mediante solicitação', 'Details shown at checkout':'Dados exibidos no pagamento',
    'Before you deposit':'Antes de depositar', 'Nothing is credited automatically.':'Nenhum valor é creditado automaticamente.',
    'A deposit request is recorded as pending. Your balance does not change until it is verified.':'A solicitação de depósito fica pendente. Seu saldo só muda após a verificação.',
    'Fund your account':'Adicionar fundos à conta', 'Fund an existing account':'Adicionar fundos a uma conta existente',
    'Market snapshot':'Resumo do mercado', 'Live prices':'Preços ao vivo', Instruments:'Instrumentos',
    'Trading higher today':'Em alta hoje', 'Trading lower today':'Em baixa hoje', 'Max leverage':'Alavancagem máxima',
    Instrument:'Instrumento', Bid:'Compra', Ask:'Venda', Spread:'Spread', Change:'Variação', Leverage:'Alavancagem',
    'Open the terminal':'Abrir a plataforma', 'Account overview':'Visão geral da conta', Balance:'Saldo', Equity:'Patrimônio',
    Margin:'Margem', 'Free margin':'Margem livre', 'Open positions':'Posições abertas', 'Order history':'Histórico de ordens',
    'Transaction history':'Histórico de transações', 'Price alerts':'Alertas de preço', 'Copy trading':'Copy trading',
    'Set Alert for':'Criar alerta para', 'Add Alert':'Adicionar alerta', 'No active price alerts set.':'Nenhum alerta de preço ativo.',
    Remove:'Remover', 'Order execution':'Execução de ordens', 'Open Lots':'Lotes abertos',
    'Platform Time':'Horário da plataforma', 'Modify Position':'Modificar posição', 'Stop Loss Price (SL)':'Preço de stop loss (SL)',
    'Take Profit Price (TP)':'Preço de take profit (TP)', Cancel:'Cancelar', 'Save Changes':'Salvar alterações',
    'Maintenance Mode Active':'Modo de manutenção ativo', Unavailable:'Indisponível', 'Margin required':'Margem necessária',
    Commission:'Comissão', 'Estimated margin':'Margem estimada', 'Not published by feed':'Não publicado pelo feed',
    'Working orders':'Ordens pendentes'
  },
  ar: {
    Welcome:'مرحباً', 'Email address':'عنوان البريد الإلكتروني', Password:'كلمة المرور',
    'Forgot password?':'هل نسيت كلمة المرور؟', 'Logging in…':'جارٍ تسجيل الدخول…', 'Verify and continue':'تحقق ومتابعة',
    'Log In':'تسجيل الدخول', 'No Axi account yet?':'ليس لديك حساب Axi بعد؟', 'Sign up':'إنشاء حساب',
    'Log In with Google':'تسجيل الدخول باستخدام Google', 'Log In with Apple':'تسجيل الدخول باستخدام Apple',
    'Try Google again':'إعادة محاولة Google', 'Back to home':'العودة إلى الصفحة الرئيسية',
    'Create your account':'أنشئ حسابك', 'Open an account':'افتح حساباً', 'First name':'الاسم الأول',
    'Last name':'اسم العائلة', Country:'الدولة', 'Phone number':'رقم الهاتف', Continue:'متابعة',
    'Deposits and Withdrawals':'الإيداعات والسحوبات', 'Choose from a range of simple and convenient payment methods from top global providers.':'اختر من مجموعة من وسائل الدفع السهلة والمريحة من مزودين عالميين.',
    'See payment options available':'عرض وسائل الدفع المتاحة', 'in your region.':'في منطقتك.',
    'Availability is reported from payment methods enabled for this site.':'تعتمد الإتاحة على وسائل الدفع المفعّلة لهذا الموقع.',
    Africa:'أفريقيا', Asia:'آسيا', Europe:'أوروبا', 'Latin America':'أمريكا اللاتينية',
    'Middle East & North Africa':'الشرق الأوسط وشمال أفريقيا', 'North America':'أمريكا الشمالية',
    'Hide payment options':'إخفاء خيارات الدفع', 'See Payment Options':'عرض خيارات الدفع',
    'Checking configured methods…':'جارٍ التحقق من وسائل الدفع المُعدّة…',
    'No method is currently enabled for this region.':'لا توجد وسيلة مفعّلة حالياً لهذه المنطقة.',
    Availability:'التوفر', 'Select a region above':'اختر منطقة أعلاه',
    Method:'الوسيلة', Type:'النوع', Limits:'الحدود', 'How you pay':'طريقة الدفع',
    'Details issued on request':'تُرسل التفاصيل عند الطلب', 'Details shown at checkout':'تظهر التفاصيل عند إتمام الدفع',
    'Before you deposit':'قبل الإيداع', 'Nothing is credited automatically.':'لا تتم إضافة أي رصيد تلقائياً.',
    'A deposit request is recorded as pending. Your balance does not change until it is verified.':'يُسجّل طلب الإيداع كمعلّق. لا يتغير رصيدك حتى يتم التحقق منه.',
    'Fund your account':'إضافة أموال إلى حسابك', 'Fund an existing account':'إيداع الأموال في حساب موجود',
    'Market snapshot':'ملخص السوق', 'Live prices':'الأسعار المباشرة', Instruments:'الأدوات المالية',
    'Trading higher today':'مرتفعة اليوم', 'Trading lower today':'منخفضة اليوم', 'Max leverage':'الرافعة القصوى',
    Instrument:'الأداة', Bid:'طلب الشراء', Ask:'طلب البيع', Spread:'الفارق السعري', Change:'التغير', Leverage:'الرافعة المالية',
    'Open the terminal':'فتح منصة التداول', 'Account overview':'نظرة عامة على الحساب', Balance:'الرصيد', Equity:'حقوق الملكية',
    Margin:'الهامش', 'Free margin':'الهامش المتاح', 'Open positions':'الصفقات المفتوحة', 'Order history':'سجل الأوامر',
    'Transaction history':'سجل المعاملات', 'Price alerts':'تنبيهات الأسعار', 'Copy trading':'نسخ التداول',
    'Set Alert for':'ضبط تنبيه لـ', 'Add Alert':'إضافة تنبيه', 'No active price alerts set.':'لا توجد تنبيهات أسعار نشطة.',
    Remove:'إزالة', 'Order execution':'تنفيذ الأوامر', 'Open Lots':'اللوتات المفتوحة',
    'Platform Time':'وقت المنصة', 'Modify Position':'تعديل الصفقة', 'Stop Loss Price (SL)':'سعر وقف الخسارة (SL)',
    'Take Profit Price (TP)':'سعر جني الأرباح (TP)', Cancel:'إلغاء', 'Save Changes':'حفظ التغييرات',
    'Maintenance Mode Active':'وضع الصيانة نشط', Unavailable:'غير متاح', 'Margin required':'الهامش المطلوب',
    Commission:'العمولة', 'Estimated margin':'الهامش التقديري', 'Not published by feed':'غير منشور في موجز الأسعار',
    'Working orders':'الأوامر المعلّقة'
  },
  'zh-CN': {
    Welcome:'欢迎', 'Email address':'电子邮箱地址', Password:'密码',
    'Forgot password?':'忘记密码？', 'Logging in…':'正在登录…', 'Verify and continue':'验证并继续',
    'Log In':'登录', 'No Axi account yet?':'还没有 Axi 账户？', 'Sign up':'注册',
    'Log In with Google':'使用 Google 登录', 'Log In with Apple':'使用 Apple 登录',
    'Try Google again':'再次尝试 Google', 'Back to home':'返回首页',
    'Create your account':'创建账户', 'Open an account':'开立账户', 'First name':'名字',
    'Last name':'姓氏', Country:'国家/地区', 'Phone number':'电话号码', Continue:'继续',
    'Deposits and Withdrawals':'存款与取款', 'Choose from a range of simple and convenient payment methods from top global providers.':'选择全球主流服务商提供的便捷支付方式。',
    'See payment options available':'查看可用支付方式', 'in your region.':'所在地区。',
    'Availability is reported from payment methods enabled for this site.':'可用方式取决于本网站已启用的支付方式。',
    Africa:'非洲', Asia:'亚洲', Europe:'欧洲', 'Latin America':'拉丁美洲',
    'Middle East & North Africa':'中东和北非', 'North America':'北美洲',
    'Hide payment options':'隐藏支付方式', 'See Payment Options':'查看支付方式',
    'Checking configured methods…':'正在检查已配置的方式…',
    'No method is currently enabled for this region.':'此地区目前未启用任何方式。',
    Availability:'可用性', 'Select a region above':'请在上方选择地区',
    Method:'方式', Type:'类型', Limits:'限额', 'How you pay':'支付方式',
    'Details issued on request':'按需提供详细信息', 'Details shown at checkout':'结账时显示详细信息',
    'Before you deposit':'存款前须知', 'Nothing is credited automatically.':'不会自动入账。',
    'A deposit request is recorded as pending. Your balance does not change until it is verified.':'存款申请将记录为待处理。验证完成前，余额不会变化。',
    'Fund your account':'为账户充值', 'Fund an existing account':'为现有账户充值',
    'Market snapshot':'市场概览', 'Live prices':'实时价格', Instruments:'交易品种',
    'Trading higher today':'今日上涨', 'Trading lower today':'今日下跌', 'Max leverage':'最大杠杆',
    Instrument:'品种', Bid:'买价', Ask:'卖价', Spread:'点差', Change:'涨跌', Leverage:'杠杆',
    'Open the terminal':'打开交易终端', 'Account overview':'账户概览', Balance:'余额', Equity:'净值',
    Margin:'保证金', 'Free margin':'可用保证金', 'Open positions':'未平仓头寸', 'Order history':'订单历史',
    'Transaction history':'交易记录', 'Price alerts':'价格提醒', 'Copy trading':'跟单交易',
    'Set Alert for':'设置提醒：', 'Add Alert':'添加提醒', 'No active price alerts set.':'尚未设置价格提醒。',
    Remove:'移除', 'Order execution':'订单执行', 'Open Lots':'未平仓手数',
    'Platform Time':'平台时间', 'Modify Position':'修改仓位', 'Stop Loss Price (SL)':'止损价格 (SL)',
    'Take Profit Price (TP)':'止盈价格 (TP)', Cancel:'取消', 'Save Changes':'保存更改',
    'Maintenance Mode Active':'维护模式已启用', Unavailable:'不可用', 'Margin required':'所需保证金',
    Commission:'佣金', 'Estimated margin':'预估保证金', 'Not published by feed':'行情源未提供',
    'Working orders':'挂单'
  },
  ja: {
    Welcome:'ようこそ', 'Email address':'メールアドレス', Password:'パスワード',
    'Forgot password?':'パスワードをお忘れですか？', 'Logging in…':'ログイン中…', 'Verify and continue':'確認して続行',
    'Log In':'ログイン', 'No Axi account yet?':'Axiアカウントをお持ちでない方', 'Sign up':'新規登録',
    'Log In with Google':'Googleでログイン', 'Log In with Apple':'Appleでログイン',
    'Try Google again':'Googleを再試行', 'Back to home':'ホームに戻る',
    'Create your account':'アカウントを作成', 'Open an account':'口座を開設', 'First name':'名',
    'Last name':'姓', Country:'国', 'Phone number':'電話番号', Continue:'続行',
    'Deposits and Withdrawals':'入金と出金', 'Choose from a range of simple and convenient payment methods from top global providers.':'世界の主要プロバイダーが提供する便利な決済方法からお選びいただけます。',
    'See payment options available':'利用可能な決済方法を見る', 'in your region.':'お住まいの地域で。',
    'Availability is reported from payment methods enabled for this site.':'このサイトで有効な決済方法に基づく利用状況です。',
    Africa:'アフリカ', Asia:'アジア', Europe:'ヨーロッパ', 'Latin America':'ラテンアメリカ',
    'Middle East & North Africa':'中東・北アフリカ', 'North America':'北米',
    'Hide payment options':'決済方法を閉じる', 'See Payment Options':'決済方法を見る',
    'Checking configured methods…':'設定済みの方法を確認中…',
    'No method is currently enabled for this region.':'この地域では現在利用可能な方法がありません。',
    Availability:'利用状況', 'Select a region above':'上から地域を選択してください',
    Method:'方法', Type:'種類', Limits:'限度額', 'How you pay':'支払い方法',
    'Details issued on request':'詳細はリクエスト後に表示', 'Details shown at checkout':'決済時に詳細を表示',
    'Before you deposit':'入金前にご確認ください', 'Nothing is credited automatically.':'自動的に残高へ反映されることはありません。',
    'A deposit request is recorded as pending. Your balance does not change until it is verified.':'入金申請は保留として記録されます。確認が完了するまで残高は変わりません。',
    'Fund your account':'口座に入金', 'Fund an existing account':'既存口座に入金',
    'Market snapshot':'マーケット概要', 'Live prices':'リアルタイム価格', Instruments:'銘柄',
    'Trading higher today':'本日上昇', 'Trading lower today':'本日下落', 'Max leverage':'最大レバレッジ',
    Instrument:'銘柄', Bid:'売値', Ask:'買値', Spread:'スプレッド', Change:'変動', Leverage:'レバレッジ',
    'Open the terminal':'取引画面を開く', 'Account overview':'口座概要', Balance:'残高', Equity:'有効証拠金',
    Margin:'証拠金', 'Free margin':'余剰証拠金', 'Open positions':'保有ポジション', 'Order history':'注文履歴',
    'Transaction history':'取引履歴', 'Price alerts':'価格アラート', 'Copy trading':'コピートレード',
    'Set Alert for':'アラート設定：', 'Add Alert':'アラートを追加', 'No active price alerts set.':'有効な価格アラートはありません。',
    Remove:'削除', 'Order execution':'注文執行', 'Open Lots':'保有ロット',
    'Platform Time':'プラットフォーム時刻', 'Modify Position':'ポジションを変更', 'Stop Loss Price (SL)':'損切り価格 (SL)',
    'Take Profit Price (TP)':'利確価格 (TP)', Cancel:'キャンセル', 'Save Changes':'変更を保存',
    'Maintenance Mode Active':'メンテナンスモード中', Unavailable:'利用不可', 'Margin required':'必要証拠金',
    Commission:'手数料', 'Estimated margin':'推定証拠金', 'Not published by feed':'配信データなし',
    'Working orders':'有効な注文'
  }
};
for (const language of ['es', 'fr', 'de', 'pt', 'ar', 'zh-CN', 'ja'] as string[]) {
  Object.assign(dictionaries[language]!, pageCopy[language] || {});
}


const registrationCopy: Record<string, Dictionary> = {
  es:{'Create your':'Crea tu','account in minutes':'cuenta en minutos','Country of residence':'País de residencia','Select your country':'Selecciona tu país','Already an Axi client?':'¿Ya eres cliente de Axi?','Log in here':'Inicia sesión aquí','Your capital is at risk.':'Tu capital está en riesgo.','Close account dialog':'Cerrar cuadro de cuenta'},
  fr:{'Create your':'Créez votre','account in minutes':'compte en quelques minutes','Country of residence':'Pays de résidence','Select your country':'Sélectionnez votre pays','Already an Axi client?':'Déjà client Axi ?','Log in here':'Connectez-vous ici','Your capital is at risk.':'Votre capital est à risque.','Close account dialog':'Fermer la fenêtre du compte'},
  de:{'Create your':'Erstellen Sie Ihr','account in minutes':'Konto in wenigen Minuten','Country of residence':'Wohnsitzland','Select your country':'Land auswählen','Already an Axi client?':'Bereits Axi-Kunde?','Log in here':'Hier anmelden','Your capital is at risk.':'Ihr Kapital ist gefährdet.','Close account dialog':'Kontofenster schließen'},
  pt:{'Create your':'Crie sua','account in minutes':'conta em minutos','Country of residence':'País de residência','Select your country':'Selecione seu país','Already an Axi client?':'Já é cliente Axi?','Log in here':'Entre aqui','Your capital is at risk.':'Seu capital está em risco.','Close account dialog':'Fechar janela da conta'},
  ar:{'Create your':'أنشئ','account in minutes':'حسابك خلال دقائق','Country of residence':'بلد الإقامة','Select your country':'اختر بلدك','Already an Axi client?':'هل أنت عميل لدى Axi بالفعل؟','Log in here':'سجّل الدخول هنا','Your capital is at risk.':'رأس مالك معرّض للمخاطر.','Close account dialog':'إغلاق نافذة الحساب'},
  'zh-CN':{'Create your':'创建您的','account in minutes':'账户仅需几分钟','Country of residence':'居住国家/地区','Select your country':'选择国家/地区','Already an Axi client?':'已经是 Axi 客户？','Log in here':'在此登录','Your capital is at risk.':'您的资金存在风险。','Close account dialog':'关闭账户窗口'},
  ja:{'Create your':'あなたの','account in minutes':'口座を数分で開設','Country of residence':'居住国','Select your country':'国を選択','Already an Axi client?':'すでにAxiをご利用ですか？','Log in here':'こちらからログイン','Your capital is at risk.':'お客様の資金にはリスクがあります。','Close account dialog':'口座ダイアログを閉じる'}
};
for (const language of ['es', 'fr', 'de', 'pt', 'ar', 'zh-CN', 'ja'] as string[]) {
  Object.assign(dictionaries[language]!, registrationCopy[language] || {});
}


const commonPageCopy: Record<string, Dictionary> = {
  es: {
    'Trading workspace':'Espacio de trading','Sending order…':'Enviando orden…','Account mode':'Modo de cuenta','Practice balance':'Saldo de práctica','Account balance':'Saldo de la cuenta','Floating P/L':'Ganancias/pérdidas flotantes','Free Margin':'Margen libre','Margin Level':'Nivel de margen','Total deposits':'Depósitos totales','Confirmed funding to date':'Fondos confirmados hasta la fecha','Live orders in the market':'Órdenes reales en el mercado','Market Watch':'Observación del mercado','Trade Global Markets':'Opera en los mercados globales','Asset classes':'Clases de activos','Explore asset classes':'Explorar clases de activos','Deposits and Withdrawals':'Depósitos y retiros','Local bank transfers, instant wallets and crypto across the continent.':'Transferencias bancarias locales, monederos instantáneos y criptomonedas en todo el continente.','Payment configuration could not be loaded. No method is shown as available.':'No se pudo cargar la configuración de pagos. No se muestra ningún método como disponible.','No method is currently enabled for this region.':'Actualmente no hay métodos habilitados para esta región.','Every deposit is verified before it is credited':'Cada depósito se verifica antes de acreditarse','Your deposit':'Tu depósito','Withdrawals':'Retiros','Please enter a valid withdrawal amount':'Introduce un importe de retiro válido','Insufficient funds for this withdrawal amount':'Fondos insuficientes para este importe de retiro','Your withdrawal request could not be created. No funds were deducted.':'No se pudo crear tu solicitud de retiro. No se descontaron fondos.','Trading higher today':'Al alza hoy','Trading lower today':'A la baja hoy','No live price is available for this instrument. No order was placed.':'No hay un precio en vivo disponible para este instrumento. No se realizó ninguna orden.','The order was rejected. No position was opened.':'La orden fue rechazada. No se abrió ninguna posición.','Please enter a valid amount to swap.':'Introduce un importe válido para el intercambio.','Choose two different assets to swap.':'Elige dos activos diferentes para intercambiar.','Profile & Settings':'Perfil y configuración','Manage your platform preferences and security parameters.':'Gestiona tus preferencias de plataforma y parámetros de seguridad.','Account Security':'Seguridad de la cuenta','Notification Preferences':'Preferencias de notificaciones','Save Changes':'Guardar cambios','Search FAQs by keywords (e.g. leverage, ECN, MT5)...':'Busca preguntas frecuentes por palabras clave (por ejemplo, apalancamiento, ECN, MT5)...'
  },
  fr: {
    'Trading workspace':'Espace de trading','Sending order…':'Envoi de l’ordre…','Account mode':'Mode du compte','Practice balance':'Solde de démonstration','Account balance':'Solde du compte','Floating P/L':'P/L latent','Free Margin':'Marge disponible','Margin Level':'Niveau de marge','Total deposits':'Dépôts totaux','Confirmed funding to date':'Dépôts confirmés à ce jour','Live orders in the market':'Ordres réels sur le marché','Market Watch':'Surveillance du marché','Trade Global Markets':'Tradez sur les marchés mondiaux','Asset classes':'Classes d’actifs','Explore asset classes':'Découvrir les classes d’actifs','Deposits and Withdrawals':'Dépôts et retraits','Local bank transfers, instant wallets and crypto across the continent.':'Virements bancaires locaux, portefeuilles instantanés et cryptomonnaies sur tout le continent.','Payment configuration could not be loaded. No method is shown as available.':'La configuration des paiements n’a pas pu être chargée. Aucun moyen n’est indiqué comme disponible.','No method is currently enabled for this region.':'Aucun moyen n’est actuellement activé pour cette région.','Every deposit is verified before it is credited':'Chaque dépôt est vérifié avant d’être crédité','Your deposit':'Votre dépôt','Withdrawals':'Retraits','Please enter a valid withdrawal amount':'Veuillez saisir un montant de retrait valide','Insufficient funds for this withdrawal amount':'Fonds insuffisants pour ce montant de retrait','Your withdrawal request could not be created. No funds were deducted.':'Votre demande de retrait n’a pas pu être créée. Aucun fonds n’a été débité.','Trading higher today':'En hausse aujourd’hui','Trading lower today':'En baisse aujourd’hui','No live price is available for this instrument. No order was placed.':'Aucun cours en direct n’est disponible pour cet instrument. Aucun ordre n’a été passé.','The order was rejected. No position was opened.':'L’ordre a été rejeté. Aucune position n’a été ouverte.','Please enter a valid amount to swap.':'Veuillez saisir un montant valide à échanger.','Choose two different assets to swap.':'Choisissez deux actifs différents à échanger.','Profile & Settings':'Profil et paramètres','Manage your platform preferences and security parameters.':'Gérez vos préférences de plateforme et vos paramètres de sécurité.','Account Security':'Sécurité du compte','Notification Preferences':'Préférences de notification','Save Changes':'Enregistrer les modifications','Search FAQs by keywords (e.g. leverage, ECN, MT5)...':'Recherchez dans la FAQ par mots-clés (ex. effet de levier, ECN, MT5)...'
  },
  de: {
    'Trading workspace':'Trading-Arbeitsbereich','Sending order…':'Order wird gesendet…','Account mode':'Kontomodus','Practice balance':'Demoguthaben','Account balance':'Kontostand','Floating P/L':'Offener Gewinn/Verlust','Free Margin':'Freie Margin','Margin Level':'Margin-Level','Total deposits':'Einzahlungen gesamt','Confirmed funding to date':'Bisher bestätigte Einzahlungen','Live orders in the market':'Live-Marktorders','Market Watch':'Marktübersicht','Trade Global Markets':'Globale Märkte handeln','Asset classes':'Anlageklassen','Explore asset classes':'Anlageklassen entdecken','Deposits and Withdrawals':'Ein- und Auszahlungen','Local bank transfers, instant wallets and crypto across the continent.':'Lokale Banküberweisungen, Sofort-Wallets und Kryptowährungen auf dem gesamten Kontinent.','Payment configuration could not be loaded. No method is shown as available.':'Die Zahlungskonfiguration konnte nicht geladen werden. Es wird keine verfügbare Methode angezeigt.','No method is currently enabled for this region.':'Für diese Region ist derzeit keine Methode aktiviert.','Every deposit is verified before it is credited':'Jede Einzahlung wird vor der Gutschrift überprüft','Your deposit':'Ihre Einzahlung','Withdrawals':'Auszahlungen','Please enter a valid withdrawal amount':'Bitte geben Sie einen gültigen Auszahlungsbetrag ein','Insufficient funds for this withdrawal amount':'Unzureichendes Guthaben für diesen Auszahlungsbetrag','Your withdrawal request could not be created. No funds were deducted.':'Ihr Auszahlungsantrag konnte nicht erstellt werden. Es wurde kein Geld abgebucht.','Trading higher today':'Heute im Plus','Trading lower today':'Heute im Minus','No live price is available for this instrument. No order was placed.':'Für dieses Instrument ist kein Live-Kurs verfügbar. Es wurde keine Order platziert.','The order was rejected. No position was opened.':'Die Order wurde abgelehnt. Es wurde keine Position eröffnet.','Please enter a valid amount to swap.':'Bitte geben Sie einen gültigen Tauschbetrag ein.','Choose two different assets to swap.':'Wählen Sie zwei unterschiedliche Vermögenswerte zum Tausch aus.','Profile & Settings':'Profil und Einstellungen','Manage your platform preferences and security parameters.':'Verwalten Sie Ihre Plattformpräferenzen und Sicherheitseinstellungen.','Account Security':'Kontosicherheit','Notification Preferences':'Benachrichtigungseinstellungen','Save Changes':'Änderungen speichern','Search FAQs by keywords (e.g. leverage, ECN, MT5)...':'FAQ nach Stichwörtern durchsuchen (z. B. Hebel, ECN, MT5)...'
  },
  pt: {
    'Trading workspace':'Área de trading','Sending order…':'A enviar ordem…','Account mode':'Modo da conta','Practice balance':'Saldo de demonstração','Account balance':'Saldo da conta','Floating P/L':'Lucro/prejuízo flutuante','Free Margin':'Margem livre','Margin Level':'Nível de margem','Total deposits':'Total de depósitos','Confirmed funding to date':'Financiamento confirmado até à data','Live orders in the market':'Ordens reais no mercado','Market Watch':'Observação do mercado','Trade Global Markets':'Negocie nos mercados globais','Asset classes':'Classes de ativos','Explore asset classes':'Explorar classes de ativos','Deposits and Withdrawals':'Depósitos e levantamentos','Local bank transfers, instant wallets and crypto across the continent.':'Transferências bancárias locais, carteiras instantâneas e criptomoedas em todo o continente.','Payment configuration could not be loaded. No method is shown as available.':'Não foi possível carregar a configuração de pagamentos. Nenhum método é apresentado como disponível.','No method is currently enabled for this region.':'Não existe atualmente nenhum método ativo para esta região.','Every deposit is verified before it is credited':'Cada depósito é verificado antes de ser creditado','Your deposit':'O seu depósito','Withdrawals':'Levantamentos','Please enter a valid withdrawal amount':'Introduza um montante de levantamento válido','Insufficient funds for this withdrawal amount':'Saldo insuficiente para este montante de levantamento','Your withdrawal request could not be created. No funds were deducted.':'Não foi possível criar o pedido de levantamento. Não foram deduzidos fundos.','Trading higher today':'Em alta hoje','Trading lower today':'Em baixa hoje','No live price is available for this instrument. No order was placed.':'Não existe preço em tempo real para este instrumento. Não foi enviada qualquer ordem.','The order was rejected. No position was opened.':'A ordem foi rejeitada. Não foi aberta qualquer posição.','Please enter a valid amount to swap.':'Introduza um montante válido para trocar.','Choose two different assets to swap.':'Escolha dois ativos diferentes para trocar.','Profile & Settings':'Perfil e definições','Manage your platform preferences and security parameters.':'Gira as preferências da plataforma e os parâmetros de segurança.','Account Security':'Segurança da conta','Notification Preferences':'Preferências de notificações','Save Changes':'Guardar alterações','Search FAQs by keywords (e.g. leverage, ECN, MT5)...':'Pesquise nas FAQ por palavras-chave (por exemplo, alavancagem, ECN, MT5)...'
  },
  ar: {
    'Trading workspace':'مساحة التداول','Sending order…':'جارٍ إرسال الأمر…','Account mode':'وضع الحساب','Practice balance':'رصيد تجريبي','Account balance':'رصيد الحساب','Floating P/L':'الربح/الخسارة العائمة','Free Margin':'الهامش الحر','Margin Level':'مستوى الهامش','Total deposits':'إجمالي الإيداعات','Confirmed funding to date':'إجمالي التمويل المؤكد حتى الآن','Live orders in the market':'الأوامر الحية في السوق','Market Watch':'مراقبة السوق','Trade Global Markets':'تداول في الأسواق العالمية','Asset classes':'فئات الأصول','Explore asset classes':'استكشف فئات الأصول','Deposits and Withdrawals':'الإيداعات والسحوبات','Local bank transfers, instant wallets and crypto across the continent.':'التحويلات المصرفية المحلية والمحافظ الفورية والعملات الرقمية في جميع أنحاء القارة.','Payment configuration could not be loaded. No method is shown as available.':'تعذر تحميل إعدادات الدفع. لم يتم عرض أي وسيلة على أنها متاحة.','No method is currently enabled for this region.':'لا توجد وسيلة مفعّلة حالياً لهذه المنطقة.','Every deposit is verified before it is credited':'يتم التحقق من كل إيداع قبل إضافته إلى الرصيد','Your deposit':'إيداعك','Withdrawals':'السحوبات','Please enter a valid withdrawal amount':'يرجى إدخال مبلغ سحب صالح','Insufficient funds for this withdrawal amount':'الرصيد غير كافٍ لمبلغ السحب هذا','Your withdrawal request could not be created. No funds were deducted.':'تعذر إنشاء طلب السحب. لم يتم خصم أي أموال.','Trading higher today':'مرتفع اليوم','Trading lower today':'منخفض اليوم','No live price is available for this instrument. No order was placed.':'لا يتوفر سعر مباشر لهذه الأداة. لم يتم إرسال أي أمر.','The order was rejected. No position was opened.':'تم رفض الأمر. لم يتم فتح أي صفقة.','Please enter a valid amount to swap.':'يرجى إدخال مبلغ صالح للتحويل.','Choose two different assets to swap.':'اختر أصلين مختلفين لإجراء التحويل.','Profile & Settings':'الملف الشخصي والإعدادات','Manage your platform preferences and security parameters.':'أدر تفضيلات المنصة وإعدادات الأمان.','Account Security':'أمان الحساب','Notification Preferences':'تفضيلات الإشعارات','Save Changes':'حفظ التغييرات','Search FAQs by keywords (e.g. leverage, ECN, MT5)...':'ابحث في الأسئلة الشائعة باستخدام كلمات مفتاحية مثل الرافعة المالية وECN وMT5...'
  },
  'zh-CN': {
    'Trading workspace':'交易工作区','Sending order…':'正在发送订单…','Account mode':'账户模式','Practice balance':'模拟余额','Account balance':'账户余额','Floating P/L':'浮动盈亏','Free Margin':'可用保证金','Margin Level':'保证金水平','Total deposits':'存款总额','Confirmed funding to date':'截至目前已确认入金','Live orders in the market':'市场中的真实订单','Market Watch':'市场报价','Trade Global Markets':'交易全球市场','Asset classes':'资产类别','Explore asset classes':'探索资产类别','Deposits and Withdrawals':'存款与取款','Local bank transfers, instant wallets and crypto across the continent.':'覆盖整个地区的本地银行转账、即时钱包和加密货币。','Payment configuration could not be loaded. No method is shown as available.':'无法加载支付配置。当前没有可用的支付方式。','No method is currently enabled for this region.':'此地区目前未启用任何支付方式。','Every deposit is verified before it is credited':'每笔存款在入账前都会经过核实','Your deposit':'您的存款','Withdrawals':'取款','Please enter a valid withdrawal amount':'请输入有效的取款金额','Insufficient funds for this withdrawal amount':'可用余额不足以支付此取款金额','Your withdrawal request could not be created. No funds were deducted.':'无法创建取款申请。未扣除任何资金。','Trading higher today':'今日上涨','Trading lower today':'今日下跌','No live price is available for this instrument. No order was placed.':'此交易品种暂无实时报价。未提交订单。','The order was rejected. No position was opened.':'订单已被拒绝。未建立任何仓位。','Please enter a valid amount to swap.':'请输入有效的兑换金额。','Choose two different assets to swap.':'请选择两种不同的资产进行兑换。','Profile & Settings':'个人资料与设置','Manage your platform preferences and security parameters.':'管理平台偏好设置和安全参数。','Account Security':'账户安全','Notification Preferences':'通知偏好','Save Changes':'保存更改','Search FAQs by keywords (e.g. leverage, ECN, MT5)...':'按关键词搜索常见问题（例如杠杆、ECN、MT5）...'
  },
  ja: {
    'Trading workspace':'取引ワークスペース','Sending order…':'注文を送信中…','Account mode':'口座モード','Practice balance':'デモ残高','Account balance':'口座残高','Floating P/L':'含み損益','Free Margin':'余剰証拠金','Margin Level':'証拠金維持率','Total deposits':'入金合計','Confirmed funding to date':'これまでに確認された入金額','Live orders in the market':'市場でのリアル注文','Market Watch':'マーケットウォッチ','Trade Global Markets':'世界の市場を取引','Asset classes':'資産クラス','Explore asset classes':'資産クラスを見る','Deposits and Withdrawals':'入金と出金','Local bank transfers, instant wallets and crypto across the continent.':'地域全体で利用できる国内銀行振込、即時ウォレット、暗号資産。','Payment configuration could not be loaded. No method is shown as available.':'決済設定を読み込めませんでした。利用可能な方法は表示されていません。','No method is currently enabled for this region.':'この地域では現在、利用可能な方法がありません。','Every deposit is verified before it is credited':'すべての入金は残高への反映前に確認されます','Your deposit':'入金','Withdrawals':'出金','Please enter a valid withdrawal amount':'有効な出金額を入力してください','Insufficient funds for this withdrawal amount':'出金額に対して残高が不足しています','Your withdrawal request could not be created. No funds were deducted.':'出金申請を作成できませんでした。資金は差し引かれていません。','Trading higher today':'本日上昇','Trading lower today':'本日下落','No live price is available for this instrument. No order was placed.':'この銘柄のリアルタイム価格はありません。注文は送信されていません。','The order was rejected. No position was opened.':'注文は拒否されました。ポジションは作成されていません。','Please enter a valid amount to swap.':'有効な交換金額を入力してください。','Choose two different assets to swap.':'交換する2つの異なる資産を選択してください。','Profile & Settings':'プロフィールと設定','Manage your platform preferences and security parameters.':'プラットフォームの設定とセキュリティ項目を管理します。','Account Security':'アカウントのセキュリティ','Notification Preferences':'通知設定','Save Changes':'変更を保存','Search FAQs by keywords (e.g. leverage, ECN, MT5)...':'レバレッジ、ECN、MT5などのキーワードでFAQを検索...'
  }
};
for (const language of ['es', 'fr', 'de', 'pt', 'ar', 'zh-CN', 'ja'] as string[]) {
  Object.assign(dictionaries[language]!, commonPageCopy[language] || {});
}

/*
 * MT4/MT5 session + sub-account creation copy. Added after a customer on the
 * French locale saw a modal where only "Cancel" translated ("ANNULER") while
 * every other string stayed English — missing entries fall back to English,
 * so these flows need complete coverage in every supported language.
 */
const mtAccountCopy: Record<string, Dictionary> = {
  fr: {
    'Open Additional Sub-Account':'Ouvrir un sous-compte supplémentaire','Trading Platform:':'Plateforme de trading :','Account Pricing Tier:':'Type de compte :','Create Account':'Créer le compte','Base Currency:':'Devise de base :','Default Leverage:':'Levier par défaut :','Server:':'Serveur :','Provided with your account':'Fourni avec votre compte',
    'Live sub-account creation is not available online yet. Your MT4/MT5 login is issued through our partner broker when your account is activated — no activation code is emailed. Contact support to register your interest.':'La création de sous-comptes en direct n’est pas encore disponible en ligne. Votre identifiant MT4/MT5 est émis par notre courtier partenaire lorsque votre compte est activé — aucun code d’activation n’est envoyé par e-mail. Contactez l’assistance pour manifester votre intérêt.',
    'Live account creation is not available online yet. Contact support to register your interest — your MT login will be issued when your account is activated.':'La création de compte en direct n’est pas encore disponible en ligne. Contactez l’assistance pour manifester votre intérêt — votre identifiant MT sera émis lorsque votre compte sera activé.',
    'Your live MT5 login comes with activation':'Votre identifiant MT5 réel arrive avec l’activation',
    'AxiTrades partners with an MT5 broker / white-label provider. When your live MT5 account is activated, your MT5 login and server are issued for your AxiTrades account — no separate broker sign-up, and no activation code is emailed by AxiTrades. Until then, the browser terminal below is a free practice demo.':'AxiTrades s’associe à un courtier MT5 / fournisseur white-label. Lorsque votre compte MT5 réel sera activé, votre identifiant MT5 et votre serveur seront émis pour votre compte AxiTrades — sans inscription séparée chez un courtier, et aucun code d’activation n’est envoyé par e-mail par AxiTrades. D’ici là, le terminal ci-dessous est une démo gratuite.',
    'Try the free MT5 demo in your browser below. When your live MT5 account is activated with our partner broker, you will sign in here with the login issued for your AxiTrades account — your password is entered only inside MetaTrader, never on AxiTrades.':'Essayez la démo MT5 gratuite dans votre navigateur ci-dessous. Lorsque votre compte MT5 réel sera activé auprès de notre courtier partenaire, vous vous connecterez ici avec l’identifiant émis pour votre compte AxiTrades — votre mot de passe n’est saisi que dans MetaTrader, jamais sur AxiTrades.',
    'Try the free MT5 demo terminal':'Essayer le terminal de démonstration MT5 gratuit',
    'Practice trading on MetaQuotes demo servers — no download, no sign-up. This demo is not your AxiTrades account.':'Entraînez-vous sur les serveurs de démonstration MetaQuotes — sans téléchargement ni inscription. Cette démo n’est pas votre compte AxiTrades.',
    'Waiting for your live MT5 login? It is issued when your account is activated with our partner broker — contact support to check your status.':'Vous attendez votre identifiant MT5 réel ? Il est émis lorsque votre compte est activé auprès de notre courtier partenaire — contactez l’assistance pour vérifier votre statut.',
    'Until your broker\'s MT4 WebTerminal is connected here, the browser panel below opens the free MetaQuotes MT4 demo — practice only, not your AxiTrades account. Your live MT4 login is issued when your account is activated with the partner broker; no activation code is emailed by AxiTrades.':'Tant que le WebTerminal MT4 de votre courtier n’est pas connecté ici, le panneau ci-dessous ouvre la démo MT4 gratuite de MetaQuotes — pour s’entraîner uniquement, ce n’est pas votre compte AxiTrades. Votre identifiant MT4 réel est émis lorsque votre compte est activé auprès du courtier partenaire ; aucun code d’activation n’est envoyé par e-mail par AxiTrades.'
  },
  es: {
    'Open Additional Sub-Account':'Abrir cuenta secundaria adicional','Trading Platform:':'Plataforma de trading:','Account Pricing Tier:':'Tipo de cuenta:','Create Account':'Crear cuenta','Base Currency:':'Moneda base:','Default Leverage:':'Apalancamiento predeterminado:','Server:':'Servidor:','Provided with your account':'Se proporciona con tu cuenta',
    'Live sub-account creation is not available online yet. Your MT4/MT5 login is issued through our partner broker when your account is activated — no activation code is emailed. Contact support to register your interest.':'La creación de cuentas secundarias en vivo aún no está disponible en línea. Tu acceso MT4/MT5 lo emite nuestro bróker asociado cuando tu cuenta se active; no se envía ningún código de activación por correo. Contacta con soporte para registrar tu interés.',
    'Live account creation is not available online yet. Contact support to register your interest — your MT login will be issued when your account is activated.':'La creación de cuentas en vivo aún no está disponible en línea. Contacta con soporte para registrar tu interés: tu acceso MT se emitirá cuando tu cuenta se active.',
    'Your live MT5 login comes with activation':'Tu acceso MT5 real llega con la activación',
    'AxiTrades partners with an MT5 broker / white-label provider. When your live MT5 account is activated, your MT5 login and server are issued for your AxiTrades account — no separate broker sign-up, and no activation code is emailed by AxiTrades. Until then, the browser terminal below is a free practice demo.':'AxiTrades trabaja con un bróker MT5 / proveedor white-label. Cuando tu cuenta MT5 real se active, tu acceso MT5 y servidor se emitirán para tu cuenta AxiTrades: sin registro separado en otro bróker y AxiTrades no envía ningún código de activación por correo. Hasta entonces, el terminal del navegador es una demo gratuita.',
    'Try the free MT5 demo in your browser below. When your live MT5 account is activated with our partner broker, you will sign in here with the login issued for your AxiTrades account — your password is entered only inside MetaTrader, never on AxiTrades.':'Prueba la demo gratuita de MT5 en tu navegador. Cuando tu cuenta MT5 real se active con nuestro bróker asociado, iniciarás sesión aquí con el acceso emitido para tu cuenta AxiTrades: tu contraseña se introduce solo en MetaTrader, nunca en AxiTrades.',
    'Try the free MT5 demo terminal':'Probar el terminal demo gratuito de MT5',
    'Practice trading on MetaQuotes demo servers — no download, no sign-up. This demo is not your AxiTrades account.':'Practica en los servidores demo de MetaQuotes: sin descargas ni registros. Esta demo no es tu cuenta AxiTrades.',
    'Waiting for your live MT5 login? It is issued when your account is activated with our partner broker — contact support to check your status.':'¿Esperando tu acceso MT5 real? Se emite cuando tu cuenta se activa con nuestro bróker asociado: contacta con soporte para comprobar tu estado.',
    'Until your broker\'s MT4 WebTerminal is connected here, the browser panel below opens the free MetaQuotes MT4 demo — practice only, not your AxiTrades account. Your live MT4 login is issued when your account is activated with the partner broker; no activation code is emailed by AxiTrades.':'Hasta que el WebTerminal MT4 de tu bróker esté conectado aquí, el panel abre la demo gratuita de MetaQuotes para MT4: solo práctica, no es tu cuenta AxiTrades. Tu acceso MT4 real se emite cuando tu cuenta se active con el bróker asociado; AxiTrades no envía ningún código de activación por correo.'
  },
  de: {
    'Open Additional Sub-Account':'Zusätzliches Unterkonto eröffnen','Trading Platform:':'Trading-Plattform:','Account Pricing Tier:':'Kontotyp:','Create Account':'Konto erstellen','Base Currency:':'Basiswährung:','Default Leverage:':'Standard-Hebel:','Server:':'Server:','Provided with your account':'Wird mit Ihrem Konto bereitgestellt',
    'Live sub-account creation is not available online yet. Your MT4/MT5 login is issued through our partner broker when your account is activated — no activation code is emailed. Contact support to register your interest.':'Die Erstellung von Live-Unterkonten ist online noch nicht verfügbar. Ihre MT4/MT5-Zugangsdaten werden von unserem Partnerbroker ausgestellt, sobald Ihr Konto aktiviert ist — es wird kein Aktivierungscode per E-Mail gesendet. Kontaktieren Sie den Support, um Ihr Interesse zu registrieren.',
    'Live account creation is not available online yet. Contact support to register your interest — your MT login will be issued when your account is activated.':'Die Live-Kontoerstellung ist online noch nicht verfügbar. Kontaktieren Sie den Support, um Ihr Interesse zu registrieren — Ihre MT-Zugangsdaten werden ausgestellt, sobald Ihr Konto aktiviert ist.',
    'Your live MT5 login comes with activation':'Ihre Live-MT5-Zugangsdaten kommen mit der Aktivierung',
    'AxiTrades partners with an MT5 broker / white-label provider. When your live MT5 account is activated, your MT5 login and server are issued for your AxiTrades account — no separate broker sign-up, and no activation code is emailed by AxiTrades. Until then, the browser terminal below is a free practice demo.':'AxiTrades arbeitet mit einem MT5-Broker / White-Label-Anbieter. Sobald Ihr Live-MT5-Konto aktiviert ist, werden Ihre MT5-Zugangsdaten und Ihr Server für Ihr AxiTrades-Konto ausgestellt — ohne separate Broker-Anmeldung, und AxiTrades sendet keinen Aktivierungscode per E-Mail. Bis dahin ist das Browser-Terminal unten eine kostenlose Demo.',
    'Try the free MT5 demo in your browser below. When your live MT5 account is activated with our partner broker, you will sign in here with the login issued for your AxiTrades account — your password is entered only inside MetaTrader, never on AxiTrades.':'Testen Sie unten die kostenlose MT5-Demo in Ihrem Browser. Sobald Ihr Live-MT5-Konto bei unserem Partnerbroker aktiviert ist, melden Sie sich hier mit den für Ihr AxiTrades-Konto ausgestellten Zugangsdaten an — Ihr Passwort geben Sie nur in MetaTrader ein, niemals bei AxiTrades.',
    'Try the free MT5 demo terminal':'Kostenloses MT5-Demo-Terminal testen',
    'Practice trading on MetaQuotes demo servers — no download, no sign-up. This demo is not your AxiTrades account.':'Üben Sie auf MetaQuotes-Demoservern — ohne Download, ohne Anmeldung. Diese Demo ist nicht Ihr AxiTrades-Konto.',
    'Waiting for your live MT5 login? It is issued when your account is activated with our partner broker — contact support to check your status.':'Warten Sie auf Ihre Live-MT5-Zugangsdaten? Sie werden ausgestellt, sobald Ihr Konto bei unserem Partnerbroker aktiviert ist — kontaktieren Sie den Support für Ihren Status.',
    'Until your broker\'s MT4 WebTerminal is connected here, the browser panel below opens the free MetaQuotes MT4 demo — practice only, not your AxiTrades account. Your live MT4 login is issued when your account is activated with the partner broker; no activation code is emailed by AxiTrades.':'Bis das MT4-Webterminal Ihres Brokers hier verbunden ist, öffnet das Browser-Panel unten die kostenlose MetaQuotes-MT4-Demo — nur zum Üben, nicht Ihr AxiTrades-Konto. Ihre Live-MT4-Zugangsdaten werden ausgestellt, sobald Ihr Konto beim Partnerbroker aktiviert ist; AxiTrades sendet keinen Aktivierungscode per E-Mail.'
  },
  pt: {
    'Open Additional Sub-Account':'Abrir subconta adicional','Trading Platform:':'Plataforma de negociação:','Account Pricing Tier:':'Tipo de conta:','Create Account':'Criar conta','Base Currency:':'Moeda base:','Default Leverage:':'Alavancagem predefinida:','Server:':'Servidor:','Provided with your account':'Fornecido com a sua conta',
    'Live sub-account creation is not available online yet. Your MT4/MT5 login is issued through our partner broker when your account is activated — no activation code is emailed. Contact support to register your interest.':'A criação de subcontas reais ainda não está disponível online. O seu acesso MT4/MT5 é emitido pelo nosso corretor parceiro quando a sua conta for ativada — nenhum código de ativação é enviado por e-mail. Contacte o apoio para registar o seu interesse.',
    'Live account creation is not available online yet. Contact support to register your interest — your MT login will be issued when your account is activated.':'A criação de contas reais ainda não está disponível online. Contacte o apoio para registar o seu interesse — o seu acesso MT será emitido quando a sua conta for ativada.',
    'Your live MT5 login comes with activation':'O seu acesso MT5 real chega com a ativação',
    'AxiTrades partners with an MT5 broker / white-label provider. When your live MT5 account is activated, your MT5 login and server are issued for your AxiTrades account — no separate broker sign-up, and no activation code is emailed by AxiTrades. Until then, the browser terminal below is a free practice demo.':'A AxiTrades trabalha com um corretor MT5 / fornecedor white-label. Quando a sua conta MT5 real for ativada, o seu acesso MT5 e servidor serão emitidos para a sua conta AxiTrades — sem registo separado noutro corretor e a AxiTrades não envia nenhum código de ativação por e-mail. Até lá, o terminal no navegador abaixo é uma demonstração gratuita.',
    'Try the free MT5 demo in your browser below. When your live MT5 account is activated with our partner broker, you will sign in here with the login issued for your AxiTrades account — your password is entered only inside MetaTrader, never on AxiTrades.':'Experimente a demonstração gratuita do MT5 no seu navegador abaixo. Quando a sua conta MT5 real for ativada com o nosso corretor parceiro, entrará aqui com o acesso emitido para a sua conta AxiTrades — a palavra-passe é inserida apenas no MetaTrader, nunca na AxiTrades.',
    'Try the free MT5 demo terminal':'Experimentar o terminal de demonstração gratuito do MT5',
    'Practice trading on MetaQuotes demo servers — no download, no sign-up. This demo is not your AxiTrades account.':'Pratique nos servidores de demonstração da MetaQuotes — sem downloads nem registos. Esta demonstração não é a sua conta AxiTrades.',
    'Waiting for your live MT5 login? It is issued when your account is activated with our partner broker — contact support to check your status.':'À espera do seu acesso MT5 real? Ele é emitido quando a sua conta for ativada com o nosso corretor parceiro — contacte o apoio para verificar o estado.',
    'Until your broker\'s MT4 WebTerminal is connected here, the browser panel below opens the free MetaQuotes MT4 demo — practice only, not your AxiTrades account. Your live MT4 login is issued when your account is activated with the partner broker; no activation code is emailed by AxiTrades.':'Enquanto o WebTerminal MT4 do seu corretor não estiver ligado aqui, o painel abaixo abre a demonstração gratuita MT4 da MetaQuotes — apenas para praticar, não é a sua conta AxiTrades. O seu acesso MT4 real é emitido quando a sua conta for ativada com o corretor parceiro; a AxiTrades não envia nenhum código de ativação por e-mail.'
  },
  ar: {
    'Open Additional Sub-Account':'فتح حساب فرعي إضافي','Trading Platform:':'منصة التداول:','Account Pricing Tier:':'نوع الحساب:','Create Account':'إنشاء الحساب','Base Currency:':'عملة الأساس:','Default Leverage:':'الرافعة الافتراضية:','Server:':'الخادم:','Provided with your account':'يُقدَّم مع حسابك',
    'Live sub-account creation is not available online yet. Your MT4/MT5 login is issued through our partner broker when your account is activated — no activation code is emailed. Contact support to register your interest.':'إنشاء الحسابات الفرعية الحقيقية غير متاح عبر الإنترنت بعد. تُصدَر بيانات دخول MT4/MT5 الخاصة بك بواسطة وسيطنا الشريك عند تفعيل حسابك — ولا يتم إرسال أي رمز تفعيل بالبريد الإلكتروني. تواصل مع الدعم لتسجيل اهتمامك.',
    'Live account creation is not available online yet. Contact support to register your interest — your MT login will be issued when your account is activated.':'إنشاء الحسابات الحقيقية غير متاح عبر الإنترنت بعد. تواصل مع الدعم لتسجيل اهتمامك — ستُصدَر بيانات دخول MT الخاصة بك عند تفعيل حسابك.',
    'Your live MT5 login comes with activation':'بيانات دخول MT5 الحقيقية تصلك مع التفعيل',
    'AxiTrades partners with an MT5 broker / white-label provider. When your live MT5 account is activated, your MT5 login and server are issued for your AxiTrades account — no separate broker sign-up, and no activation code is emailed by AxiTrades. Until then, the browser terminal below is a free practice demo.':'تتعاون AxiTrades مع وسيط MT5 / مزوّد علامة بيضاء. عند تفعيل حساب MT5 الحقيقي الخاص بك، تُصدَر بيانات دخول MT5 والخادم لحساب AxiTrades الخاص بك — دون تسجيل منفصل لدى وسيط آخر، ولا تُرسل AxiTrades أي رمز تفعيل بالبريد الإلكتروني. وحتى ذلك الحين، فإن محطة المتصفح أدناه تجريبية مجانية.',
    'Try the free MT5 demo in your browser below. When your live MT5 account is activated with our partner broker, you will sign in here with the login issued for your AxiTrades account — your password is entered only inside MetaTrader, never on AxiTrades.':'جرّب MT5 التجريبي المجاني في متصفحك أدناه. عند تفعيل حساب MT5 الحقيقي الخاص بك لدى وسيطنا الشريك، ستسجل الدخول هنا باستخدام البيانات الصادرة لحساب AxiTrades الخاص بك — وتُدخَل كلمة المرور داخل MetaTrader فقط، ولا تُدخَل أبداً في AxiTrades.',
    'Try the free MT5 demo terminal':'تجربة محطة MT5 التجريبية المجانية',
    'Practice trading on MetaQuotes demo servers — no download, no sign-up. This demo is not your AxiTrades account.':'تدرّب على خوادم MetaQuotes التجريبية — دون تنزيلات أو تسجيل. هذه التجربة ليست حساب AxiTrades الخاص بك.',
    'Waiting for your live MT5 login? It is issued when your account is activated with our partner broker — contact support to check your status.':'بانتظار بيانات دخول MT5 الحقيقية؟ تُصدَر عند تفعيل حسابك لدى وسيطنا الشريك — تواصل مع الدعم للتحقق من حالتك.',
    'Until your broker\'s MT4 WebTerminal is connected here, the browser panel below opens the free MetaQuotes MT4 demo — practice only, not your AxiTrades account. Your live MT4 login is issued when your account is activated with the partner broker; no activation code is emailed by AxiTrades.':'حتى يتم ربط WebTerminal MT4 الخاص بوسيطك هنا، تفتح لوحة المتصفح أدناه MT4 التجريبي المجاني من MetaQuotes — للتدريب فقط، وليس حساب AxiTrades الخاص بك. تُصدَر بيانات دخول MT4 الحقيقية عند تفعيل حسابك لدى الوسيط الشريك؛ ولا تُرسل AxiTrades أي رمز تفعيل بالبريد الإلكتروني.'
  },
  'zh-CN': {
    'Open Additional Sub-Account':'开通额外子账户','Trading Platform:':'交易平台：','Account Pricing Tier:':'账户类型：','Create Account':'创建账户','Base Currency:':'基准货币：','Default Leverage:':'默认杠杆：','Server:':'服务器：','Provided with your account':'随您的账户一起提供',
    'Live sub-account creation is not available online yet. Your MT4/MT5 login is issued through our partner broker when your account is activated — no activation code is emailed. Contact support to register your interest.':'实盘子账户目前尚无法在线开通。您的 MT4/MT5 登录信息将在您的账户激活后由我们的合作经纪商签发——不会通过电子邮件发送任何激活码。请联系客服登记您的需求。',
    'Live account creation is not available online yet. Contact support to register your interest — your MT login will be issued when your account is activated.':'实盘账户目前尚无法在线开通。请联系客服登记您的需求——您的 MT 登录信息将在账户激活后签发。',
    'Your live MT5 login comes with activation':'您的实盘 MT5 登录信息将随激活一起提供',
    'AxiTrades partners with an MT5 broker / white-label provider. When your live MT5 account is activated, your MT5 login and server are issued for your AxiTrades account — no separate broker sign-up, and no activation code is emailed by AxiTrades. Until then, the browser terminal below is a free practice demo.':'AxiTrades 与 MT5 经纪商／白标服务商合作。您的实盘 MT5 账户激活后，MT5 登录名和服务器将随您的 AxiTrades 账户一同签发——无需在其他经纪商单独注册，AxiTrades 也不会通过电子邮件发送激活码。在此之前，下方的浏览器终端为免费模拟盘。',
    'Try the free MT5 demo in your browser below. When your live MT5 account is activated with our partner broker, you will sign in here with the login issued for your AxiTrades account — your password is entered only inside MetaTrader, never on AxiTrades.':'在下方浏览器中试用免费 MT5 模拟盘。您的实盘 MT5 账户在合作经纪商处激活后，您将使用为您的 AxiTrades 账户签发的登录信息在此登录——密码仅在 MetaTrader 内输入，绝不要在 AxiTrades 输入。',
    'Try the free MT5 demo terminal':'试用免费 MT5 模拟终端',
    'Practice trading on MetaQuotes demo servers — no download, no sign-up. This demo is not your AxiTrades account.':'在 MetaQuotes 模拟服务器上练习——无需下载，无需注册。此模拟盘不是您的 AxiTrades 账户。',
    'Waiting for your live MT5 login? It is issued when your account is activated with our partner broker — contact support to check your status.':'在等待实盘 MT5 登录信息？它将在您的账户在合作经纪商处激活时签发——请联系客服查询您的状态。',
    'Until your broker\'s MT4 WebTerminal is connected here, the browser panel below opens the free MetaQuotes MT4 demo — practice only, not your AxiTrades account. Your live MT4 login is issued when your account is activated with the partner broker; no activation code is emailed by AxiTrades.':'在您的经纪商 MT4 WebTerminal 在此处接入之前，下方浏览器面板将打开 MetaQuotes 免费 MT4 模拟盘——仅供练习，不是您的 AxiTrades 账户。您的实盘 MT4 登录信息将在账户在合作经纪商处激活时签发；AxiTrades 不会通过电子邮件发送激活码。'
  },
  ja: {
    'Open Additional Sub-Account':'追加のサブアカウントを開設','Trading Platform:':'取引プラットフォーム：','Account Pricing Tier:':'口座タイプ：','Create Account':'口座を作成','Base Currency:':'基本通貨：','Default Leverage:':'デフォルトレバレッジ：','Server:':'サーバー：','Provided with your account':'口座と一緒に提供されます',
    'Live sub-account creation is not available online yet. Your MT4/MT5 login is issued through our partner broker when your account is activated — no activation code is emailed. Contact support to register your interest.':'ライブのサブアカウントの作成はまだオンラインでは利用できません。MT4/MT5 ログイン情報は、アカウントが有効化された際に提携ブローカーから発行されます。アクティベーションコードがメールで送信されることはありません。関心をお寄せの場合はサポートへご連絡ください。',
    'Live account creation is not available online yet. Contact support to register your interest — your MT login will be issued when your account is activated.':'ライブ口座の作成はまだオンラインでは利用できません。関心をお寄せの場合はサポートへご連絡ください。MT ログイン情報はアカウントが有効化された際に発行されます。',
    'Your live MT5 login comes with activation':'ライブ MT5 ログイン情報は有効化と同時に発行されます',
    'AxiTrades partners with an MT5 broker / white-label provider. When your live MT5 account is activated, your MT5 login and server are issued for your AxiTrades account — no separate broker sign-up, and no activation code is emailed by AxiTrades. Until then, the browser terminal below is a free practice demo.':'AxiTrades は MT5 ブローカー／ホワイトラベルプロバイダーと提携しています。ライブ MT5 口座が有効化されると、MT5 ログイン情報とサーバーが AxiTrades 口座と一緒に発行されます。別のブローカーへの個別登録は不要で、AxiTrades からアクティベーションコードがメール送信されることもありません。それまでは下のブラウザターミナルは無料のデモです。',
    'Try the free MT5 demo in your browser below. When your live MT5 account is activated with our partner broker, you will sign in here with the login issued for your AxiTrades account — your password is entered only inside MetaTrader, never on AxiTrades.':'下のブラウザで無料の MT5 デモをお試しください。ライブ MT5 口座が提携ブローカーで有効化されると、AxiTrades 口座のために発行されたログイン情報でここにサインインできます。パスワードは MetaTrader 内でのみ入力し、AxiTrades に入力することは決してありません。',
    'Try the free MT5 demo terminal':'無料の MT5 デモターミナルをお試し',
    'Practice trading on MetaQuotes demo servers — no download, no sign-up. This demo is not your AxiTrades account.':'ダウンロードも登録も不要です。MetaQuotes のデモサーバーで練習できます。このデモはあなたの AxiTrades 口座ではありません。',
    'Waiting for your live MT5 login? It is issued when your account is activated with our partner broker — contact support to check your status.':'ライブ MT5 ログイン情報をお待ちですか？口座が提携ブローカーで有効化された際に発行されます。ステータスについてはサポートへお問い合わせください。',
    'Until your broker\'s MT4 WebTerminal is connected here, the browser panel below opens the free MetaQuotes MT4 demo — practice only, not your AxiTrades account. Your live MT4 login is issued when your account is activated with the partner broker; no activation code is emailed by AxiTrades.':'ブローカーの MT4 WebTerminal がここに接続されるまでは、下のブラウザパネルでは MetaQuotes の無料 MT4 デモが開きます。練習専用で、あなたの AxiTrades 口座ではありません。ライブ MT4 ログイン情報は口座が提携ブローカーで有効化された際に発行されます。AxiTrades からアクティベーションコードがメール送信されることはありません。'
  },
  it: {
    'Open Additional Sub-Account':'Apri conto secondario aggiuntivo','Trading Platform:':'Piattaforma di trading:','Account Pricing Tier:':'Tipo di conto:','Create Account':'Crea conto','Base Currency:':'Valuta di base:','Default Leverage:':'Leva predefinita:','Server:':'Server:','Provided with your account':'Fornito con il tuo conto',
    'Live sub-account creation is not available online yet. Your MT4/MT5 login is issued through our partner broker when your account is activated — no activation code is emailed. Contact support to register your interest.':'La creazione di conti secondari live non è ancora disponibile online. Le tue credenziali MT4/MT5 vengono rilasciate dal nostro broker partner quando il conto viene attivato — nessun codice di attivazione viene inviato via e-mail. Contatta l’assistenza per registrare il tuo interesse.',
    'Live account creation is not available online yet. Contact support to register your interest — your MT login will be issued when your account is activated.':'La creazione di conti live non è ancora disponibile online. Contatta l’assistenza per registrare il tuo interesse — le tue credenziali MT verranno rilasciate quando il conto sarà attivato.',
    'Your live MT5 login comes with activation':'Le tue credenziali MT5 live arrivano con l’attivazione',
    'AxiTrades partners with an MT5 broker / white-label provider. When your live MT5 account is activated, your MT5 login and server are issued for your AxiTrades account — no separate broker sign-up, and no activation code is emailed by AxiTrades. Until then, the browser terminal below is a free practice demo.':'AxiTrades collabora con un broker MT5 / fornitore white-label. Quando il tuo conto MT5 live sarà attivato, credenziali MT5 e server saranno rilasciati per il tuo conto AxiTrades — senza registrazione separata presso un altro broker e AxiTrades non invia alcun codice di attivazione via e-mail. Fino ad allora, il terminale browser qui sotto è una demo gratuita.',
    'Try the free MT5 demo in your browser below. When your live MT5 account is activated with our partner broker, you will sign in here with the login issued for your AxiTrades account — your password is entered only inside MetaTrader, never on AxiTrades.':'Prova la demo MT5 gratuita nel tuo browser qui sotto. Quando il tuo conto MT5 live sarà attivato con il nostro broker partner, accederai qui con le credenziali rilasciate per il tuo conto AxiTrades — la password viene inserita solo in MetaTrader, mai su AxiTrades.',
    'Try the free MT5 demo terminal':'Prova il terminale demo MT5 gratuito',
    'Practice trading on MetaQuotes demo servers — no download, no sign-up. This demo is not your AxiTrades account.':'Esercitati sui server demo MetaQuotes — senza download né registrazione. Questa demo non è il tuo conto AxiTrades.',
    'Waiting for your live MT5 login? It is issued when your account is activated with our partner broker — contact support to check your status.':'In attesa delle credenziali MT5 live? Vengono rilasciate quando il conto viene attivato con il nostro broker partner — contatta l’assistenza per verificare lo stato.',
    'Until your broker\'s MT4 WebTerminal is connected here, the browser panel below opens the free MetaQuotes MT4 demo — practice only, not your AxiTrades account. Your live MT4 login is issued when your account is activated with the partner broker; no activation code is emailed by AxiTrades.':'Finché il WebTerminal MT4 del tuo broker non è collegato qui, il pannello browser qui sotto apre la demo MT4 gratuita di MetaQuotes — solo pratica, non è il tuo conto AxiTrades. Le tue credenziali MT4 live vengono rilasciate quando il conto viene attivato con il broker partner; AxiTrades non invia alcun codice di attivazione via e-mail.'
  }
};
for (const language of ['es', 'fr', 'de', 'pt', 'ar', 'zh-CN', 'ja', 'it'] as string[]) {
  Object.assign(dictionaries[language] || (dictionaries[language] = {}), mtAccountCopy[language] || {});
}

Object.assign(dictionaries.it || (dictionaries.it = {}), {
  'Trading workspace':'Area di trading','Account mode':'Modalità conto','Practice balance':'Saldo demo',
  'Account balance':'Saldo del conto','Floating P/L':'Profitto/perdita fluttuante','Free Margin':'Margine libero',
  'Margin Level':'Livello di margine','Total deposits':'Depositi totali','Confirmed funding to date':'Depositi confermati fino a oggi',
  'Live orders in the market':'Ordini attivi sul mercato','Market Watch':'Osservazione del mercato',
  'Trade Global Markets':'Fai trading sui mercati globali','Asset classes':'Classi di attività',
  'Explore asset classes':'Esplora le classi di attività','Deposits and Withdrawals':'Depositi e prelievi',
  'Local bank transfers, instant wallets and crypto across the continent.':'Bonifici bancari locali, portafogli istantanei e criptovalute in tutto il continente.',
  'Payment configuration could not be loaded. No method is shown as available.':'Impossibile caricare la configurazione dei pagamenti. Nessun metodo risulta disponibile.',
  'No method is currently enabled for this region.':'Nessun metodo è attualmente abilitato per questa regione.',
  'Every deposit is verified before it is credited':'Ogni deposito viene verificato prima di essere accreditato',
  'Your deposit':'Il tuo deposito','Withdrawals':'Prelievi',
  'Please enter a valid withdrawal amount':'Inserisci un importo di prelievo valido',
  'Insufficient funds for this withdrawal amount':'Fondi insufficienti per questo importo di prelievo',
  'Your withdrawal request could not be created. No funds were deducted.':'Impossibile creare la richiesta di prelievo. Non è stato detratto alcun importo.',
  'Trading higher today':'In rialzo oggi','Trading lower today':'In ribasso oggi',
  'No live price is available for this instrument. No order was placed.':'Non è disponibile un prezzo in tempo reale per questo strumento. Non è stato inviato alcun ordine.',
  'The order was rejected. No position was opened.':'L’ordine è stato rifiutato. Non è stata aperta alcuna posizione.',
  'Please enter a valid amount to swap.':'Inserisci un importo valido da convertire.',
  'Choose two different assets to swap.':'Scegli due asset diversi da convertire.',
  'Profile & Settings':'Profilo e impostazioni',
  'Manage your platform preferences and security parameters.':'Gestisci le preferenze della piattaforma e i parametri di sicurezza.',
  'Account Security':'Sicurezza del conto','Notification Preferences':'Preferenze di notifica',
  'Save Changes':'Salva modifiche',
  'Search FAQs by keywords (e.g. leverage, ECN, MT5)...':'Cerca nelle FAQ per parola chiave (ad es. leva, ECN, MT5)...',
  'Open positions':'Posizioni aperte','Order history':'Cronologia ordini','Transaction history':'Cronologia delle transazioni',
  'Price alerts':'Avvisi di prezzo','Copy trading':'Copy trading','Open the terminal':'Apri il terminale',
  'Account overview':'Panoramica del conto','Balance':'Saldo','Equity':'Patrimonio','Margin':'Margine',
  'Instrument':'Strumento','Bid':'Denaro','Ask':'Lettera','Spread':'Spread','Change':'Variazione','Leverage':'Leva',
  'Log in':'Accedi','Open account':'Apri un conto','Sign up':'Registrati','Forgot password?':'Password dimenticata?',
  'Email address':'Indirizzo e-mail','Password':'Password','First name':'Nome','Last name':'Cognome',
  'Country of residence':'Paese di residenza','Select your country':'Seleziona il tuo Paese','Phone number':'Numero di telefono',
  'Welcome':'Benvenuto','Continue':'Continua','Cancel':'Annulla','Confirm':'Conferma','Submit':'Invia',
  'Loading…':'Caricamento…','Search':'Cerca','Back':'Indietro','Close':'Chiudi','Save':'Salva',
  'Settings':'Impostazioni','Language':'Lingua','Preferences':'Preferenze','Notifications':'Notifiche',
  'Security':'Sicurezza','Help and support':'Aiuto e supporto','Contact us':'Contattaci',
  'Deposit funds':'Deposita fondi','Withdraw funds':'Preleva fondi','Funding history':'Cronologia dei depositi',
  'Payment methods':'Metodi di pagamento','Pending':'In attesa','Approved':'Approvato','Rejected':'Rifiutato',
  'Available balance':'Saldo disponibile','Available margin':'Margine disponibile','Stop loss':'Stop loss','Take profit':'Take profit'
});

export function extraCuratedExactTranslation(source: string, language: string): string | undefined {
  if (language === 'en' || !source) return undefined;
  const dictionary = dictionaries[language];
  if (!dictionary) return undefined;
  const exact = dictionary[source];
  if (exact !== undefined) return exact;
  const normalized = source.trim().toLocaleLowerCase();
  const exactKey = Object.keys(dictionary).find(candidate => candidate.toLocaleLowerCase() === normalized);
  return exactKey ? dictionary[exactKey] : undefined;
}

const compiledPhrases = new Map<string, Array<{ pattern: RegExp; value: string }>>();

function phrasesFor(language: string): Array<{ pattern: RegExp; value: string }> {
  const cached = compiledPhrases.get(language);
  if (cached) return cached;
  const dictionary = dictionaries[language];
  if (!dictionary) return [];
  const patterns = Object.entries(dictionary)
    .filter(([key]) => key.trim().length > 2)
    .sort(([a], [b]) => b.length - a.length)
    .map(([key, value]) => {
      const escaped = key.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&');
      return {
        pattern: new RegExp('(^|[^\\p{L}\\p{N}_])(' + escaped + ')(?=$|[^\\p{L}\\p{N}_])', 'giu'),
        value,
      };
    });
  compiledPhrases.set(language, patterns);
  return patterns;
}

export function extraCuratedTranslation(source: string, language: string): string | undefined {
  if (language === 'en' || !source) return undefined;
  const dictionary = dictionaries[language];
  if (!dictionary) return undefined;
  const exact = dictionary[source];
  if (exact !== undefined) return exact;
  const normalized = source.trim().toLocaleLowerCase();
  const exactKey = Object.keys(dictionary).find(candidate => candidate.toLocaleLowerCase() === normalized);
  if (exactKey) return dictionary[exactKey];

  let result = source;
  for (const entry of phrasesFor(language)) {
    result = result.replace(entry.pattern, (_match, prefix: string) => prefix + entry.value);
  }
  return result === source ? undefined : result;
}
