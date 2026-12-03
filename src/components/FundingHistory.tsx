import { useState, useMemo } from 'react';
import { Search, Download, ArrowUpDown, ChevronLeft, ChevronRight, CheckCircle2, Clock, XCircle, AlertCircle, DollarSign, Calendar, CreditCard, Building2, Bitcoin, Wallet } from 'lucide-react';

export default function FundingHistory({ showToast, formatCurrency }: { showToast: any; formatCurrency?: (a: number) => string }) {
  return <div className="min-h-screen bg-slate-50 py-8 px-4"><div className="max-w-6xl mx-auto"><h1 className="text-2xl font-black text-slate-900">Funding History</h1><p className="text-slate-500">View and filter all your deposit and withdrawal transactions.</p></div></div>;
}