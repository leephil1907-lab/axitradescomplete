import { useEffect, useState } from 'react';
import PageHero from './axi/PageHero';
import { FileText, ShieldCheck, ChevronRight, Mail, Globe2 } from 'lucide-react';

type DocumentKey = 'privacy' | 'terms';

const DOCUMENTS: Record<DocumentKey, {
  title: string;
  intro: string;
  sections: { heading: string; paragraphs: string[]; bullets?: string[] }[];
}> = {
  privacy: {
    title: 'Privacy Policy',
    intro: 'This policy explains how AXI Trades collects, uses, stores and shares personal information when visitors and clients use our website, create an account or access services. It is intended for an international audience. The precise rights and obligations that apply to an individual depend on their location, the AXI contracting entity (if applicable), and the services available to them.',
    sections: [
      { heading: '1. Who this policy covers', paragraphs: [
        'In this policy, “AXI Trades”, “AXI”, “we”, “us” and “our” refer to the operator of the AXI Trades website and the services identified in the applicable customer agreement. The legal entity responsible for a particular service will be identified in the relevant agreement or product disclosure before that service is provided.',
        'This policy applies to information processed through axitrades.com, associated account interfaces, customer support channels and related services that link to this policy. Separate notices may apply to specific products, jurisdictions or recruitment activities.'
      ]},
      { heading: '2. Information we may collect', paragraphs: ['The information collected depends on the features you use and the requirements that apply to your account.'], bullets: [
        'Identity and contact details, such as name, date of birth, nationality, email address, telephone number and residential address.',
        'Verification information, including identity documents, proof of address and information reasonably required for customer due diligence.',
        'Account and service information, including account identifiers, preferences, security settings, support requests and account activity.',
        'Payment and transaction information, such as deposit and withdrawal records, payment references, transaction status and relevant provider confirmations. Full payment-card details are handled by payment providers where applicable.',
        'Technical and usage information, such as IP address, device and browser details, diagnostic logs, approximate location derived from network information, and interactions with our website.',
        'Communications and correspondence that you send to us or that relate to support, complaints or service administration.'
      ]},
      { heading: '3. How we use information', paragraphs: ['We use personal information only for purposes connected with operating, securing and improving the services, and where a lawful basis or other valid permission exists. These purposes may include:'], bullets: [
        'Creating and administering accounts and providing requested services.',
        'Verifying identity, eligibility and account ownership; meeting applicable customer due-diligence and financial-crime prevention requirements.',
        'Processing, confirming and reconciling payments and account transactions.',
        'Protecting accounts, detecting fraud, investigating suspicious activity and maintaining platform security.',
        'Providing customer support, handling complaints and communicating important account or service notices.',
        'Maintaining business, accounting, audit and regulatory records where required.',
        'Diagnosing technical issues, measuring service performance and improving website usability.',
        'Sending marketing communications where permitted and subject to applicable consent and opt-out requirements.'
      ]},
      { heading: '4. Legal grounds for processing', paragraphs: [
        'Depending on the applicable privacy law, we may process information because it is necessary to perform a contract or take steps requested before entering a contract; to comply with a legal obligation; for legitimate interests such as service security, fraud prevention and administration where those interests are not overridden by your rights; or because you have given consent.',
        'Where we rely on consent, you may withdraw it at any time. Withdrawal does not affect processing that took place before withdrawal or processing supported by another lawful basis.'
      ]},
      { heading: '5. Google Sign-In: data accessed and collected', paragraphs: [
        'When you select “Log In with Google”, AXI Trades uses Google Sign-In through Firebase Authentication to verify your identity and let you access or create an AXI Trades account. The Google sign-in flow requests only the basic identity information needed for authentication (the OpenID Connect identity, email and basic profile scopes). We do not request access to your Gmail messages, Google Drive files, Google Calendar, contacts, or other Google services as part of this sign-in feature.',
        'Depending on the Google account and the information Google makes available through the sign-in response, AXI Trades receives your Google account email address, name or display name, and a unique account identifier. Firebase Authentication also provides an authentication credential and a signed Firebase ID token that represents the authenticated session. We do not receive or store your Google account password.',
        'We use this information only to verify that you control the Google account, create or locate the corresponding AXI Trades user account, associate the Google identity with that account, populate basic account identity fields, maintain your signed-in session, and protect the account against unauthorized access. We do not use Google user data to build advertising profiles, sell it, or use it for unrelated advertising.'
      ], bullets: [
        'Access: information is received when you actively choose Google sign-in and approve the Google authentication flow.',
        'Use: the email address, display name and provider identifier are used for account registration, login, account matching, customer support and security.',
        'Session processing: the Firebase ID token is sent to the AXI Trades server when account endpoints require authentication so the server can validate the session and return the corresponding AXI Trades account information.',
        'Storage: the AXI Trades browser application stores the session token in browser local storage to maintain the signed-in session. Firebase Authentication also manages the authentication session. AXI Trades account identity information may be stored in its account database for account administration and service delivery.',
        'Sharing: authentication data is processed by Google and Firebase Authentication to provide the sign-in service. The resulting authenticated identity and ID token are made available to AXI Trades systems for account authentication and administration. We do not sell Google user data or disclose it to advertisers. Access by infrastructure providers is limited to providing, securing and maintaining the service.',
        'Retention and deletion: account identity information is retained while the AXI Trades account remains active and for any additional period required for security, dispute handling, financial recordkeeping or legal obligations. You may request account closure and deletion of eligible personal information by contacting success@axi.com. Some records may need to be retained where law requires it. Signing out ends the active session but does not by itself delete the AXI Trades account or legally required records.'
      ]},
      { heading: '6. Google user data safeguards and limited use', paragraphs: [
        'AXI Trades use and transfer of information received from Google APIs or Google Sign-In is limited to providing and improving the user-facing sign-in and account functionality described in this policy, maintaining security, and meeting applicable legal requirements. We do not transfer Google user data to third parties for their own advertising, sell Google user data, or use it to determine creditworthiness or for unrelated purposes.',
        'Human access to Google user data is restricted to authorized personnel where access is necessary for account support, security investigations, or compliance, and is subject to confidentiality and access controls. We do not permit use of Google user data for purposes unrelated to the sign-in feature without first providing the required notice and obtaining any required consent.',
        'If you want to review, correct or request deletion of information associated with your AXI Trades account, contact success@axi.com. We may need to verify your identity before acting on a request.'
      ]},
      { heading: '6. Cookies and similar technologies', paragraphs: [
        'We may use essential cookies and similar technologies to maintain sessions, remember preferences, protect accounts and support core website functions. With appropriate notice and consent where required, we may also use analytics or measurement technologies.',
        'You can manage cookies through your browser and, where provided, our cookie controls. Blocking essential cookies may prevent some parts of the website from working correctly.'
      ]},
      { heading: '7. When information may be shared', paragraphs: ['We may disclose relevant information, subject to appropriate safeguards and applicable law, to:'], bullets: [
        'Hosting, infrastructure, cybersecurity, communications and technical service providers acting on our instructions.',
        'Payment processors, banks and other payment or transaction service providers involved in a transaction you request.',
        'Identity verification, fraud prevention, compliance and professional service providers.',
        'Auditors, insurers, legal advisers and other professional advisers where reasonably necessary.',
        'Regulators, courts, law enforcement agencies or public authorities when disclosure is legally required or validly requested.',
        'A successor or transaction partner in connection with a corporate restructuring, merger, financing or sale, subject to appropriate confidentiality and legal protections.'
      ]},
      { heading: '8. International transfers', paragraphs: [
        'AXI Trades and its service providers may process information in countries other than the country where you live. Those countries may have different data-protection laws.',
        'Where a cross-border transfer is subject to legal safeguards, we will use an appropriate transfer mechanism or other protection required by the applicable law. Further information about relevant safeguards may be requested using the contact details below.'
      ]},
      { heading: '9. Retention and security', paragraphs: [
        'We retain personal information for no longer than reasonably necessary for the purposes described in this policy, including account administration, dispute resolution, security, financial recordkeeping and compliance. The applicable retention period depends on the information, service and legal requirements.',
        'We use reasonable technical and organizational measures designed to protect information against unauthorized access, loss, misuse, alteration or disclosure. No internet transmission or storage system can be guaranteed to be completely secure.'
      ]},
      { heading: '10. Your privacy rights', paragraphs: [
        'Depending on the law that applies to you, you may have rights to request access to personal information, correction, deletion, restriction of processing, objection to certain processing, data portability, or withdrawal of consent. Some rights are subject to exceptions, including legal recordkeeping, fraud prevention and the establishment or defence of legal claims.',
        'You may also have the right to complain to the data-protection authority responsible for your location. To exercise a right, contact us using the details below. We may need to verify your identity and clarify the scope of your request before responding.'
      ]},
      { heading: '11. Children and eligibility', paragraphs: [
        'The services are not directed to children. You must meet the minimum age and legal-capacity requirements that apply to the relevant service in your jurisdiction. We do not knowingly collect children’s personal information in circumstances where collection is prohibited.'
      ]},
      { heading: '12. Third-party websites', paragraphs: [
        'Our website may link to third-party websites, platforms or services. Those services operate under their own privacy notices and terms. We are not responsible for their independent privacy practices.'
      ]},
      { heading: '13. Changes to this policy', paragraphs: [
        'We may update this policy to reflect changes to our services, technology or legal obligations. The latest version will be published on this page with its effective date. Material changes will be communicated where required by law.'
      ]},
      { heading: '14. Contact', paragraphs: [
        'For privacy questions or requests, contact AXI Trades at success@axi.com. Please do not send passwords, full payment-card numbers or other highly sensitive authentication details by email.'
      ]}
    ]
  },
  terms: {
    title: 'Terms & Conditions',
    intro: 'These Terms govern access to the AXI Trades website and the services made available through it. They are written for an international audience. Product availability, the contracting entity, regulatory protections and additional conditions may differ by country and will be set out in the applicable customer agreement and product disclosures.',
    sections: [
      { heading: '1. Acceptance and scope', paragraphs: [
        'By accessing or using the website, you agree to these Terms. If you do not agree, do not use the website or create an account.',
        'These Terms govern website use. If you open an account or use a financial product, the separate customer agreement, product terms, execution policy, risk disclosure and other documents presented for that service will also apply. If there is a conflict, the service-specific agreement governs the relevant product or transaction to the extent stated in that agreement.'
      ]},
      { heading: '2. International availability and eligibility', paragraphs: [
        'AXI Trades is designed for an international audience, but not every product or service is necessarily available in every country or territory. Availability may depend on local law, sanctions, licensing requirements, the relevant contracting entity and the service involved.',
        'You are responsible for ensuring that your use of the website and services is lawful where you are located. We may restrict access, decline an application or limit a product where required by law or where we do not offer that service in your jurisdiction.',
        'You must meet the minimum legal age, capacity and eligibility requirements applicable to the service in your location. We do not represent that every service is authorized or suitable in every jurisdiction.'
      ]},
      { heading: '3. Registration and account security', paragraphs: [
        'You must provide accurate, complete and current information when registering and keep that information updated. You must not impersonate another person, misrepresent your location or provide misleading documents.',
        'You are responsible for keeping credentials and authentication methods secure, using reasonable device security and notifying us promptly if you suspect unauthorized access. Do not share one-time codes or passwords with anyone claiming to represent AXI Trades.',
        'We may apply reasonable security checks and account restrictions to protect customers, the platform and the integrity of transactions.'
      ]},
      { heading: '4. Identity checks and compliance', paragraphs: [
        'Before or during the provision of certain services, we may request identity, address, source-of-funds, source-of-wealth or other information. The scope of checks depends on the service and applicable legal requirements.',
        'Some functions may remain unavailable while checks are incomplete. We may be required to delay, reject, freeze or report a transaction or account activity where applicable law requires or permits this.'
      ]},
      { heading: '5. Trading and investment risk', paragraphs: [
        'Trading leveraged products, contracts for difference, foreign exchange, cryptocurrencies or other financial instruments involves significant risk. Leverage can magnify both gains and losses. Market prices can move rapidly, liquidity may decline, and you may lose some or all of the money committed to trading.',
        'You should understand the product, costs, margin requirements and risks before trading and should not trade with money you cannot afford to lose. Nothing on this website is personal investment advice, a recommendation, or a guarantee of profit.',
        'Past performance, examples, forecasts and market commentary are not reliable indicators of future results. Tax treatment depends on your circumstances and jurisdiction; seek independent advice where necessary.'
      ]},
      { heading: '6. Market information and execution', paragraphs: [
        'Market prices, charts, calendars, news and other information may be supplied by third parties and may be indicative, delayed, incomplete or subject to technical interruption. Displayed information is not necessarily an executable price or an offer to transact.',
        'Actual order handling, execution, spreads, slippage, financing, margin and trading hours are governed by the applicable product terms and customer agreement. AXI Trades does not guarantee uninterrupted market data, order execution at a displayed price, or availability of a particular market.'
      ]},
      { heading: '7. Deposits and payment transactions', paragraphs: [
        'Use only payment methods and instructions presented through an official AXI Trades account interface or otherwise confirmed through an authorized AXI Trades channel. You must be authorized to use the payment method and provide accurate payment details.',
        'A submitted deposit request, transfer receipt or payment notification is not proof that funds have cleared. Account credit is subject to confirmation by the relevant payment provider and reconciliation under the applicable process. Do not assume funds are available for trading until the account records show the confirmed credit.',
        'Payment methods, currencies, minimums, maximums, fees and processing times may vary by country, account and provider. Any applicable terms will be displayed or supplied for the relevant service.'
      ]},
      { heading: '8. Withdrawals', paragraphs: [
        'Withdrawal requests are subject to account ownership checks, cleared and available funds, open-position or margin requirements where applicable, payment-provider rules and legal obligations.',
        'We may request additional information or return funds to an eligible original funding source where required by the relevant payment rules or compliance process. Processing times can vary and are not guaranteed unless expressly stated in the applicable service terms.'
      ]},
      { heading: '9. Fees, charges and taxes', paragraphs: [
        'Spreads, commissions, financing charges, conversion costs, payment fees and other charges may apply. The applicable charges will be described in the relevant account or product information before the service is used, where required.',
        'You are responsible for determining and meeting any tax obligations arising from your use of the services.'
      ]},
      { heading: '10. Acceptable use', paragraphs: ['You must not:'], bullets: [
        'Use the website or services for unlawful activity, fraud, money laundering, terrorist financing, sanctions evasion or market abuse.',
        'Submit false identity, residency, payment or account information.',
        'Attempt unauthorized access, interfere with security controls, introduce malicious code or disrupt platform availability.',
        'Exploit errors, vulnerabilities, pricing or processing defects, or attempt to manipulate account records or transactions.',
        'Copy, scrape, reverse engineer, resell or commercially exploit protected content or systems except where permitted by law or with our written authorization.',
        'Use the website in a way that infringes another person’s rights or violates applicable law.'
      ]},
      { heading: '11. Suspension and termination', paragraphs: [
        'We may suspend, restrict or terminate access where reasonably necessary for security, suspected misuse, legal or regulatory obligations, service availability, or a material breach of these Terms. Where permitted and appropriate, we will provide information about the restriction and any available review process.',
        'Closing website access does not automatically settle outstanding transactions or remove obligations that arose before closure. Account closure and the handling of funds are governed by the applicable customer agreement and law.'
      ]},
      { heading: '12. Website availability and changes', paragraphs: [
        'We may update, maintain, suspend or discontinue parts of the website. Access may be interrupted by maintenance, telecommunications failures, cyber incidents, third-party outages or events outside our reasonable control.',
        'We will take reasonable steps to maintain service quality, but do not guarantee uninterrupted or error-free availability.'
      ]},
      { heading: '13. Intellectual property', paragraphs: [
        'The website and its content, branding, design, software, text, graphics and other materials are owned by AXI Trades or its licensors and are protected by applicable intellectual-property laws.',
        'You may use the website for its intended personal or business purpose in accordance with these Terms. You may not reproduce, modify, distribute or commercially exploit protected materials without permission, except where applicable law permits.'
      ]},
      { heading: '14. Third-party services and links', paragraphs: [
        'The website may integrate with or link to third-party services, including authentication, payment, market-data, communication and hosting providers. Those services may be subject to separate terms and privacy notices.',
        'We are not responsible for independent third-party content or services, except to the extent responsibility cannot be excluded under applicable law or arises from our own contractual obligations.'
      ]},
      { heading: '15. Disclaimers and liability', paragraphs: [
        'To the extent permitted by applicable law, the website is provided on an “as available” basis and we do not warrant that it will always be uninterrupted, secure or free from errors.',
        'Nothing in these Terms excludes or limits liability that cannot lawfully be excluded or limited. Any liability limits applicable to a financial product or customer relationship will be stated in the relevant customer agreement and must comply with applicable law.'
      ]},
      { heading: '16. Changes to these Terms', paragraphs: [
        'We may revise these Terms to reflect changes in services, operations or legal requirements. The current version will be published on this page with its effective date. Where required, we will notify affected users of material changes and obtain any necessary acceptance.'
      ]},
      { heading: '17. Governing law and disputes', paragraphs: [
        'The governing law, competent courts and any complaint or dispute-resolution process for a particular financial service will be identified in the applicable customer agreement and required disclosures. Website access alone does not establish that AXI Trades is licensed or authorized to provide every financial product in every country.',
        'Nothing in these Terms removes any mandatory consumer or statutory rights that apply in your jurisdiction.'
      ]},
      { heading: '18. Contact', paragraphs: [
        'For questions about these Terms, contact AXI Trades at success@axi.com.'
      ]}
    ]
  }
};

