import React, { useState, useRef, useEffect } from 'react';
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

export default function CountrySelect({ value, onChange, className = '', placeholder = 'Select Country' }: CountrySelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // The option list is portaled onto the popover layer so it is a sibling of the
  // <dialog> rather than part of its subtree. Inside the dialog it was rendered
  // underneath the modal's own surface: the options were in the DOM and the
  // accessibility tree, but a real pointer click landed on the dialog backdrop,
  // which read as "outside", closed the picker and left Continue disabled.
  const popupRef = useRef<HTMLDivElement>(null);
  // A modal <dialog> is promoted to the browser's top layer, which paints above
  // every stacking context in <body>. Portaling the list to body therefore left
  // it *visually* under the dialog: pointer clicks landed on the dialog backdrop,
  // the picker closed as an "outside" click and Continue stayed disabled. Portal
  // into the dialog when there is one so the list shares the top layer.
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  // The popup is portaled into fixed coordinates so it can never be clipped by
  // the dialog card's overflow/clip-path (the country list must show in full).
  const [popupPos, setPopupPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);

  const openDropdown = () => {
    setPortalTarget((triggerRef.current?.closest('dialog') as HTMLElement) ?? document.body);
    const r = triggerRef.current?.getBoundingClientRect();
    if (r) {
      const spaceBelow = Math.max(0, window.innerHeight - r.bottom - 16);
      const spaceAbove = Math.max(0, r.top - 16);
      const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;
      const available = openUp ? spaceAbove : spaceBelow;
      const maxHeight = Math.max(120, Math.min(360, available - 8));
      const top = openUp
        ? Math.max(8, r.top - maxHeight - 8)
        : Math.min(window.innerHeight - maxHeight - 8, r.bottom + 8);
      const left = Math.max(8, Math.min(r.left, window.innerWidth - r.width - 8));
      setPopupPos({ top, left, width: Math.min(r.width, window.innerWidth - 16), maxHeight });
    }
    setIsOpen(true);
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      const insideTrigger = !!dropdownRef.current?.contains(target);
      const insidePopup = !!popupRef.current?.contains(target);
      if (!insideTrigger && !insidePopup) setIsOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close the floating popup when the page/layout moves under it.
  useEffect(() => {
    if (!isOpen) return;
    const close = () => setIsOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [isOpen]);

  const filteredCountries = COUNTRIES.filter(country => 
    country.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <button
        ref={triggerRef}
        type="button"
        className="w-full bg-slate-50 border-2 border-slate-200 hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E3000F] rounded-xl px-4 py-3.5 flex items-center justify-between cursor-pointer transition text-left"
        aria-label="Country of residence"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls="country-select-options"
        onClick={() => (isOpen ? setIsOpen(false) : openDropdown())}
      >
        <span className={`text-sm font-extrabold ${value ? 'text-slate-800' : 'text-slate-400'}`}>
          {value || placeholder}
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {createPortal(
        <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={popupRef}
            data-axi-popover=""
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.15 }}
            style={popupPos ? { position: 'fixed' as const, top: popupPos.top, left: popupPos.left, width: popupPos.width, maxHeight: popupPos.maxHeight, zIndex: 70 } : undefined}
            id="country-select-options"
            role="listbox"
            aria-label="Choose your country of residence"
            className="bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden"
          >
            <div className="p-3 border-b border-slate-100 relative">
              <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search country..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-4 py-2 text-sm text-slate-800 focus:outline-none focus:border-brand-red font-semibold"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
            
            <div className="overflow-y-auto overscroll-contain" style={popupPos ? { maxHeight: popupPos.maxHeight - 52 } : undefined}>
              {filteredCountries.length > 0 ? (
                filteredCountries.map(country => (
                  <button
                    key={country}
                    type="button"
                    role="option"
                    aria-selected={value === country}
                    className={`w-full px-4 py-2.5 text-sm font-semibold text-left cursor-pointer hover:bg-slate-50 focus-visible:outline-none focus-visible:bg-red-50 flex items-center justify-between ${
                      value === country ? 'text-brand-red bg-red-50/30' : 'text-slate-700'
                    }`}
                    onClick={() => {
                      onChange(country);
                      setIsOpen(false);
                      setSearchQuery('');
                    }}
                  >
                    {country}
                    {value === country && <Check className="w-4 h-4 text-brand-red" />}
                  </button>
                ))
              ) : (
                <div className="px-4 py-3 text-sm text-slate-500 text-center font-medium">
                  No countries found.
                </div>
              )}
            </div>
          </motion.div>
        )}
        </AnimatePresence>,
        portalTarget ?? document.body,
      )}
    </div>
  );
}
