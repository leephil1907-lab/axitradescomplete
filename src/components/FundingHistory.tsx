import { useState, useMemo } from 'react';
import { Search, Download, ArrowUpDown, ChevronLeft, ChevronRight, CheckCircle2, Clock, XCircle, AlertCircle, DollarSign, Calendar, CreditCard, Building2, Bitcoin, Wallet } from 'lucide-react';

export default function FundingHistory({ showToast, formatCurrency }: { showToast: any; formatCurrency?: (a: number) => string }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [sortField, setSortField] = useState<'date' | 'amount' | 'status'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 5;

  const MOCK_RECORDS = [
    { id: '1', date: '2026-11-28', type: 'Deposit', method: 'Visa •••• 4242', methodType: 'card', amount: 500, currency: 'USD', status: 'Completed', reference: 'DEP-ABC123', account: '60332182' },
    { id: '2', date: '2026-11-25', type: 'Deposit', method: 'Bank Transfer', methodType: 'bank', amount: 2000, currency: 'USD', status: 'Completed', reference: 'DEP-DEF456', account: '60332195' },
    { id: '3', date: '2026-11-22', type: 'Withdrawal', method: 'Skrill', methodType: 'ewallet', amount: 300, currency: 'USD', status: 'Pending', reference: 'WTH-GHI789', account: '60332182' },
    { id: '4', date: '2026-11-20', type: 'Deposit', method: 'Bitcoin (BTC)', methodType: 'crypto', amount: 1000, currency: 'USD', status: 'Under Review', reference: 'DEP-JKL012', account: '60332210' },
    { id: '5', date: '2026-11-18', type: 'Deposit', method: 'PayPal', methodType: 'ewallet', amount: 250, currency: 'USD', status: 'Failed', reference: 'DEP-MNO345', account: '60332182' },
    { id: '6', date: '2026-11-15', type: 'Withdrawal', method: 'Bank Transfer', methodType: 'bank', amount: 1500, currency: 'USD', status: 'Rejected', reference: 'WTH-PQR678', account: '60332195' },
    { id: '7', date: '2026-11-12', type: 'Deposit', method: 'Neteller', methodType: 'ewallet', amount: 750, currency: 'USD', status: 'Completed', reference: 'DEP-STU901', account: '60332182' },
    { id: '8', date: '2026-11-10', type: 'Deposit', method: 'USDT (TRC20)', methodType: 'crypto', amount: 5000, currency: 'USD', status: 'Completed', reference: 'DEP-VWX234', account: '60332195' },
  ];

  const filtered = useMemo(() => {
    let records = [...MOCK_RECORDS];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      records = records.filter(r => r.reference.toLowerCase().includes(q) || r.method.toLowerCase().includes(q) || r.account.includes(q));
    }
    if (statusFilter !== 'all') records = records.filter(r => r.status === statusFilter);
    if (typeFilter !== 'all') records = records.filter(r => r.type === typeFilter);
    if (methodFilter !== 'all') records = records.filter(r => r.methodType === methodFilter);
    records.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'date') cmp = a.date.localeCompare(b.date);
      else if (sortField === 'amount') cmp = a.amount - b.amount;
      else if (sortField === 'status') cmp = a.status.localeCompare(b.status);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return records;
  }, [searchQuery, statusFilter, typeFilter, methodFilter, sortField, sortDir]);

  const totalPages = Math.ceil(filtered.length / pageSize);
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const handleSort = (field: 'date' | 'amount' | 'status') => {
    if (sortField === field) setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('desc'); }
  };
  const handleExport = () => { showToast('Exporting funding history...', 'info'); };
  const totals = useMemo(() => {
    const deposits = filtered.filter(r => r.type === 'Deposit' && r.status === 'Completed').reduce((s, r) => s + r.amount, 0);
    const withdrawals = filtered.filter(r => r.type === 'Withdrawal' && r.status === 'Completed').reduce((s, r) => s + r.amount, 0);
    return { deposits, withdrawals, net: deposits - withdrawals };
  }, [filtered]);

  const STATUS_CONFIG: Record<string, { color: string; bg: string }> = {
    'Completed': { color: 'text-emerald-700', bg: 'bg-emerald-100' },
    'Pending': { color: 'text-amber-700', bg: 'bg-amber-100' },
    'Failed': { color: 'text-red-700', bg: 'bg-red-100' },
    'Under Review': { color: 'text-blue-700', bg: 'bg-blue-100' },
    'Rejected': { color: 'text-red-700', bg: 'bg-red-100' },
  };

  const METHOD_ICONS: Record<string, any> = {
    'card': <CreditCard className="w-4 h-4" />,
    'bank': <Building2 className="w-4 h-4" />,
    'crypto': <Bitcoin className="w-4 h-4" />,
    'ewallet': <Wallet className="w-4 h-4" />,
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider mb-2"><DollarSign className="w-4 h-4" /><span>Funds</span><ChevronRight className="w-3 h-3" /><span className="text-[#E61C3F]">History</span></div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div><h1 className="text-2xl md:text-3xl font-black text-slate-900 uppercase tracking-tight">Funding History</h1><p className="text-sm text-slate-500 font-medium mt-1">View and filter all your deposit and withdrawal transactions.</p></div>
            <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition-colors shadow-sm"><Download className="w-4 h-4" /> Export CSV</button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4"><p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Deposits</p><p className="text-2xl font-mono font-black text-emerald-600 mt-1">{formatCurrency ? formatCurrency(totals.deposits) : `$${totals.deposits.toLocaleString()}`}</p></div>
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4"><p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Withdrawals</p><p className="text-2xl font-mono font-black text-red-600 mt-1">{formatCurrency ? formatCurrency(totals.withdrawals) : `$${totals.withdrawals.toLocaleString()}`}</p></div>
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4"><p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Net Balance</p><p className="text-2xl font-mono font-black text-slate-900 mt-1">{formatCurrency ? formatCurrency(totals.net) : `$${totals.net.toLocaleString()}`}</p></div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 mb-6">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><input type="text" value={searchQuery} onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }} placeholder="Search by reference, method, or account..." className="w-full pl-10 pr-4 py-2.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:border-[#E61C3F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all" /></div>
            <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setCurrentPage(1); }} className="px-4 py-2.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:border-[#E61C3F] outline-none transition-all"><option value="all">All Statuses</option><option value="Completed">Completed</option><option value="Pending">Pending</option><option value="Under Review">Under Review</option><option value="Failed">Failed</option><option value="Rejected">Rejected</option></select>
            <select value={typeFilter} onChange={e => { setTypeFilter(e.target.value); setCurrentPage(1); }} className="px-4 py-2.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:border-[#E61C3F] outline-none transition-all"><option value="all">All Types</option><option value="Deposit">Deposits</option><option value="Withdrawal">Withdrawals</option></select>
            <select value={methodFilter} onChange={e => { setMethodFilter(e.target.value); setCurrentPage(1); }} className="px-4 py-2.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:border-[#E61C3F] outline-none transition-all"><option value="all">All Methods</option><option value="card">Card</option><option value="bank">Bank Transfer</option><option value="crypto">Crypto</option><option value="ewallet">E-Wallet</option></select>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr className="bg-slate-50 border-b border-slate-200">
                <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider"><button onClick={() => handleSort('date')} className="flex items-center gap-1 hover:text-slate-700">Date <ArrowUpDown className="w-3 h-3" /></button></th>
                <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Type</th>
                <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Method</th>
                <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider"><button onClick={() => handleSort('amount')} className="flex items-center gap-1 hover:text-slate-700">Amount <ArrowUpDown className="w-3 h-3" /></button></th>
                <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Account</th>
                <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider"><button onClick={() => handleSort('status')} className="flex items-center gap-1 hover:text-slate-700">Status <ArrowUpDown className="w-3 h-3" /></button></th>
                <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Reference</th>
              </tr></thead>
              <tbody>
                {paginated.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-12 text-slate-400 font-medium">No transactions found matching your filters.</td></tr>
                ) : (
                  paginated.map(record => {
                    const statusCfg = STATUS_CONFIG[record.status] || { color: 'text-amber-700', bg: 'bg-amber-100' };
                    return (
                      <tr key={record.id} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                        <td className="px-4 py-3 text-sm font-medium text-slate-700"><div className="flex items-center gap-2"><Calendar className="w-3.5 h-3.5 text-slate-400" />{new Date(record.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</div></td>
                        <td className="px-4 py-3"><span className={`text-xs font-bold px-2 py-1 rounded-full ${record.type === 'Deposit' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{record.type}</span></td>
                        <td className="px-4 py-3"><div className="flex items-center gap-2 text-sm font-medium text-slate-700"><span className="text-slate-400">{METHOD_ICONS[record.methodType]}</span>{record.method}</div></td>
                        <td className="px-4 py-3"><span className={`font-mono font-bold text-sm ${record.type === 'Deposit' ? 'text-emerald-600' : 'text-red-600'}`}>{record.type === 'Deposit' ? '+' : '-'}{formatCurrency ? formatCurrency(record.amount) : `$${record.amount.toLocaleString()}`}</span></td>
                        <td className="px-4 py-3 text-sm font-mono text-slate-600">#{record.account}</td>
                        <td className="px-4 py-3"><span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${statusCfg.bg} ${statusCfg.color}`}>{record.status}</span></td>
                        <td className="px-4 py-3"><span className="text-xs font-mono text-slate-500">{record.reference}</span></td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50/50">
              <p className="text-xs text-slate-500 font-medium">Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length}</p>
              <div className="flex items-center gap-2">
                <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-2 rounded-lg hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"><ChevronLeft className="w-4 h-4 text-slate-600" /></button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                  <button key={page} onClick={() => setCurrentPage(page)} className={`w-8 h-8 rounded-lg text-xs font-bold transition-colors ${currentPage === page ? 'bg-[#E61C3F] text-white' : 'text-slate-600 hover:bg-slate-200'}`}>{page}</button>
                ))}
                <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="p-2 rounded-lg hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"><ChevronRight className="w-4 h-4 text-slate-600" /></button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}