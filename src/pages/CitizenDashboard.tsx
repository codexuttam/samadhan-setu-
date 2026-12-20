import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Complaint } from '../data/mockData';
import OfficialReceiptModal from '../components/OfficialReceiptModal';
import { tSubcategory, tStatus, tPriority } from '../i18n/translations';
import {
  Search,
  ArrowUpDown,
  Eye,
  Plus,
  Download,
  AlertTriangle,
  Clock,
  CheckCircle2,
  ListFilter,
  RefreshCw,
  Printer,
  FileEdit,
} from 'lucide-react';

interface CitizenDashboardProps {
  complaints: Complaint[];
  setPage: (page: string) => void;
  setSelectedTrackedId: (id: string) => void;
  setTrackingInput: (id: string) => void;
  language?: 'en' | 'hi';
}

export default function CitizenDashboard({
  complaints,
  setPage,
  setSelectedTrackedId,
  setTrackingInput,
  language = 'en',
}: CitizenDashboardProps) {
  const isHi = language === 'hi';
  const [filterStatus, setFilterStatus] = useState<'All' | 'Submitted' | 'In Progress' | 'Escalated' | 'Resolved' | 'Closed'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'sla_urgent' | 'priority'>('newest');
  const [receiptComplaint, setReceiptComplaint] = useState<Complaint | null>(null);
  const [savedDraftTitle, setSavedDraftTitle] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('samadhan_setu_complaint_draft_v1');
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (draft && (draft.title || draft.description || draft.address || draft.categoryId)) {
        setSavedDraftTitle(draft.title || (isHi ? 'अधूरी नागरिक शिकायत' : 'Unfinished civic grievance'));
      }
    } catch {
      // Ignore malformed draft
    }
  }, [isHi]);

  const greetingText = (() => {
    const hour = new Date().getHours();
    if (isHi) {
      if (hour < 12) return 'शुभ प्रभात, उत्तमराज।';
      if (hour < 17) return 'नमस्ते, उत्तमराज।';
      return 'शुभ संध्या, उत्तमराज।';
    }
    if (hour < 12) return 'Good morning, Uttamraj.';
    if (hour < 17) return 'Good afternoon, Uttamraj.';
    return 'Good evening, Uttamraj.';
  })();

  // Filter complaints by citizen 'cit_uttam' (the currently logged in demo citizen)
  const myComplaints = complaints.filter(c => c.citizenId === 'cit_uttam');

  // Compute stats
  const totalCount = myComplaints.length;
  const pendingCount = myComplaints.filter(c => c.status === 'Submitted').length;
  const progressCount = myComplaints.filter(c => c.status === 'In Progress').length;
  const resolvedCount = myComplaints.filter(c => c.status === 'Resolved' || c.status === 'Closed').length;

  const priorityRank: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };

  // Filter, Search & Sort Logic
  const filteredComplaints = myComplaints
    .filter(c => {
      const matchesFilter = filterStatus === 'All' || c.status === filterStatus;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        c.id.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.subcategory.toLowerCase().includes(q) ||
        tSubcategory(c.subcategory, 'hi').toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'priority') {
        return (priorityRank[b.priority] || 0) - (priorityRank[a.priority] || 0);
      }
      if (sortBy === 'sla_urgent') {
        const aDone = a.status === 'Resolved' || a.status === 'Closed' ? 1 : 0;
        const bDone = b.status === 'Resolved' || b.status === 'Closed' ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return new Date(a.slaDeadline).getTime() - new Date(b.slaDeadline).getTime();
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const handleViewDetails = (id: string) => {
    setTrackingInput(id);
    setSelectedTrackedId(id);
    setPage('track');
  };

  const handleExportCsv = () => {
    if (filteredComplaints.length === 0) {
      toast(isHi ? 'निर्यात के लिए कोई शिकायत उपलब्ध नहीं है।' : 'No matching complaints to export.');
      return;
    }

    const escapeCsvCell = (value: string) => {
      const str = String(value ?? '');
      const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${formulaSafe.replace(/"/g, '""')}"`;
    };

    const headers = isHi
      ? ['शिकायत आईडी', 'शीर्षक', 'श्रेणी', 'पता', 'प्राथमिकता', 'स्थिति', 'दर्ज तिथि', 'SLA समय-सीमा']
      : ['Complaint ID', 'Title', 'Subcategory', 'Address', 'Priority', 'Status', 'Created At', 'SLA Deadline'];

    const rows = filteredComplaints.map((c) => [
      c.id,
      c.title,
      tSubcategory(c.subcategory, language),
      `${c.address}, ${c.city} - ${c.pincode}`,
      c.priority.toUpperCase(),
      tStatus(c.status, language),
      new Date(c.createdAt).toLocaleString(isHi ? 'hi-IN' : 'en-IN'),
      new Date(c.slaDeadline).toLocaleString(isHi ? 'hi-IN' : 'en-IN'),
    ]);

    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'samadhan-setu-my-complaints.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(isHi ? '✓ CSV फ़ाइल डाउनलोड हो गई!' : '✓ Exported complaints CSV!');
  };

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'Submitted':
        return 'text-amber-600 font-bold';
      case 'In Progress':
        return 'text-blue-600 font-bold';
      case 'Escalated':
        return 'text-red-600 font-bold';
      case 'Resolved':
        return 'text-emerald-600 font-bold';
      case 'Closed':
        return 'text-slate-500 font-bold';
      default:
        return 'text-slate-600';
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      
      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B2D]">
            {greetingText}
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B]">
            {isHi
              ? 'यहाँ आपकी दर्ज की गई नागरिक शिकायतों की वर्तमान कार्य-स्थिति दी गई है।'
              : 'Here is the operational status of your filed community reports.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 bg-white hover:bg-slate-50 text-[#0F1B2D] border border-[#E5E7EB] px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all shadow-xs"
          >
            <Download className="w-4 h-4 text-[#F4511E]" /> {isHi ? 'CSV डाउनलोड करें' : 'Export CSV'}
          </button>
          <button
            onClick={() => setPage('raise')}
            className="flex items-center gap-1.5 bg-[#F4511E] hover:bg-[#FF6A2A] text-white px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all shadow-xs"
          >
            <Plus className="w-4 h-4" /> {isHi ? 'नई शिकायत दर्ज करें' : 'Raise New Complaint'}
          </button>
        </div>
      </div>

      {/* Saved Unfinished Draft Banner */}
      {savedDraftTitle && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-blue-950">
            <FileEdit className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              {isHi ? 'अधूरा ड्राफ़्ट सहेजा गया है:' : 'Saved unfinished draft:'}{' '}
              <strong className="font-extrabold">{savedDraftTitle}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPage('raise')}
              className="bg-[#0F1B2D] hover:bg-slate-800 text-white px-3.5 py-1.5 rounded-lg font-bold text-[11px]"
            >
              {isHi ? 'ड्राफ़्ट पूरा करें →' : 'Resume Draft →'}
            </button>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem('samadhan_setu_complaint_draft_v1');
                setSavedDraftTitle(null);
                toast(isHi ? 'ड्राफ़्ट हटाया गया।' : 'Draft discarded.');
              }}
              className="text-slate-500 hover:text-red-600 font-bold text-[11px] px-2 py-1"
            >
              {isHi ? 'हटाएँ' : 'Discard'}
            </button>
          </div>
        </div>
      )}

      {/* Overview Statistics Cards Grid (Click to Quick-Filter) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Stat 1 */}
        <button
          type="button"
          onClick={() => setFilterStatus('All')}
          className={`text-left bg-white border rounded-xl p-5 shadow-xs flex items-center justify-between transition-all hover:border-[#0F1B2D] ${
            filterStatus === 'All' ? 'border-[#0F1B2D] ring-1 ring-[#0F1B2D]/20' : 'border-[#E5E7EB]'
          }`}
        >
          <div>
            <p className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-wider">
              {isHi ? 'कुल दर्ज' : 'Total Filed'}
            </p>
            <p className="text-2xl font-extrabold font-mono text-[#0F1B2D] tabular-nums mt-1">{totalCount}</p>
          </div>
          <div className="p-3 bg-slate-50 text-[#0F1B2D] rounded-lg border border-slate-100">
            <ListFilter className="w-5 h-5" />
          </div>
        </button>

        {/* Stat 2 */}
        <button
          type="button"
          onClick={() => setFilterStatus('Submitted')}
          className={`text-left bg-white border rounded-xl p-5 shadow-xs flex items-center justify-between transition-all hover:border-amber-400 ${
            filterStatus === 'Submitted' ? 'border-amber-500 ring-1 ring-amber-500/20' : 'border-[#E5E7EB]'
          }`}
        >
          <div>
            <p className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-wider">
              {isHi ? 'लंबित रूटिंग' : 'Pending Routing'}
            </p>
            <p className="text-2xl font-extrabold font-mono text-amber-500 tabular-nums mt-1">{pendingCount}</p>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-lg border border-amber-100">
            <Clock className="w-5 h-5" />
          </div>
        </button>

        {/* Stat 3 */}
        <button
          type="button"
          onClick={() => setFilterStatus('In Progress')}
          className={`text-left bg-white border rounded-xl p-5 shadow-xs flex items-center justify-between transition-all hover:border-blue-400 ${
            filterStatus === 'In Progress' ? 'border-blue-500 ring-1 ring-blue-500/20' : 'border-[#E5E7EB]'
          }`}
        >
          <div>
            <p className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-wider">
              {isHi ? 'कार्य प्रगति पर' : 'In Investigation'}
            </p>
            <p className="text-2xl font-extrabold font-mono text-blue-500 tabular-nums mt-1">{progressCount}</p>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-lg border border-blue-100">
            <RefreshCw className="w-5 h-5" />
          </div>
        </button>

        {/* Stat 4 */}
        <button
          type="button"
          onClick={() => setFilterStatus('Resolved')}
          className={`text-left bg-white border rounded-xl p-5 shadow-xs flex items-center justify-between transition-all hover:border-emerald-400 ${
            filterStatus === 'Resolved' ? 'border-emerald-500 ring-1 ring-emerald-500/20' : 'border-[#E5E7EB]'
          }`}
        >
          <div>
            <p className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-wider">
              {isHi ? 'कार्रवाई पूर्ण' : 'Action Completed'}
            </p>
            <p className="text-2xl font-extrabold font-mono text-emerald-500 tabular-nums mt-1">{resolvedCount}</p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-lg border border-emerald-100">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* Main Table section */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden shadow-xs">
        
        {/* Table Filters & Search */}
        <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          {/* Segmented active filters (Interative Buttons allowed) */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg self-start">
            {(['All', 'Submitted', 'In Progress', 'Escalated', 'Resolved', 'Closed'] as const).map((status) => {
              const isActive = filterStatus === status;
              const filterLabel =
                status === 'All'
                  ? isHi ? 'सभी' : 'All'
                  : status === 'Submitted'
                  ? isHi ? 'लंबित' : 'Pending'
                  : tStatus(status, language);
              return (
                <button
                  key={status}
                  onClick={() => setFilterStatus(status)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-white text-[#0F1B2D] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {filterLabel}
                </button>
              );
            })}
          </div>

          {/* Search & Sort box */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto text-xs">
            <div className="relative flex items-center">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'newest' | 'sla_urgent' | 'priority')}
                aria-label={isHi ? 'क्रमबद्ध करें' : 'Sort complaints'}
                className="pl-8 pr-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#F4511E] text-[#0F172A] font-semibold"
              >
                <option value="newest">{isHi ? 'नवीनतम पहले' : 'Newest First'}</option>
                <option value="sla_urgent">{isHi ? 'SLA समय-सीमा पहले' : 'SLA Deadline Soonest'}</option>
                <option value="priority">{isHi ? 'उच्च प्राथमिकता पहले' : 'Highest Priority'}</option>
              </select>
            </div>
            <div className="relative w-full sm:w-60">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isHi ? 'आईडी, विषय या पता से खोजें...' : 'Search by ID, keyword, address...'}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#F4511E] text-[#0F172A]"
              />
            </div>
          </div>
        </div>

        {/* Complaints Data Grid */}
        <div className="overflow-x-auto">
          {filteredComplaints.length === 0 ? (
            <div className="p-16 text-center space-y-3">
              <div className="p-3 bg-slate-50 text-slate-400 rounded-full inline-block border border-slate-100">
                <AlertTriangle className="w-8 h-8 mx-auto" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#0F1B2D]">
                  {isHi ? 'कोई शिकायत नहीं मिली' : 'No complaints found'}
                </p>
                <p className="text-xs text-[#64748B]">
                  {isHi
                    ? 'कृपया स्थिति फ़िल्टर बदलें या कोई दूसरा खोज शब्द दर्ज करें।'
                    : 'Try updating your status filters or inputting a different search keyword.'}
                </p>
              </div>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                  <th className="py-3 px-5">{isHi ? 'शिकायत आईडी' : 'Complaint ID'}</th>
                  <th className="py-3 px-5">{isHi ? 'समस्या विवरण' : 'Issue Details'}</th>
                  <th className="py-3 px-5">{isHi ? 'स्थान' : 'Location'}</th>
                  <th className="py-3 px-5">{isHi ? 'दर्ज तिथि' : 'Date Filed'}</th>
                  <th className="py-3 px-5">{isHi ? 'स्थिति' : 'Status'}</th>
                  <th className="py-3 px-5 text-right">{isHi ? 'कार्रवाई' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredComplaints.map((complaint) => (
                  <tr key={complaint.id} className="hover:bg-slate-50/50 transition-colors">
                    
                    {/* Complaint ID */}
                    <td className="py-4 px-5 font-mono font-bold text-[#0F1B2D] tracking-wider">
                      {complaint.id}
                    </td>

                    {/* Issue Subcategory & Title */}
                    <td className="py-4 px-5 max-w-xs">
                      <div className="space-y-1">
                        <p className="font-semibold text-[#0F172A] truncate">{complaint.title}</p>
                        <p className="text-[10px] text-slate-400 font-medium">
                          {isHi ? 'श्रेणी:' : 'Category:'} {tSubcategory(complaint.subcategory, language)}
                        </p>
                      </div>
                    </td>

                    {/* Location Address */}
                    <td className="py-4 px-5">
                      <div className="space-y-0.5">
                        <p className="font-medium text-[#475569] truncate max-w-[180px]">{complaint.address}</p>
                        <p className="text-[10px] text-slate-400 font-medium">
                          {complaint.city || (isHi ? 'द्वारका, दिल्ली' : 'Dwarka, Delhi')}
                        </p>
                      </div>
                    </td>

                    {/* Submission Date & SLA Indicator */}
                    <td className="py-4 px-5 font-mono text-[#64748B] tabular-nums">
                      <div>
                        {new Date(complaint.createdAt).toLocaleDateString(isHi ? 'hi-IN' : undefined, {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                      {(() => {
                        const isActive = complaint.status !== 'Resolved' && complaint.status !== 'Closed';
                        if (!isActive) return null;
                        const diffMs = new Date(complaint.slaDeadline).getTime() - Date.now();
                        const hrs = Math.max(1, Math.ceil(Math.abs(diffMs) / 3600_000));
                        const overdue = complaint.slaBreached || diffMs < 0;
                        return (
                          <span
                            className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-sans font-bold ${
                              overdue
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : hrs <= 12
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {overdue
                              ? isHi ? `SLA ${hrs}घं पार` : `Overdue ${hrs}h`
                              : isHi ? `SLA: ${hrs}घं शेष` : `${hrs}h left`}
                          </span>
                        );
                      })()}
                    </td>

                    {/* Status & Priority badge */}
                    <td className="py-4 px-5 font-semibold">
                      <div className="space-y-1">
                        <span className={getStatusStyle(complaint.status)}>
                          {tStatus(complaint.status, language)}
                        </span>
                        <span className="block text-[9px] font-mono uppercase text-slate-400">
                          {tPriority(complaint.priority, language)}
                        </span>
                      </div>
                    </td>

                    {/* Actions button */}
                    <td className="py-4 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setReceiptComplaint(complaint)}
                          title={isHi ? 'आधिकारिक रसीद देखें और प्रिंट करें' : 'View & print official receipt'}
                          className="inline-flex items-center justify-center bg-white border border-[#E5E7EB] hover:bg-slate-50 p-1.5 rounded-lg text-slate-600 hover:text-[#0F1B2D] transition-all"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleViewDetails(complaint.id)}
                          className="inline-flex items-center gap-1.5 bg-white border border-[#E5E7EB] hover:bg-[#0F1B2D] hover:text-white hover:border-[#0F1B2D] px-3 py-1.5 rounded-lg text-[11px] font-bold text-[#0F172A] transition-all"
                        >
                          <Eye className="w-3.5 h-3.5" /> {isHi ? 'विवरण देखें' : 'View Details'}
                        </button>
                      </div>
                    </td>

                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

      </div>

      {receiptComplaint && (
        <OfficialReceiptModal
          complaint={receiptComplaint}
          onClose={() => setReceiptComplaint(null)}
          language={language}
        />
      )}

    </div>
  );
}
