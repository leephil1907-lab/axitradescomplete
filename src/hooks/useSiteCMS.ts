import { useState, useEffect } from 'react';
import { safeStorage } from '../utils/storage';

export const DEFAULT_CMS = {
  home: {
    heroTitle: "Tight spreads.\nReal prices.\nUnmatched\nexecution.",
    heroSubtitle: "Trade Gold, Bitcoin and Ethereum alongside forex, indices and shares from one account. Live quotes here come from the configured market-data feed, and nothing is simulated.",
    ctaText: "Open Account",
    partnershipTitle: "Passion for the edge, passion for football",
    partnershipSubtitle: "United by a shared passion for the edge, Axi has proudly partnered with eight-time Premier League Champions Manchester City since 2020. In 2023, the partnership expanded to include Manchester City Women.",
    preFooterTitle: "Get started with CFD trading.",
    preFooterSubtitle: "Open an account in minutes and access global markets."
  },
  brand: {
    contactEmail: "support@axitrades.com",
    contactPhone: "+44 203 154 4820",
    companyName: "Axi Financial Services",
    footerText: "Trading CFDs and FX carries a high level of risk."
  },
  deposit: {
    minimumDeposit: "50",
    processingTime: "Instant - 24 hours"
  },
  about: {
    title: "About Axi Group",
    subtitle: "Axi is a leading global broker authorized in multiple tier-1 jurisdictions. We prioritize client safety, raw spreads, and lightning-fast NY4 server routing."
  }
};

export const useSiteCMS = () => {
  const [cmsContent, setCmsContent] = useState(() => {
    const saved = safeStorage.getItem('axi_site_cms');
    if (saved) {
      try { return { ...DEFAULT_CMS, ...JSON.parse(saved) }; } catch (e) {}
    }
    return DEFAULT_CMS;
  });

  const updateCMS = (section: string, key: string, value: string) => {
    const updated = {
      ...cmsContent,
      [section]: {
        ...(cmsContent as any)[section],
        [key]: value
      }
    };
    setCmsContent(updated);
    safeStorage.setItem('axi_site_cms', JSON.stringify(updated));
    window.dispatchEvent(new Event('axi_cms_updated'));
  };

  useEffect(() => {
    const handleUpdate = () => {
      const saved = safeStorage.getItem('axi_site_cms');
      if (saved) {
        try { setCmsContent({ ...DEFAULT_CMS, ...JSON.parse(saved) }); } catch (e) {}
      }
    };
    window.addEventListener('axi_cms_updated', handleUpdate);
    return () => window.removeEventListener('axi_cms_updated', handleUpdate);
  }, []);

  return { cmsContent, updateCMS };
};