interface LegalProps {
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export default function LegalView({ showToast }: LegalProps) {
  const [activeDoc, setActiveDoc] = useState<DocumentKey>(() =>
    window.location.hash.startsWith('#privacy-polic') ? 'privacy' : 'terms'
  );

  useEffect(() => {
    const syncHash = () => setActiveDoc(window.location.hash === '#privacy-policy' ? 'privacy' : 'terms');
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const selectDoc = (doc: DocumentKey) => {
    setActiveDoc(doc);
    const hash = doc === 'privacy' ? '#privacy-policy' : '#terms-and-conditions';
    if (window.location.hash !== hash) window.history.replaceState({}, '', window.location.pathname + hash);
  };

  const document = DOCUMENTS[activeDoc];

  return (
    <div className="site-editorial-page">
      <PageHero
        label="Legal information"
        title="Policies & terms"
        description="Privacy information and website terms for AXI Trades visitors and clients worldwide."
      />
      <div className="home-shell py-10 md:py-14">
        <div className="mb-7 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
          <Globe2 className="h-4 w-4" />
          <span>International website policy</span>
          <span aria-hidden="true">·</span>
          <span>Effective 12 December 2026</span>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8 items-start">
          <aside className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <p className="px-3 py-2 text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">Legal documents</p>
            <button
              type="button"
              onClick={() => selectDoc('privacy')}
              aria-current={activeDoc === 'privacy' ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold transition-colors ${activeDoc === 'privacy' ? 'bg-brand-red text-white' : 'text-slate-700 hover:bg-slate-50'}`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span className="flex-1">Privacy Policy</span>
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => selectDoc('terms')}
              aria-current={activeDoc === 'terms' ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold transition-colors ${activeDoc === 'terms' ? 'bg-brand-red text-white' : 'text-slate-700 hover:bg-slate-50'}`}
            >
              <FileText className="h-4 w-4 shrink-0" />
              <span className="flex-1">Terms & Conditions</span>
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="mt-4 border-t border-slate-100 px-3 pt-4">
              <p className="text-xs leading-5 text-slate-500">The rules that apply to a financial product may also appear in a separate customer agreement and product disclosure for your location.</p>
            </div>
          </aside>

          <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
            <div className="border-b border-slate-100 pb-6">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-slate-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">
                {activeDoc === 'privacy' ? <ShieldCheck className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                AXI Trades · Legal
              </div>
              <h2 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">{document.title}</h2>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">{document.intro}</p>
              <p className="mt-4 text-xs font-semibold text-slate-400">Effective date: 12 December 2026</p>
            </div>

            <section id="official-axi-documents" aria-labelledby="official-axi-documents-title" className="border-b border-slate-100 py-6">
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-brand-red">Official Axi documents</p>
              <h3 id="official-axi-documents-title" className="mt-2 text-base font-extrabold tracking-tight text-slate-900">Policies and product information</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">Axi operates through separate legal entities. Check that the document and contracting entity apply to your location and account before relying on it.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <a className="rounded-xl border border-slate-200 p-4 text-sm font-bold text-slate-800 transition hover:border-brand-red hover:text-brand-red" href="https://axidocs.s3.amazonaws.com/media/svg/privacy-policy.pdf" target="_blank" rel="noopener noreferrer">
                  Axi Privacy Policy <span className="ml-1 text-xs font-semibold text-slate-500">(PDF, opens in a new tab)</span>
                </a>
                <a className="rounded-xl border border-slate-200 p-4 text-sm font-bold text-slate-800 transition hover:border-brand-red hover:text-brand-red" href="https://axidocs.s3.ap-southeast-2.amazonaws.com/media/svg/axi-trading-platform-product-schedule.pdf" target="_blank" rel="noopener noreferrer">
                  Axi Trading Platform Product Schedule <span className="ml-1 text-xs font-semibold text-slate-500">(PDF, opens in a new tab)</span>
                </a>
              </div>
            </section>

            <div className="divide-y divide-slate-100">
              {document.sections.map(section => (
                <section key={section.heading} className="py-6 first:pt-6 last:pb-2">
                  <h3 className="text-sm font-extrabold tracking-tight text-slate-900">{section.heading}</h3>
                  <div className="mt-3 space-y-3 text-sm leading-7 text-slate-600">
                    {section.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                    {section.bullets && (
                      <ul className="list-disc space-y-2 pl-5 marker:text-brand-red">
                        {section.bullets.map(item => <li key={item}>{item}</li>)}
                      </ul>
                    )}
                  </div>
                </section>
              ))}
            </div>

            <div className="mt-8 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
              <Mail className="h-5 w-5 shrink-0 text-brand-red" />
              <div>
                <p className="text-sm font-bold text-slate-900">Questions about this document?</p>
                <a className="text-sm font-semibold text-brand-red hover:underline" href="mailto:success@axi.com">success@axi.com</a>
              </div>
            </div>
            <div className="mt-6 text-[11px] leading-5 text-slate-400">
              These website documents do not replace your service-specific customer agreement, product disclosure or jurisdictional notice. Read the documents that apply to your account before trading.
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
