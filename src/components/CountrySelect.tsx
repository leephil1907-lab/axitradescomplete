import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, ChevronDown, Check } from 'lucide-react';
import { COUNTRIES } from '../data';
import { motion, AnimatePresence } from 'motion/react';

interface CountrySelectProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
}

type PopupPosition = { top: number; left: number; width: number; maxHeight: number };

export default function CountrySelect({ value, onChange, className = '', placeholder = 'Select Country' }: CountrySelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [popupPos, setPopupPos] = useState<PopupPosition | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const measurePopup = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewport = window.visualViewport;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const viewportBottom = viewportTop + viewportHeight;
    const gap = 8;
    const spaceBelow = Math.max(0, viewportBottom - rect.bottom - gap);
    const spaceAbove = Math.max(0, rect.top - viewportTop - gap);
    const openAbove = spaceBelow < 240 && spaceAbove > spaceBelow;
    const available = openAbove ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(80, Math.min(320, available || viewportHeight - gap * 2));
    const top = openAbove
      ? Math.max(viewportTop + gap, rect.top - maxHeight - gap)
      : Math.min(rect.bottom + gap, viewportBottom - maxHeight - gap);
    const width = Math.min(rect.width, window.innerWidth - gap * 2);
    const left = Math.max(gap, Math.min(rect.left, window.innerWidth - width - gap));
    setPopupPos({ top, left, width, maxHeight });
  };

  const openDropdown = () => {
    setPortalTarget((triggerRef.current?.closest('dialog') as HTMLElement) ?? document.body);
    measurePopup();
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    const focusSearch = window.requestAnimationFrame(() => searchRef.current?.focus());
    const reposition = () => measurePopup();
    window.addEventListener('resize', reposition);
    window.visualViewport?.addEventListener('resize', reposition);
    window.visualViewport?.addEventListener('scroll', reposition);
    return () => {
      window.cancelAnimationFrame(focusSearch);
      window.removeEventListener('resize', reposition);
      window.visualViewport?.removeEventListener('resize', reposition);
      window.visualViewport?.removeEventListener('scroll', reposition);
    };
  }, [isOpen]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      if (!dropdownRef.current?.contains(target) && !popupRef.current?.contains(target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnPageScroll = (event: Event) => {
      if (popupRef.current?.contains(event.target as Node)) return;
      measurePopup();
    };
    window.addEventListener('scroll', closeOnPageScroll, true);
    return () => window.removeEventListener('scroll', closeOnPageScroll, true);
  }, [isOpen]);

  const filteredCountries = COUNTRIES.filter(country =>
    country.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className={`relative w-full ${className}`} ref={dropdownRef}>
      <button
        ref={triggerRef}
        type="button"
        className="w-full min-h-[48px] bg-slate-50 border-2 border-slate-200 hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E3000F] rounded-xl px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer transition text-left"
        aria-label="Country of residence"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls="country-select-options"
        onClick={() => (isOpen ? setIsOpen(false) : openDropdown())}
      >
        <span className={`text-sm font-semibold truncate ${value ? 'text-slate-800' : 'text-slate-500'}`}>
          {value || placeholder}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {portalTarget && createPortal(
        <AnimatePresence>
          {isOpen && (
            <motion.div
              ref={popupRef}
              data-axi-popover=""
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12 }}
              style={popupPos ? {
                position: 'fixed',
                top: popupPos.top,
                left: popupPos.left,
                width: popupPos.width,
                maxHeight: popupPos.maxHeight,
                zIndex: 10000,
              } : { position: 'fixed', zIndex: 10000, top: 8, left: 8, right: 8 }}
              id="country-select-options"
              role="listbox"
              aria-label="Choose your country of residence"
              className="bg-white border border-slate-300 rounded-xl shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="p-3 border-b border-slate-100 relative shrink-0">
                <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  ref={searchRef}
                  type="search"
                  autoComplete="off"
                  placeholder="Search all countries..."
                  aria-label="Search countries"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-[#E3000F] font-medium"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      setIsOpen(false);
                      triggerRef.current?.focus();
                    }
                  }}
                />
              </div>
              <div className="overflow-y-auto overscroll-contain min-h-0" style={{ maxHeight: popupPos ? Math.max(40, popupPos.maxHeight - 64) : 'min(50vh, 280px)' }}>
                {filteredCountries.length > 0 ? filteredCountries.map(country => (
                  <button
                    key={country}
                    type="button"
                    role="option"
                    aria-selected={value === country}
                    className={`w-full min-h-[42px] px-4 py-2.5 text-sm font-medium text-left cursor-pointer hover:bg-red-50 focus-visible:outline-none focus-visible:bg-red-50 flex items-center justify-between gap-3 ${
                      value === country ? 'text-[#C8102E] bg-red-50/50' : 'text-slate-800'
                    }`}
                    onClick={() => {
                      onChange(country);
                      setIsOpen(false);
                      setSearchQuery('');
                      triggerRef.current?.focus();
                    }}
                  >
                    <span>{country}</span>
                    {value === country && <Check className="w-4 h-4 shrink-0 text-[#C8102E]" />}
                  </button>
                )) : (
                  <div className="px-4 py-4 text-sm text-slate-600 text-center">No countries found.</div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        portalTarget
      )}
    </div>
  );
}
