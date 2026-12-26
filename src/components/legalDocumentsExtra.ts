// Legal documents that form part of the AXI Trades sign-up document set,
// alongside the Privacy Policy and Terms & Conditions held in LegalView.
// Each document follows the structure of the equivalent agreement-page
// document clients review before opening an account, expressed for
// AXI Trades as the contracting operator. Live values (rates, fees,
// specifications) are those published in the Client Portal and Trading
// Platform at the time of the transaction.

export interface LegalDocumentSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocument {
  title: string;
  intro: string;
  sections: LegalDocumentSection[];
}

export const EXTRA_DOCUMENTS: Record<
  'clientAgreement' | 'productSchedule' | 'axiSelectTerms' | 'cryptoassetInformation',
  LegalDocument
> = {
  clientAgreement: {
    title: 'Client Agreement',
    intro: 'These terms and conditions form part of the agreement between AXI Trades, the operator of this website and client portal (“AXI Trades”, “we”, “our” or “us”), and you, the client (“you” or “yourself”). They govern our dealings with you in relation to Margin FX Contracts, Contracts for Difference (CFDs) and cryptoasset products. By submitting an application or by taking any action consistent with your agreement to these terms, you confirm that you have received, read and understood this Agreement and the other documents listed below, and that you agree to be bound by them.',
    sections: [
      { heading: '1. Introduction and documents', paragraphs: [
        'You should carefully read all of the following documents in their entirety before you transact with us: the Application; the Product Schedule; these terms and conditions; any additional terms and conditions issued by us now or in the future in connection with our dealings with you; the Axi Select Terms of Service (if you join that program); the Cryptoasset Product Information (if you trade cryptoasset products); our Privacy Policy; and our Website.',
        'You must be 18 years of age or over to use our services.'
      ]},
      { heading: '2. Risk warning', paragraphs: [
        'Transactions entered into under this Agreement carry a high level of risk and can result in losses that may exceed your initial deposit. Our products are speculative and leveraged. Their prices, and those of the underlying instruments, may fluctuate rapidly and widely because of events or conditions which may not be foreseeable and cannot be controlled. When leveraged, our products can place a significantly greater risk on your investment than non-leveraged products, and may not be suitable for you.',
        'Information we provide is general information only and does not take into consideration your individual objectives, financial situation, needs or circumstances. Contracts arising from positions entered into under this Agreement are legally binding and enforceable. We particularly draw your attention to the provisions dealing with margin, our rights to terminate and close out positions, and termination of this Agreement and closing of your account.'
      ]},
      { heading: '3. All trades at your risk', paragraphs: [
        'We are under no obligation to satisfy ourselves as to the suitability of our products or any position for you, to monitor or advise on your positions, to prevent you from trading beyond your means, or to close any open position. All positions are therefore entered at your own risk.',
        'No representations have been made regarding future profit or loss in your account. Trading involves a substantial risk of loss and many people lose money trading these products. If you trade in reliance on a system, course, program, research or recommendations of an introducing broker or another third party, you acknowledge that reliance will not necessarily result in profit or limit loss.'
      ]},
      { heading: '4. Our trading service', paragraphs: [
        'Our trading service is an online service. You consent to receiving documents, information about us, our services, costs and charges, and notices via email, our Website, the Trading Platforms or other electronic means.',
        'If you are unable to open or close a position because of technical difficulties with the Trading Platforms, you must immediately contact our customer experience team.'
      ]},
      { heading: '5. Key definitions', paragraphs: [
        'Capitalised terms have the meanings given in this Agreement. Key terms include:'
      ], bullets: [
        'Account — the trading account(s) opened for you.',
        'Account Currency — the currency selected by you for your account; if none is selected, US Dollars.',
        'Application — the application and account-opening documentation, including AML/CTF documentation, submitted by you.',
        'Business Day — a day other than Saturday, Sunday or a public holiday on which banks are open in the relevant financial centres.',
        'CFD — a cash-settled contract whose price is derived from the value of an underlying instrument.',
        'Equity — your account balance plus or minus the unrealised profit or loss on open positions.',
        'Free Margin — your Equity less the margin used by open positions (referred to as Free Equity in MT4).',
        'Margin — initial margin payable on opening a position, and variation margin thereafter, as set out in the Product Schedule and Trading Platform.',
        'Margin FX Contract — a leveraged foreign exchange contract offered by us.',
        'Position — an open transaction entered into under this Agreement.',
        'Trading Platform — MT4, MT5 and the web terminal through which our products are offered.',
        'Underlying Instrument — the instrument or asset from which a product’s price is derived.'
      ]},
      { heading: '6. Account operation', paragraphs: [
        'Accounts are opened following your Application and completion of identity verification and customer due diligence required by applicable anti-money laundering and counter-terrorism financing laws. You and any person you authorise may give instructions in relation to your account.',
        'Funds must be remitted from a bank account, card or other account in your own name. Where third-party funding is suspected, we may return the funds to the remitter and retain the balance pending verification of identity and source of funds.',
        'Account records, statements and reports are made available through the Client Portal. You must keep your contact and account information current and notify us of any changes.'
      ]},
      { heading: '7. Trading', paragraphs: [
        'Contract prices are calculated and offered in accordance with the Product Schedule and prevailing market conditions. Because we deal as principal through our execution arrangements, prices offered to you may differ from prices in the underlying market and may be wider or narrower.',
        'Orders may be delayed, rejected or partially filled in fast-moving or illiquid markets. We may correct or void transactions executed at manifestly erroneous prices. Availability of any product or price is not guaranteed.'
      ]},
      { heading: '8. Margin', paragraphs: [
        'Initial margin is payable when a position is opened, expressed as a percentage of contract value as specified in the Product Schedule and Trading Platform for your account. Variation margin must be maintained at all times while positions are open.',
        'We may vary margin requirements at any time. If your equity falls below required levels, margin calls may be issued and positions may be closed out under clause 10 without prior notice where required to protect the account.'
      ]},
      { heading: '9. Daily valuation', paragraphs: [
        'Open positions are valued continuously and at the close of each business day. Your equity and free margin fluctuate with market movements, and unrealised losses reduce the margin available to support open positions.'
      ]},
      { heading: '10. Closing positions', paragraphs: [
        'We may close out all or part of your positions, without prior notice where appropriate, on default, insufficient margin, insolvency events, illegality, or where required by law or market disruption. Close-out will be effected at prevailing prices.',
        'You remain liable for any shortfall or amounts owed following close-out, and for losses arising from transactions entered into before close-out.'
      ]},
      { heading: '11. Acknowledgements', paragraphs: [
        'You acknowledge that you understand the risks of leveraged trading, including the risk of losing more than your initial deposit; that information provided by us is general in nature; and that you have not relied on any representation by us or any associated person regarding future profit or loss.'
      ]},
      { heading: '12. Representations, warranties and undertakings', paragraphs: [
        'You represent, warrant and undertake, when entering into this Agreement and each time you give instructions, that:'
      ], bullets: [
        'Status and capacity — you are not bankrupt or incapable of managing your affairs, and you have full legal capacity and power to enter into this Agreement.',
        'Binding obligations — this Agreement is legal, valid and binding on you and enforceable in accordance with its terms, and all necessary consents and authorisations have been obtained.',
        'Compliance — you are complying with all laws, authorisations and agreements binding on you, and neither executing this Agreement nor trading under it will contravene them.',
        'Litigation and solvency — no proceedings are taking place or threatened that could have a material adverse effect on you, and you are able to pay your debts as they fall due.',
        'Accurate information — information provided in connection with this Agreement or your Application is complete, true and accurate and not misleading, and you have disclosed all information we require to assess the risks we assume.',
        'No contravention — execution and performance will not contravene your constitution or the powers of your directors, where applicable.',
        'Payment and AML — you will pay amounts due when due, and you will promptly provide additional information and assistance reasonably required to comply with AML regulations.'
      ]},
      { heading: '13. Default', paragraphs: [
        'Events of default include failure to pay amounts due or meet margin requirements, breach of this Agreement, misrepresentation, insolvency or steps toward insolvency, incapacity, and events making performance illegal or impracticable.',
        'On an event of default we may suspend your account, close out positions, exercise set-off under clause 14, and withhold payments until all amounts owed have been satisfied.'
      ]},
      { heading: '14. Set-off', paragraphs: [
        'We may combine your accounts and set off amounts owed by you against amounts owed to you across accounts and currencies, converting currencies at prevailing rates where required.'
      ]},
      { heading: '15. Dispute resolution and complaints', paragraphs: [
        'If a dispute arises, please contact our customer experience team in the first instance so that we can attempt to resolve it. Nothing in this clause removes any mandatory consumer or statutory rights or complaint avenues that apply in your jurisdiction.'
      ]},
      { heading: '16. Liability and indemnity', paragraphs: [
        'To the maximum extent permitted by law, we are not liable for losses arising from market events, platform or network failures, reliance on third-party systems or advice, or matters beyond our reasonable control.',
        'You indemnify us against losses, claims and costs arising from your breach of this Agreement or applicable law, except where caused by our wilful misconduct or fraud.'
      ]},
      { heading: '17. Amendment, assignment and termination', paragraphs: [
        'We may amend this Agreement and the documents it incorporates. Amendments will be notified through our Website, Client Portal or email, and your continued use of the services after notice constitutes acceptance of the amendment.',
        'We may assign or transfer our rights and obligations under this Agreement in connection with a reorganisation or transfer of business, provided your rights are not materially prejudiced.',
        'You may terminate this Agreement by closing your account and withdrawing available funds, subject to outstanding obligations. We may terminate on notice or immediately on default. Termination does not affect rights and obligations accrued before termination.'
      ]},
      { heading: '18. Force majeure', paragraphs: [
        'Force majeure events include market suspensions, failures of exchanges, liquidity providers or communications systems, government action, war, natural disasters and other events beyond our reasonable control.',
        'Where a force majeure event occurs we may suspend trading, amend margin requirements or close out positions, and will not be liable for losses arising from such events to the extent permitted by law.'
      ]},
      { heading: '19. Trading platform', paragraphs: [
        'Our products are offered through MT4, MT5 and web terminal platforms. Platform availability, pricing feeds and order execution are subject to technical and market conditions and are not guaranteed to be uninterrupted.',
        'You are responsible for your own systems, devices and account security. For your protection, we will never ask you for your MetaTrader password through this website or client portal; MetaTrader credentials are issued and managed by the platform provider for your trading account.'
      ]},
      { heading: '20. Your privacy and confidentiality', paragraphs: [
        'How we collect, use and disclose your personal information is set out in our Privacy Policy. Each party will keep confidential information confidential except where disclosure is required by law, regulation, or is necessary for account operation, execution arrangements or service provision.'
      ]},
      { heading: '21. Notices', paragraphs: [
        'Notices and documents may be given electronically via the Client Portal, email to your registered address, or publication on our Website, and are deemed received in accordance with the terms stated in the notice.'
      ]},
      { heading: '22. Governing law and jurisdiction', paragraphs: [
        'The governing law and competent courts for your account are those identified in the customer agreement and account documentation applicable to the AXI Trades contracting entity that provides your services. Nothing in this clause removes mandatory consumer protections of your jurisdiction.'
      ]},
      { heading: '23. Miscellaneous', paragraphs: [
        'If any provision is found illegal, invalid or unenforceable, it will be enforced to the maximum extent possible or severed, and the remaining provisions continue in full force. Failure to enforce a provision is not a waiver of it or of any other provision.',
        'This Agreement, together with the Product Schedule and the other documents it incorporates, is the entire agreement between the parties for the services it covers. If these terms are translated, the English version prevails in the event of inconsistency.'
      ]},
      { heading: '24. Cryptoassets', paragraphs: [
        'Where you trade cryptoasset products, the Cryptoasset Product Information document also applies and, for cryptoasset-specific matters, prevails over this Agreement to the extent of any inconsistency.'
      ]}
    ]
  },

  productSchedule: {
    title: 'Product Schedule',
    intro: 'This Product Schedule should be read in its entirety with the Client Agreement. It sets out the margin requirements, fees and charges, financing adjustments and contract specifications that apply to Margin FX Contracts and Contracts for Difference offered on MT4 and MT5, including the interest or financing amounts that may be paid or received in respect of open positions. Live rates, specifications and trading hours for each instrument are shown in the Client Portal and Trading Platform and may change over time.',
    sections: [
      { heading: '1. Liquidation level', paragraphs: [
        'We may place liquidation orders for your open positions when your total equity falls below the liquidation level configured for your account, as shown in the Client Portal and Trading Platform, or below zero, whichever is the greater. Liquidation may occur without prior notice.'
      ]},
      { heading: '2. Commissions', paragraphs: [
        'Standard accounts: our transaction fees are incorporated into the bid-offer spread for each product. Because we deal as principal through our execution arrangements, prices offered to you may not be the same as those in the underlying market and may be wider or narrower. The price offered may depend on transaction size, product term, our business relationship with you, prevailing underlying market rates and, for swaps and rollovers, the interest rates applicable to the instruments involved.'
      ], bullets: [
        'Pro accounts: commission is charged per standard contract in your account currency, pro-rata for fractions of a standard contract, at the rate shown for your account type in the Client Portal and contract specifications before you trade.',
        'Introducing brokers and partners: we may remunerate a third party for introducing you to us through wider spreads, commissions or other charges payable by you, as disclosed where applicable.'
      ]},
      { heading: '3. Financing fees and swaps', paragraphs: [
        'The financing fee is an adjustment reflecting the relative difference in interest rates or yield on the underlying instruments. Positions held at the close of each business day accrue a financing charge or benefit in the “Swap” field of MT4 and MT5 while the position remains open; amounts are credited or debited to your account when the trade is closed. Financing fees are calculated in relation to the counter currency and converted into your account currency, and are subject to change. Current rates are available in the Trading Platform.',
        'We apply financing fees daily, usually in the 30 seconds before 5pm New York close. Currency pairs have triple daily swaps applied on either Wednesday or Thursday to reflect settlement rolling over the weekend; the applicable day for each pair is shown in the Trading Platform. Short currency holidays may not be incorporated into swap calculations, although extended holiday periods may be.'
      ], bullets: [
        'Swap-free accounts are not subject to financing charges or benefits on FX Margin Contracts, bullion spot CFDs and cash CFDs. We may revoke swap-free status for misuse, suspicious trading or trading outside good faith.'
      ]},
      { heading: '4. Futures CFD rollovers', paragraphs: [
        'When a futures CFD rolls from the expiring front-month contract to the next serial contract, a rollover charge or benefit is applied so that the rollover itself neither creates nor removes profit: a gain caused by the price change to the new contract is offset by a rollover charge, and a loss is offset by a rollover benefit. The adjustment reflects buying and selling the expiring and next underlying contracts.',
        'We typically switch contracts 1–2 trading days before the underlying instrument’s last trading day. A temporary account equity swing may occur for up to an hour around the rollover, including in 24/7 markets. It remains your responsibility to maintain sufficient free equity when a rollover occurs. Rollover dates are shown on our Website and in the Trading Platform.'
      ]},
      { heading: '5. Dividend adjustments', paragraphs: [
        'Where a constituent share of an index CFD, or a share CFD underlying, pays a dividend, the underlying price typically drops. Dividend adjustments are applied to negate that price impact: long positions are credited and short positions are debited by the adjustment value, in accordance with the Product Schedule and Trading Platform.'
      ]},
      { heading: '6. Finance charges by product', paragraphs: [
        'Finance charges for index, commodity, share and cryptocurrency cash CFDs reflect funding and carry costs and our margin applied to a relevant reference rate. Charges are annualised, with triple charges applied on Friday to reflect the weekend where applicable. Current finance rates for each instrument are available in the Trading Platform and may change daily.'
      ]},
      { heading: '7. Cryptocurrency pricing, forks and disruptions', paragraphs: [
        'Cryptocurrency prices can move or jump with little warning due to limited liquidity, and trading cryptocurrency CFDs poses significant risk. On a hard fork, where a cryptocurrency splits into two, we will generally base pricing on the coin with majority consensus and may, at our discretion, create an equivalent position, book a cash adjustment, or take no action in respect of the second cryptocurrency. If the second cryptocurrency does not become tradeable within a reasonable timeframe, positions previously created in respect of it may be voided at no value.',
        'Soft fork events are generally passed through as updated prices, though we may book cash adjustments for material effects. During substantial volatility around fork events we may suspend trading where reliable prices are unavailable.'
      ]},
      { heading: '8. Other charges — deposits and withdrawals', paragraphs: [
        'To deposit funds, log in to your Client Portal to view your payment options. All funds must be remitted from a bank account, card or other account in your name. Where third-party funding is suspected, we may return funds to the remitter and retain the balance pending verification of identity and source of funds.',
        'Withdrawal requests are processed Monday to Friday during normal business hours; requests received outside those hours are processed the next business day. Deposit and withdrawal fees, limits and processing times applicable to your account and payment method are those published in the Client Portal at the time of the transaction. Your card provider may treat payments as cash advances and charge accordingly.'
      ]},
      { heading: '9. Contract specifications — how to read this schedule', paragraphs: [
        'Each instrument traded on MT4 and MT5 has a contract size (the quantity represented by 1.0 lot), a minimum trade size, maximum product leverage, trading hours and financing terms, shown in the Client Portal and Trading Platform. Maximum product leverage for an instrument never exceeds the leverage approved for your account.'
      ], bullets: [
        'EUR/USD, GBP/USD and USD/JPY — contract size 100,000 units per lot (for example, EUR/USD moves US$10 per 0.0001 pip per 1.0 lot, or US$0.10 per pip at the 0.01 minimum size); minimum trade size 0.01 lots; maximum product leverage 1:500.',
        'XAU/USD (Gold) — contract size 100 ounces per lot; minimum trade size 0.01 lots; maximum product leverage 1:200.',
        'US30 (Dow) and NAS100 (Nasdaq) index CFDs — contract size 1 index unit per lot; minimum trade size 0.1 lots; maximum product leverage 1:200.',
        'BTC/USD and ETH/USD — contract size 1 coin per lot; minimum trade size 0.01 lots; maximum product leverage 1:100.',
        'Other cryptoasset CFDs — contract sizes, minimum sizes and maximum product leverage (1:20 to 1:100 depending on instrument) are set out in the Cryptoasset Product Information document and the Trading Platform.'
      ]},
      { heading: '10. Changes to this schedule', paragraphs: [
        'Margin requirements, fees, financing rates and contract specifications may be changed from time to time. The current version of this schedule is published on our Website and in the Client Portal, and continued trading after publication is taken as acceptance of the current version.'
      ]}
    ]
  },

  axiSelectTerms: {
    title: 'Axi Select Terms',
    intro: 'These are the terms and conditions governing use of the Axi Select Program (the “Program”) between AXI Trades and you, the client. These terms are to be read in conjunction with our Client Agreement, Product Schedule and Privacy Policy (together, the “Legal Documentation”). You agree to be bound by these terms and to comply with the Axi Select Program Rules upon requesting to apply to join the Program or completing the Axi Select application. Capitalised terms have the meanings given in the Legal Documentation unless otherwise specified.',
    sections: [
      { heading: '1. General conditions', paragraphs: [
        'Please carefully read these terms before accessing or using the Program. You may not participate in the Program if you do not agree to them. Your access to the Program will be terminated immediately if you violate these terms.',
        'We may update, amend or replace any portion of these terms. You should check the Program pages for updates regularly; continued use or access after modifications are posted implies acceptance of the changes.'
      ], bullets: [
        'The Program is available only to persons over 18 who live in countries where the Program is provided.',
        'The Program is limited to one active Program account per client, and a Program account cannot be assigned to another party.'
      ]},
      { heading: '2. The Axi Select Program', paragraphs: [
        'The Axi Select Program is an all-inclusive capital allocation program that provides funding to assist emerging traders on their journey to becoming full-time traders. Funding levels are based on skill level, assessed through our scoring system, the Edge Score (0–100). The Program has six progressive funded stages — Seed, Incubator, Acceleration, Pro, Pro 500 and Master — following an initial qualifying stage.',
        'On joining, you must comply with the Axi Select Program Rules, which set out the requirements for maintaining participation in each stage, including leverage limits, remuneration, treatment of profits, and the circumstances in which a participant may be quarantined or excluded from the Program.'
      ]},
      { heading: '3. Stages, funding levels and profit share', paragraphs: [
        'Maximum allocation amounts, required own equity and profit-share percentages for each stage are:'
      ], bullets: [
        'Qualifying — Edge Score below 50; no allocation.',
        'Seed — Edge Score 50+, allocation up to US$20,000, 50% profit share, required own equity US$500.',
        'Incubator — Edge Score 60+, allocation up to US$50,000, 60% profit share, required own equity US$1,000.',
        'Acceleration — Edge Score 70+, allocation up to US$100,000, 70% profit share, required own equity US$2,000.',
        'Pro — Edge Score 80+, allocation up to US$200,000, 80% profit share, required own equity US$4,000.',
        'Pro 500 — Edge Score 85+, allocation up to US$500,000, 90% profit share, required own equity US$10,000.',
        'Master — Edge Score 90+, allocation up to US$1,000,000, 90% profit share, required own equity US$20,000.'
      ]},
      { heading: '4. Placing orders — Seed (evaluation) stage', paragraphs: [
        'To participate you must hold an account with AXI Trades. At the Seed stage, after you have deposited the requisite funds to your account and acquired the corresponding Edge Score, we will open a separate Allocation Account and deposit the corresponding funds to it. Further details are in the Program Rules.',
        'Orders you place will be placed in your account and copied to the Allocation Account. We will endeavour to copy orders promptly but cannot guarantee the same fill price due to delays, liquidity or circumstances beyond our control. Notify us immediately through our support channels if you believe an order has been delayed or placed in error; errors not reported within three (3) hours will be deemed correct. Refer to the Client Agreement liability provisions for further information.'
      ]},
      { heading: '5. Other matters when placing orders', paragraphs: [
        'Any funds in the Allocation Account remain the property of AXI Trades. Leverage limits are determined for each stage in the Program Rules.',
        'A maximum Net Open Position (NOP) limit applies: orders exceeding your NOP limit in the Allocation Account will be rejected and not copied, and no compensation is payable for executions prevented by NOP limits. The Edge Score methodology may be improved or changed at any time and may affect your score and ranking. You may request a reset of your Edge Score no more than once every 90 days, subject to approval at our discretion.'
      ]},
      { heading: '6. Remuneration', paragraphs: [
        'You may be entitled to a percentage of profits for your stage provided that (i) the Allocation Account balance is higher than the original funding amount at the end of the calendar month, and (ii) there are no open positions in the Allocation Account at that time. If open positions remain at month end, no payment is made for that month.',
        'Entitlement is calculated on the difference between the Allocation Account balance and the original funding amount, is transferred to your account monthly, and arises only once transferred. Stage percentages are set out in clause 3 and the Program Rules.'
      ]},
      { heading: '7. Changes to the Program', paragraphs: [
        'The Program is subject to change without notice. We may alter or discontinue the Program at any time and are not accountable for modification, suspension or discontinuation of the Program.'
      ]},
      { heading: '8. Acknowledgements, representations and warranties', paragraphs: [
        'As a condition of participating, you acknowledge, represent and warrant each time you provide instructions through the trading platforms or to us directly that you are over 18, have capacity to enter these terms, and are eligible to enter a legally binding agreement under the laws of your jurisdiction. In particular:'
      ], bullets: [
        'You will not engage in any illegal or unauthorised activity.',
        'You will keep your account information up to date, including email address and payment details, so transactions can be processed and you can be contacted as required.',
        'You will not replicate, duplicate, copy, sell, resell or exploit any component of the Program or access to it.',
        'Every trade in your Axi Select account is made solely by you through your independent endeavours; you will not copy the trades of another trader in the Select account.'
      ]},
      { heading: '9. Prohibited strategies', paragraphs: [
        'You must not misuse the Program, including by:'
      ], bullets: [
        'Intentionally or unintentionally using strategies that seek to manipulate errors in the service, including errors in displayed prices or delays in their update.',
        'Using external, slow or high-speed data feeds to obtain an unfair advantage in execution.',
        'Undertaking, alone or with others (including across connected accounts or accounts with separate entities), trades whose intent is to manipulate trading, such as simultaneously entering reverse positions.',
        'Using technology, artificial intelligence, ultra-high-speed or mass data entry that manipulates, misuses or unfairly advantages your trading.',
        'Trading in a way that contradicts how trading is performed in the forex or other financial markets, or that results in AXI Trades suffering loss as a result of your activities.'
      ]},
      { heading: '10. Limitation of liability; disclaimer of warranties', paragraphs: [
        'Investment decisions made in reliance on information contained in the Program Rules, the trading room or your use of the Program are at your own risk, and AXI Trades, its affiliates, employees and agents will not be liable for losses sustained, to the maximum extent permitted by law. The Program is provided “as is” and “as available”, without express or implied warranties, including merchantability or fitness for a particular purpose. You are solely responsible for determining whether any investment or strategy is appropriate or suitable for you based on your objectives and financial situation.'
      ]},
      { heading: '11. Indemnification', paragraphs: [
        'You agree to protect and fully compensate AXI Trades and its affiliates from third-party claims, liability, damages, expenses and costs, including reasonable attorneys’ fees, caused by your use of the Program, violation of these terms or applicable laws, or infringement of the rights of any organisation or person. If you breach, or we suspect you have breached, any warranty or representation, we may close your orders or trades and close or disable your account, and you will indemnify us for contraventions of applicable law.'
      ]},
      { heading: '12. Errors, inaccuracies and omissions', paragraphs: [
        'Information on our site or in the Program may occasionally contain typographical errors, inaccuracies or omissions relating to product descriptions, prices, promotions, offers or availability. We may correct mistakes, inaccuracies or omissions and modify, update information or cancel orders at any time without prior notice, including after an order is submitted. Except as required by law, we make no commitment to update or revise such information.'
      ]},
      { heading: '13. Personal information', paragraphs: [
        'We will use your personal data as set out in our Privacy Policy, available on our website or from our client services team.'
      ]},
      { heading: '14. Severability and termination', paragraphs: [
        'If any provision of these terms is determined to be illegal, invalid or unenforceable, it will be enforced to the extent possible or, if incapable of enforcement, severed, while the remaining terms continue in full force. Waiver of a default does not waive any other or subsequent default.',
        'You may terminate participation in the Program at any time by telling us you no longer wish to use it or by discontinuing use. We may terminate participation immediately at our discretion, including where we believe your activity does not comply with applicable law or regulatory rules, breaches these terms, involves misleading information or missing forms or documents, or has been notified by a third party as infringing property or intellectual property rights. Amounts due up to termination remain payable.'
      ]},
      { heading: '15. Entire agreement and governing law', paragraphs: [
        'These terms, together with any policies or operating rules posted for the Program, are the entire agreement between you and us governing your use of the Program and supersede prior agreements and communications relating to it. These terms are governed as provided in the Client Agreement, and nothing in them removes mandatory consumer or statutory rights.'
      ]}
    ]
  },

  cryptoassetInformation: {
    title: 'Cryptoasset Product Information',
    intro: 'This information relates to cryptoasset CFD products offered by AXI Trades — cash-settled contracts whose returns are derived from the prices of cryptoassets. It relates solely to cryptoasset products and not to other products. Before deciding whether to trade cryptoasset products, you should read this information and the Client Agreement and consider whether they are suitable for you. This information may be updated from time to time, and the current version supersedes previous versions and other representations. Information provided is general information only and does not take into consideration your individual objectives, financial situation, needs or circumstances; we recommend independent financial and taxation advice. You must be 18 years of age or over to use our services.',
    sections: [
      { heading: '1. Client suitability', paragraphs: [
        'Cryptoasset products are speculative and may not be suitable for you. Asset prices may fluctuate rapidly and widely because of events or conditions which may not be foreseeable and cannot be controlled. You should read and consider the risk factors associated with trading cryptoassets contained in this information before applying.'
      ]},
      { heading: '2. Frequently asked questions', paragraphs: [
        'What are cryptoassets? A cryptoasset is a digital or virtual asset that is not issued by any central bank and that uses cryptography, peer-to-peer networking and public ledgers to verify and secure transactions. Cryptoassets are highly volatile and carry a high risk of losing money quickly; prices can change significantly at any given moment.',
        'What is our service? We offer trading in cryptoasset CFDs through our trading platforms. A CFD is a cash-settled derivative referencing the price of the underlying cryptoasset: you gain or lose by reference to price movements and do not own the underlying coins. Our cryptoasset products are non-deliverable — you cannot transfer underlying cryptoassets out of your account, and you have no right to vote, stake or otherwise participate in events relating to the underlying assets. We are not an exchange and rely on third parties and execution venues to complete transactions on your instructions.',
        'Where are your positions held? We do not offer wallet or custody services. Your positions are derivative contracts recorded in your account; we keep detailed records of the positions allocated to your account, and no underlying cryptoassets are held in your name.'
      ], bullets: [
        'What charges are payable? Products are quoted in bid/offer terms. The difference between bid and offer is the spread: the price must move favourably for you before you break even, so closing a trade immediately will realise a loss to the extent of the spread. Financing charges may apply to positions held overnight in accordance with the Product Schedule, and commission applies only where your account type provides for it, as shown in the Client Portal.',
        'What is my profit or loss? Unlike holding spot cryptoassets, a CFD may be entered long or short. Example: BTC/USD has a contract size of 1 coin per lot and a minimum trade size of 0.01 lots. If Bitcoin is trading at US$35,000, a 0.01 lot position represents US$350 of contract value; at the maximum product leverage of 1:100 the margin required is approximately US$3.50, subject to your account leverage. If the price rises to US$40,000 the position gains US$50; if it falls to US$30,000 it loses US$50 — in each case before spread and financing adjustments.',
        'How do I access cryptoasset products? Cryptoasset CFDs are available on MT4, MT5 and our other trading interfaces for the instruments listed in clause 16 and shown in the Trading Platform. Availability of individual instruments may vary.',
        'Is the price I buy or sell at guaranteed? No. Spreads and exchange rates cannot be guaranteed, and orders may be filled at different prices, especially during volatility, high volume or illiquidity. This is known as slippage, which may be positive or negative, and execution prices reflect market movements in both directions.',
        'Will all trades be executed on an exchange? We endeavour to execute orders through our execution arrangements, but may delay or be unable to execute in some conditions, and may execute via derivative markets at our discretion.',
        'Can you refuse my instruction or sell my position? We may, in our discretion, refuse instructions to buy or sell cryptoasset products. We may also close positions to mitigate risk, including on delisting of an underlying asset or to comply with legal or regulatory requirements. Where feasible, we will notify you in advance by email, selling at rates then available and crediting your account with the proceeds.'
      ]},
      { heading: '3. Key benefits', paragraphs: [
        'Speculation: cryptoasset markets have grown rapidly since the launch of Bitcoin in 2009, with many thousands of cryptoassets in existence by 2022, providing a wide range of speculative opportunities. Market hours: cryptoasset markets are usually available to trade 24 hours a day, seven days a week, although platform maintenance may limit trading; where possible we will advise of scheduled downtime in advance.'
      ], bullets: [
        'Working orders: we offer order types to assist in managing cryptoasset trading, placeable whenever the underlying market is open. Stop-loss orders aim to limit loss at a specified price inferior to the current market price for a sale; stop-entry orders aim to enter at a specified price; limit orders execute at a predetermined more favourable price. Orders must be placed at minimum distances from the current price as specified on the Trading Platform. No working order is guaranteed: once triggered it becomes a market order and may execute at a different price due to volatility and liquidity. We may limit the number of open pending orders per account to prevent platform degradation. There are no fees specifically associated with working orders placed online.'
      ]},
      { heading: '4. Risk warning', paragraphs: [
        'Historically, cryptoassets have been far more volatile than traditional assets such as stocks, bonds and real estate, and can experience large decreases with no warning and for no apparent reason. Cryptoasset markets are underdeveloped and carry greater risk of market disruption. Technological, protocol, regulatory and liquidity risks may prevent trading or force close-out at unfavourable prices, and you may lose all margin committed to cryptoasset positions.'
      ]},
      { heading: '5. Holding your money', paragraphs: [
        'Money and positions in your account are treated in accordance with the Client Agreement. Cryptoasset CFDs are derivative contracts settled in your account currency; no underlying cryptoassets are held for you and none can be withdrawn from the platform in kind.'
      ]},
      { heading: '6. Margin and margin calls', paragraphs: [
        'Positions require margin based on contract value and the applicable leverage for the instrument and your account (for example, 1:100 maximum product leverage implies margin of approximately 1% of contract value). You must maintain sufficient equity to meet margin requirements at all times; if equity falls below required levels or the liquidation level in the Product Schedule, positions may be closed out without prior notice.'
      ]},
      { heading: '7. Fees, costs and charges', paragraphs: [
        'Cryptoasset products are priced on a bid/offer spread basis, and the spread is the principal transaction cost unless your account type carries commission. Overnight financing charges or benefits may apply in accordance with the Product Schedule, with current rates shown in the Trading Platform.'
      ]},
      { heading: '8. Forks and airdrops', paragraphs: [
        'Where a cryptoasset splits, is upgraded or is subject to an airdrop or similar event, we will generally follow the approach of the relevant exchanges and market consensus. We may create equivalent positions for a forked asset, book cash adjustments, suspend trading, or make no adjustment at all, in each case at our absolute discretion. If a forked asset does not become tradeable within a reasonable timeframe, related positions may be voided at no value. We are under no obligation to credit you with forked or airdropped assets, and adjustments will be made in good faith.'
      ]},
      { heading: '9. Tax', paragraphs: [
        'Clients should seek professional taxation advice based on their individual circumstances and the laws of their country of taxation. We may make adjustments consistent with market practice and our counterparty treatment, which may incur tax liabilities deducted as part of the adjustment; you remain responsible for tax obligations not deducted on your behalf.'
      ]},
      { heading: '10. Client Agreement', paragraphs: [
        'This information summarises important elements of cryptoasset products. It is not a comprehensive description of the Client Agreement, which you must read in its entirety. You should consider seeking legal advice before entering into the Client Agreement, as its terms materially affect your dealings with us.'
      ]},
      { heading: '11. Remuneration of advisers and third parties', paragraphs: [
        'Employees, representatives and other service providers may receive remuneration for the provision of these services, including salaries, bonuses or other benefits; introducing brokers, affiliates or referrers may receive rebates, fees or commissions. Other service providers are responsible for disclosing their fees directly to you.'
      ]},
      { heading: '12. Complaints and dispute resolution', paragraphs: [
        'Dispute resolution procedures are set out in the Client Agreement. Please contact our customer experience team in the first instance.'
      ]},
      { heading: '13. Privacy', paragraphs: [
        'Your privacy and disclosure are set out in the Privacy Policy and the Client Agreement.'
      ]},
      { heading: '14. Interpretation and glossary', paragraphs: [
        'Capitalised terms have the meanings given in the Client Agreement. If any part of this information is translated into another language and there is any inconsistency with the English version, the English version prevails.'
      ]},
      { heading: '15. Cryptoasset schedule', paragraphs: [
        'Principal cryptoasset CFDs, with contract size per 1.0 lot, minimum trade size and maximum product leverage, are:'
      ], bullets: [
        'BTC/USD (Bitcoin) — 1 coin per lot; minimum 0.01 lots; maximum leverage 1:100.',
        'ETH/USD (Ethereum) — 1 coin per lot; minimum 0.01 lots; maximum leverage 1:100.',
        'SOL/USD (Solana) — 1 coin per lot; minimum 0.1 lots; maximum leverage 1:50.',
        'XRP/USD (Ripple) — 100 coins per lot; minimum 1 lot; maximum leverage 1:50.',
        'LTC/USD (Litecoin) — 1 coin per lot; minimum 0.1 lots; maximum leverage 1:50.',
        'BNB/USD (Binance Coin) — 1 coin per lot; minimum 0.1 lots; maximum leverage 1:50.',
        'ADA/USD (Cardano) — 100 coins per lot; minimum 1 lot; maximum leverage 1:50.',
        'LINK/USD (Chainlink) — 10 tokens per lot; minimum 0.1 lots; maximum leverage 1:50.',
        'BCH/USD (Bitcoin Cash) — 1 coin per lot; minimum 0.01 lots; maximum leverage 1:20.',
        'DOGE/USD (Dogecoin) — 1,000 coins per lot; minimum 10 lots; maximum leverage 1:20.'
      ]},
      { heading: '16. Note on spreads and availability', paragraphs: [
        'Spreads are variable, and indicative spread indications do not reflect an intent to offer fixed spreads. The full list of available cryptoasset CFDs, their contract specifications and trading hours are shown in the Trading Platform and may change over time. Maximum product leverage for an instrument never exceeds the leverage approved for your account.'
      ]}
    ]
  }
};
