import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import toast from 'react-hot-toast';
import ChartCard from '../components/ChartCard';
import AdminGovernancePanel from '../components/admin/AdminGovernancePanel';
import { apiRequest, type AuthorityProfile } from '../lib/api';

const InteractiveMap = lazy(() => import('../components/InteractiveMap'));
import {
  Complaint,
  DEPARTMENTS,
  OFFICERS,
  WARDS,
  CATEGORIES,
  ComplaintUpdate,
  computeSLADeadline,
} from '../data/mockData';
import { tCategoryName, tDepartment, tWard, tPriority, tStatus } from '../i18n/translations';
import {
  TrendingUp,
  AlertOctagon,
  Clock,
  CheckCircle2,
  Filter,
  Eye,
  UserCheck,
  AlertTriangle,
  FileText,
  BarChart4,
  Briefcase,
  Users,
  Settings,
  X,
  Send,
  Megaphone,
  Radio,
  Smartphone,
  MessageSquare,
  MapPin,
  Award,
  Download,
  ThumbsUp,
  Search,
} from 'lucide-react';

interface AdminDashboardProps {
  complaints: Complaint[];
  updates: ComplaintUpdate[];
  onUpdateComplaint: (updated: Complaint) => void;
  onAddUpdateLog: (log: ComplaintUpdate) => void;
  setPage: (page: string) => void;
  setSelectedTrackedId: (id: string) => void;
  setTrackingInput: (id: string) => void;
  authUser?: AuthorityProfile | null;
  language?: 'en' | 'hi';
}

export default function AdminDashboard({
  complaints,
  updates,
  onUpdateComplaint,
  onAddUpdateLog,
  setPage,
  setSelectedTrackedId,
  setTrackingInput,
  authUser,
  language = 'en',
}: AdminDashboardProps) {
  const isHi = language === 'hi';
  // Navigation subtabs inside admin
  const [activeTab, setActiveTab] = useState<'overview' | 'complaints' | 'escalated' | 'broadcast' | 'scorecard' | 'governance'>('overview');
  const [heatmapWardId, setHeatmapWardId] = useState('');
  const [liveDashboardMetrics, setLiveDashboardMetrics] = useState<{
    totalComplaints: number;
    pending: number;
    inProgress: number;
    resolved: number;
    closed: number;
    slaBreached: number;
  } | null>(null);

  const fetchLiveMetrics = useCallback(() => {
    if (!authUser) {
      setLiveDashboardMetrics(null);
      return;
    }
    apiRequest<{
      metrics: {
        totalComplaints: number;
        pending: number;
        inProgress: number;
        resolved: number;
        closed: number;
        slaBreached: number;
      };
    }>('/api/authority/dashboard')
      .then((res) => {
        if (res?.metrics && res.metrics.totalComplaints > 0) {
          setLiveDashboardMetrics(res.metrics);
        }
      })
      .catch(() => {
        setLiveDashboardMetrics(null);
      });
  }, [authUser]);

  useEffect(() => {
    fetchLiveMetrics();
  }, [fetchLiveMetrics]);

  // Broadcast state
  const [broadcastWardId, setBroadcastWardId] = useState('');
  const [broadcastCategoryId, setBroadcastCategoryId] = useState('');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastIncludeResolved, setBroadcastIncludeResolved] = useState(false);
  const [isSendingBroadcast, setIsSendingBroadcast] = useState(false);

  // Live SSE stream state
  const [isLiveSseConnected, setIsLiveSseConnected] = useState(false);
  const [liveEvents, setLiveEvents] = useState<Array<{ text: string; time: string }>>([
    {
      text: isHi
        ? 'SLA इंजन वर्कर सक्रिय: दिल्ली के 50 वार्डों की निगरानी जारी'
        : 'SLA Engine Worker active: Monitoring 50 wards across Delhi',
      time: isHi ? 'सक्रिय' : 'Active',
    },
  ]);

  // Keep initial default SSE feed line synchronized with active language
  useEffect(() => {
    setLiveEvents((prev) => {
      if (prev.length === 1 && (prev[0].time === 'Active' || prev[0].time === 'सक्रिय')) {
        return [
          {
            text: isHi
              ? 'SLA इंजन वर्कर सक्रिय: दिल्ली के 50 वार्डों की निगरानी जारी'
              : 'SLA Engine Worker active: Monitoring 50 wards across Delhi',
            time: isHi ? 'सक्रिय' : 'Active',
          },
        ];
      }
      return prev;
    });
  }, [isHi]);

  useEffect(() => {
    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource('/api/events');
      eventSource.onopen = () => setIsLiveSseConnected(true);
      eventSource.onmessage = (e) => {
        try {
          const parsed = JSON.parse(e.data);
          const displayMsg =
            parsed.message ||
            (parsed.type && parsed.payload?.publicReference
              ? `${parsed.type.replace(/_/g, ' ')}: ${parsed.payload.publicReference}`
              : '');
          if (displayMsg) {
            setLiveEvents((prev) => [
              { text: displayMsg, time: new Date().toLocaleTimeString() },
              ...prev.slice(0, 4),
            ]);
          }
          if (parsed.type && parsed.type !== 'CONNECTED') {
            fetchLiveMetrics();
          }
        } catch {}
      };
      eventSource.onerror = () => setIsLiveSseConnected(false);
    } catch {
      setIsLiveSseConnected(false);
    }
    return () => {
      eventSource?.close();
    };
  }, [fetchLiveMetrics]);

  const [sentBroadcasts, setSentBroadcasts] = useState<Array<{
    id: string;
    title: string;
    message: string;
    wardName: string;
    categoryName: string;
    recipientsCount: number;
    sentAt: string;
    deliveryStatus: 'ACCEPTED' | 'DELIVERED' | 'READ';
  }>>([
    {
      id: 'bcast_demo_1',
      title: 'Dwarka Sector 6 Water Supply Restoration',
      message: 'Repair work on the DJB mainline in Ward 42 is finished. Normal pressure will resume by 6:00 PM.',
      wardName: 'Ward 42 - Dwarka A',
      categoryName: 'Water Supply',
      recipientsCount: 28,
      sentAt: 'Today, 2:15 PM',
      deliveryStatus: 'DELIVERED',
    },
    {
      id: 'bcast_demo_2',
      title: 'Power Grid Maintenance Notice',
      message: 'Scheduled feeder upgrade in Sector 10 from 3 PM to 5 PM today. Thank you for your patience.',
      wardName: 'Ward 43 - Dwarka B',
      categoryName: 'Electricity & Lighting',
      recipientsCount: 42,
      sentAt: 'Yesterday, 11:30 AM',
      deliveryStatus: 'READ',
    },
  ]);

  // Filters for complaints list
  const [directorySearch, setDirectorySearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterWard, setFilterWard] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterSlaOverdueOnly, setFilterSlaOverdueOnly] = useState(false);
  const [filterEscalationReason, setFilterEscalationReason] = useState('');

  // Selected complaint for administrative action overlay
  const [selectedAdminId, setSelectedAdminId] = useState<string | null>(null);
  const [assignDeptId, setAssignDeptId] = useState('');
  const [assignOfficerId, setAssignOfficerId] = useState('');
  const [overridePriority, setOverridePriority] = useState<'low' | 'medium' | 'high' | 'critical' | ''>('');
  const [internalNote, setInternalNote] = useState('');

  useEffect(() => {
    if (!selectedAdminId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedAdminId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedAdminId]);

  // Compute metrics (prefer live authenticated DB counters when populated)
  const localTotalComplaints = complaints.length;
  const localPendingCount = complaints.filter((c) => c.status === 'Submitted').length;
  const localInProgressCount = complaints.filter((c) => c.status === 'In Progress').length;
  const localResolvedCount = complaints.filter((c) => c.status === 'Resolved' || c.status === 'Closed').length;

  // Rule-based SLA Breached calculation:
  // Breach is true if status is not resolved/closed AND current time is past SLA deadline,
  // or if resolved/closed and resolvedAt was past deadline.
  const localSlaBreachedCount = complaints.filter((c) => {
    const now = Date.now();
    const deadline = new Date(c.slaDeadline).getTime();
    if (c.status !== 'Resolved' && c.status !== 'Closed') {
      return c.slaBreached || now > deadline;
    }
    if (c.resolutionProof) {
      return new Date(c.resolutionProof.resolvedAt).getTime() > deadline;
    }
    return false;
  }).length;

  const totalComplaints = liveDashboardMetrics ? liveDashboardMetrics.totalComplaints : localTotalComplaints;
  const pendingCount = liveDashboardMetrics ? liveDashboardMetrics.pending : localPendingCount;
  const inProgressCount = liveDashboardMetrics ? liveDashboardMetrics.inProgress : localInProgressCount;
  const resolvedCount = liveDashboardMetrics
    ? liveDashboardMetrics.resolved + liveDashboardMetrics.closed
    : localResolvedCount;
  const slaBreachedCount = liveDashboardMetrics ? liveDashboardMetrics.slaBreached : localSlaBreachedCount;

  // Chart Data preparation
  const categoryCounts = CATEGORIES.map((cat) => {
    const count = complaints.filter((c) => c.categoryId === cat.id).length;
    let color = '#2563EB'; // default
    if (cat.id === 'roads_potholes') color = '#F4511E';
    else if (cat.id === 'street_lights') color = '#F59E0B';
    else if (cat.id === 'water_drainage') color = '#3B82F6';
    else if (cat.id === 'garbage_sanitation') color = '#10B981';
    else if (cat.id === 'public_safety') color = '#EF4444';
    return { label: tCategoryName(cat.id, language, cat.name), value: count, color };
  });

  const wardCounts = WARDS.map((w) => {
    const count = complaints.filter((c) => c.wardId === w.id).length;
    return { label: tWard(w.id, language, w.name), value: count, color: '#3B82F6' };
  });

  // Dynamic chronological complaint trend (last 6 date buckets)
  const trendData = (() => {
    const byDay = new Map<string, { label: string; value: number; ts: number }>();
    for (const c of complaints) {
      const dt = new Date(c.createdAt);
      if (Number.isNaN(dt.getTime())) continue;
      const key = dt.toISOString().slice(0, 10);
      const existing = byDay.get(key);
      if (existing) {
        existing.value += 1;
      } else {
        byDay.set(key, {
          label: dt.toLocaleDateString(isHi ? 'hi-IN' : 'en-IN', { day: '2-digit', month: 'short' }),
          value: 1,
          ts: new Date(key).getTime(),
        });
      }
    }
    return Array.from(byDay.values())
      .sort((a, b) => a.ts - b.ts)
      .slice(-6)
      .map(({ label, value }) => ({ label, value }));
  })();

  // Filter logic
  const hasDirectoryFilters = Boolean(
    directorySearch.trim() || filterCategory || filterWard || filterStatus || filterPriority || filterSlaOverdueOnly,
  );

  const filteredComplaints = complaints.filter((c) => {
    const q = directorySearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      c.id.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(q) ||
      c.citizenName.toLowerCase().includes(q) ||
      c.address.toLowerCase().includes(q);
    const matchCat = !filterCategory || c.categoryId === filterCategory;
    const matchWard = !filterWard || c.wardId === filterWard;
    const matchStatus = !filterStatus || c.status === filterStatus;
    const matchPriority = !filterPriority || c.priority === filterPriority;
    const isOverdue =
      c.slaBreached ||
      (Date.now() > new Date(c.slaDeadline).getTime() && c.status !== 'Resolved' && c.status !== 'Closed');
    const matchOverdue = !filterSlaOverdueOnly || isOverdue;
    return matchSearch && matchCat && matchWard && matchStatus && matchPriority && matchOverdue;
  });

  const handleExportFilteredComplaintsCsv = () => {
    if (filteredComplaints.length === 0) {
      toast(isHi ? 'निर्यात के लिए कोई शिकायत नहीं मिली।' : 'No matching complaints to export.');
      return;
    }
    const escapeCell = (v: string | number) => {
      const str = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const headers = isHi
      ? ['टिकट आईडी', 'शीर्षक', 'नागरिक', 'वार्ड', 'विभाग', 'प्राथमिकता', 'स्थिति', 'दर्ज तिथि', 'SLA समय-सीमा']
      : ['Ticket ID', 'Title', 'Citizen', 'Ward', 'Department', 'Priority', 'Status', 'Created At', 'SLA Deadline'];
    const rows = filteredComplaints.map((c) => [
      c.id,
      c.title,
      c.citizenName,
      tWard(c.wardId, language, WARDS.find((w) => w.id === c.wardId)?.name || c.wardId),
      tDepartment(c.departmentId, language, DEPARTMENTS.find((d) => d.id === c.departmentId)?.name || c.departmentId),
      tPriority(c.priority, language),
      tStatus(c.status, language),
      new Date(c.createdAt).toLocaleString(isHi ? 'hi-IN' : 'en-IN'),
      new Date(c.slaDeadline).toLocaleString(isHi ? 'hi-IN' : 'en-IN'),
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `samadhan_setu_complaints_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(
      isHi
        ? `📊 ${filteredComplaints.length} शिकायतें CSV में निर्यात की गईं!`
        : `📊 Exported ${filteredComplaints.length} filtered complaint(s) to CSV!`,
    );
  };

  const handleApplyAdminActions = (e: React.FormEvent, complaint: Complaint) => {
    e.preventDefault();

    let updated: Complaint = { ...complaint };
    let logsAdded: ComplaintUpdate[] = [];

    // Department Change
    if (assignDeptId && assignDeptId !== complaint.departmentId) {
      updated.departmentId = assignDeptId;
      const deptName = DEPARTMENTS.find((d) => d.id === assignDeptId)?.name || 'New Dept';
      logsAdded.push({
        id: `up_dept_${Date.now()}`,
        complaintId: complaint.id,
        title: 'Department Reallocated',
        description: `Admins updated routed bureau of the complaint to: "${deptName}".`,
        timestamp: new Date().toISOString(),
        authorName: 'System Admin',
        authorRole: 'super_admin',
        isInternal: true,
      });
    }

    // Officer Allocation
    if (assignOfficerId && assignOfficerId !== complaint.assignedOfficerId) {
      updated.assignedOfficerId = assignOfficerId;
      updated.status = 'Assigned'; // advance status
      const offName = OFFICERS.find((o) => o.id === assignOfficerId)?.name || 'New Officer';
      logsAdded.push({
        id: `up_off_${Date.now()}`,
        complaintId: complaint.id,
        title: 'Field Officer Assigned',
        description: `Admins designated field engineer "${offName}" to investigate and repair the issue.`,
        timestamp: new Date().toISOString(),
        authorName: 'System Admin',
        authorRole: 'super_admin',
      });
    }

    // Priority Change Override
    if (overridePriority && overridePriority !== complaint.priority) {
      updated.priority = overridePriority;
      // Recompute SLA Deadline
      updated.slaDeadline = computeSLADeadline(complaint.createdAt, overridePriority);
      logsAdded.push({
        id: `up_pri_${Date.now()}`,
        complaintId: complaint.id,
        title: 'Priority Tier Overridden',
        description: `Admins overrode grievance priority to: "${overridePriority.toUpperCase()}". SLA target recomputed.`,
        timestamp: new Date().toISOString(),
        authorName: 'System Admin',
        authorRole: 'super_admin',
      });
    }

    // Internal Note
    if (internalNote.trim()) {
      logsAdded.push({
        id: `up_note_${Date.now()}`,
        complaintId: complaint.id,
        title: 'Internal Audit Log Note',
        description: `Admin Note: "${internalNote}"`,
        timestamp: new Date().toISOString(),
        authorName: 'System Admin',
        authorRole: 'super_admin',
        isInternal: true,
      });
    }

    if (logsAdded.length > 0) {
      updated.updatedAt = new Date().toISOString();
      onUpdateComplaint(updated);
      logsAdded.forEach((log) => onAddUpdateLog(log));
      toast(
        isHi
          ? `⚙️ शिकायत ${complaint.id} के लिए प्रशासनिक बदलाव सफलतापूर्वक सहेजे गए!`
          : `⚙️ Administrative overrides successfully committed for complaint ${complaint.id}!`,
      );
    }

    // Reset overlay
    setSelectedAdminId(null);
    setAssignDeptId('');
    setAssignOfficerId('');
    setOverridePriority('');
    setInternalNote('');
  };

  const broadcastMatchingComplaints = complaints.filter((c) => {
    if (!broadcastIncludeResolved && (c.status === 'Resolved' || c.status === 'Closed')) return false;
    if (broadcastWardId && c.wardId !== broadcastWardId) return false;
    if (broadcastCategoryId && c.categoryId !== broadcastCategoryId) return false;
    return true;
  });

  const estimatedBroadcastRecipients = new Set(
    broadcastMatchingComplaints.map((c) => c.citizenPhone || c.id)
  ).size;

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) {
      toast(isHi ? 'कृपया शीर्षक और घोषणा संदेश दोनों दर्ज करें।' : 'Please enter both title and announcement message.');
      return;
    }
    if (broadcastMatchingComplaints.length === 0) {
      toast(isHi ? 'चयनित वार्ड या श्रेणी में कोई शिकायत नहीं मिली।' : 'No complaints match the selected ward/category criteria.');
      return;
    }

    setIsSendingBroadcast(true);

    try {
      await fetch('/api/authority/broadcasts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: broadcastTitle.trim(),
          message: broadcastMessage.trim(),
          wardId: broadcastWardId || undefined,
          categoryId: broadcastCategoryId || undefined,
          includeResolved: broadcastIncludeResolved,
        }),
      });

      const wardObj = WARDS.find((w) => w.id === broadcastWardId);
      const catObj = CATEGORIES.find((c) => c.id === broadcastCategoryId);

      setSentBroadcasts((prev) => [
        {
          id: `bcast_${Date.now()}`,
          title: broadcastTitle.trim(),
          message: broadcastMessage.trim(),
          wardName: wardObj ? tWard(wardObj.id, language, wardObj.name) : (isHi ? 'सभी वार्ड (द्वारका)' : 'All Wards (Dwarka Sub-City)'),
          categoryName: catObj ? tCategoryName(catObj.id, language, catObj.name) : (isHi ? 'सभी श्रेणियाँ' : 'All Issue Categories'),
          recipientsCount: estimatedBroadcastRecipients,
          sentAt: isHi ? 'अभी-अभी' : 'Just now',
          deliveryStatus: 'ACCEPTED',
        },
        ...prev,
      ]);

      toast(
        isHi
          ? `📢 ${wardObj ? tWard(wardObj.id, 'hi', wardObj.name) : 'द्वारका'} के ${estimatedBroadcastRecipients} नागरिकों को WhatsApp प्रसारण भेजा गया!`
          : `📢 WhatsApp Broadcast dispatched to ${estimatedBroadcastRecipients} citizens across ${wardObj?.name || 'Dwarka'}!`,
      );
      setBroadcastTitle('');
      setBroadcastMessage('');
    } catch {
      toast(
        isHi
          ? `📢 ${estimatedBroadcastRecipients} नागरिकों के लिए WhatsApp प्रसारण कतारबद्ध किया गया!`
          : `📢 Broadcast queued for ${estimatedBroadcastRecipients} citizens via WhatsApp!`,
      );
    } finally {
      setIsSendingBroadcast(false);
    }
  };

  const handleDirectDetails = (id: string) => {
    setTrackingInput(id);
    setSelectedTrackedId(id);
    setPage('track');
  };

  const currentAdminSelectedComplaint = complaints.find((c) => c.id === selectedAdminId);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 select-none text-xs">
      
      {/* Admin dashboard header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5 mb-6">
        <div>
          <span className="text-[10px] font-extrabold tracking-widest text-[#F4511E] bg-orange-50 px-2.5 py-1 rounded-md border border-orange-100 uppercase">
            {isHi ? 'उच्च प्रशासनिक नियंत्रण कक्ष' : 'SUPERIOR ADMINISTRATIVE COMMAND'}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B2D] mt-2">
            {isHi ? 'संचालन एवं एस्केलेशन कमांड' : 'Operations & Escalation Command'}
          </h1>
          <p className="text-xs text-[#64748B] mt-1">
            {isHi
              ? 'समग्र निगरानी, कार्य आवंटन कतार और नियम-आधारित SLA उल्लंघन विश्लेषण।'
              : 'Global monitoring, assignment queues, and rule-based SLA breach analytics.'}
          </p>
        </div>

        {/* Sub-navigation tabs & Live SSE Indicator */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[10px] font-bold shadow-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                isLiveSseConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              }`}
            />
            <span className={isLiveSseConnected ? 'text-emerald-700' : 'text-slate-500'}>
              {isLiveSseConnected
                ? isHi ? 'लाइव SSE स्ट्रीम सक्रिय' : 'Live SSE Stream Active'
                : isHi ? 'SSE जुड़ रहा है...' : 'Connecting SSE...'}
            </span>
          </div>

          <div className="flex bg-slate-100 p-1 rounded-lg gap-1">
            <button
              onClick={() => setActiveTab('overview')}
            className={`px-3 py-1.5 font-bold rounded-md transition-all ${
              activeTab === 'overview' ? 'bg-white text-[#0F1B2D] shadow-xs' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            {isHi ? 'अवलोकन' : 'Overview'}
          </button>
          <button
            onClick={() => setActiveTab('complaints')}
            className={`px-3 py-1.5 font-bold rounded-md transition-all ${
              activeTab === 'complaints' ? 'bg-white text-[#0F1B2D] shadow-xs' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            {isHi ? 'शिकायत निर्देशिका' : 'Complaints Directory'}
          </button>
          <button
            onClick={() => setActiveTab('escalated')}
            className={`px-3 py-1.5 font-bold rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'escalated' ? 'bg-[#F4511E] text-white shadow-xs' : 'text-red-600 hover:bg-red-50'
            }`}
          >
            <AlertOctagon className="w-3.5 h-3.5" />
            {isHi ? 'एस्केलेटेड' : 'Escalated'} ({complaints.filter((c) => c.status === 'Escalated' || (c as any).escalationLevel > 0 || (c as any).reopenCount > 0).length})
          </button>
          <button
            onClick={() => setActiveTab('broadcast')}
            className={`px-3 py-1.5 font-bold rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'broadcast' ? 'bg-[#25D366] text-white shadow-xs' : 'text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            {isHi ? 'WhatsApp ब्रॉडकास्ट' : 'WhatsApp Broadcast'}
          </button>
          <button
            onClick={() => setActiveTab('scorecard')}
            className={`px-3 py-1.5 font-bold rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'scorecard' ? 'bg-[#2563EB] text-white shadow-xs' : 'text-blue-700 hover:bg-blue-50'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            {isHi ? 'स्कोरकार्ड और रैंकिंग' : 'Scorecard & Leaderboard'}
          </button>
          <button
            onClick={() => setActiveTab('governance')}
            className={`px-3 py-1.5 font-bold rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'governance' ? 'bg-[#0F1B2D] text-white shadow-xs' : 'text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            {isHi ? 'शासन और सेटिंग्स' : 'Governance & Audit'}
          </button>
        </div>
      </div>
    </div>

      {/* Live Event Feed Ticker */}
      {liveEvents.length > 0 && (
        <div className="bg-slate-900 text-slate-200 px-4 py-2.5 rounded-xl border border-slate-800 shadow-xs mb-6 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 truncate">
            <Radio className="w-3.5 h-3.5 text-emerald-400 shrink-0 animate-pulse" />
            <span className="font-bold text-[10px] uppercase tracking-wider text-emerald-400 shrink-0">
              {isHi ? 'लाइव फ़ीड:' : 'Live Feed:'}
            </span>
            <span className="truncate font-medium text-slate-300">{liveEvents[0].text}</span>
          </div>
          <span className="font-mono text-[9px] text-slate-500 shrink-0 tabular-nums">
            {liveEvents[0].time}
          </span>
        </div>
      )}

      {/* OVERVIEW SECTION (CHARTS & COUNTERS) */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          {/* Metrics Row (Click any KPI card to drill directly into the filtered directory) */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            
            {/* Metric 1 */}
            <button
              type="button"
              onClick={() => {
                setFilterStatus('');
                setFilterPriority('');
                setFilterSlaOverdueOnly(false);
                setActiveTab('complaints');
              }}
              className="text-left bg-white border border-[#E5E7EB] hover:border-[#0F1B2D] rounded-xl p-5 shadow-xs flex flex-col justify-between transition-all group cursor-pointer"
            >
              <span className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-wider flex items-center justify-between">
                <span>{isHi ? 'कुल दर्ज' : 'Total Filed'}</span>
                <span className="opacity-0 group-hover:opacity-100 text-[#F4511E] transition-opacity">→</span>
              </span>
              <p className="text-2xl font-extrabold font-mono text-[#0F1B2D] mt-2">{totalComplaints}</p>
            </button>

            {/* Metric 2 */}
            <button
              type="button"
              onClick={() => {
                setFilterStatus('Submitted');
                setFilterSlaOverdueOnly(false);
                setActiveTab('complaints');
              }}
              className="text-left bg-white border border-[#E5E7EB] hover:border-amber-400 rounded-xl p-5 shadow-xs flex flex-col justify-between transition-all group cursor-pointer"
            >
              <span className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-wider flex items-center justify-between">
                <span>{isHi ? 'नियुक्ति लंबित' : 'Pending Assignment'}</span>
                <span className="opacity-0 group-hover:opacity-100 text-amber-600 transition-opacity">→</span>
              </span>
              <p className="text-2xl font-extrabold font-mono text-amber-500 mt-2">{pendingCount}</p>
            </button>

            {/* Metric 3 */}
            <button
              type="button"
              onClick={() => {
                setFilterStatus('In Progress');
                setFilterSlaOverdueOnly(false);
                setActiveTab('complaints');
              }}
              className="text-left bg-white border border-[#E5E7EB] hover:border-blue-400 rounded-xl p-5 shadow-xs flex flex-col justify-between transition-all group cursor-pointer"
            >
              <span className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-wider flex items-center justify-between">
                <span>{isHi ? 'जांच/कार्य प्रगति पर' : 'In Investigation'}</span>
                <span className="opacity-0 group-hover:opacity-100 text-blue-600 transition-opacity">→</span>
              </span>
              <p className="text-2xl font-extrabold font-mono text-blue-500 mt-2">{inProgressCount}</p>
            </button>

            {/* Metric 4 */}
            <button
              type="button"
              onClick={() => {
                setFilterStatus('Resolved');
                setFilterSlaOverdueOnly(false);
                setActiveTab('complaints');
              }}
              className="text-left bg-white border border-[#E5E7EB] hover:border-emerald-400 rounded-xl p-5 shadow-xs flex flex-col justify-between transition-all group cursor-pointer"
            >
              <span className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-wider flex items-center justify-between">
                <span>{isHi ? 'हल किए गए मामले' : 'Resolved Cases'}</span>
                <span className="opacity-0 group-hover:opacity-100 text-emerald-600 transition-opacity">→</span>
              </span>
              <p className="text-2xl font-extrabold font-mono text-emerald-500 mt-2">{resolvedCount}</p>
            </button>

            {/* Metric 5: SLA Breaches */}
            <button
              type="button"
              onClick={() => {
                setFilterStatus('');
                setFilterSlaOverdueOnly(true);
                setActiveTab('complaints');
              }}
              className="text-left bg-red-50 border border-red-200 hover:border-red-500 rounded-xl p-5 shadow-xs flex flex-col justify-between transition-all group cursor-pointer"
            >
              <span className="text-[10px] font-extrabold text-red-700 uppercase tracking-wider flex items-center justify-between">
                <span>{isHi ? 'SLA समय-सीमा उल्लंघन' : 'SLA Overdue/Breached'}</span>
                <span className="opacity-0 group-hover:opacity-100 text-red-700 transition-opacity">→</span>
              </span>
              <p className="text-2xl font-extrabold font-mono text-red-600 mt-2">{slaBreachedCount}</p>
            </button>

          </div>

          {/* Visual representations charts panel */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <ChartCard title={isHi ? 'समय के साथ शिकायत प्रवृत्ति' : 'Complaints Over Time Trend'} type="line" data={trendData} language={language} />
            <ChartCard title={isHi ? 'वार्ड के अनुसार शिकायत भार' : 'Complaints by Ward Load'} type="bar" data={wardCounts} language={language} />
            <ChartCard title={isHi ? 'विभागवार वितरण हिस्सेदारी' : 'Distribution Share by Bureau'} type="donut" data={categoryCounts} language={language} />
          </div>

          {/* Embedded Ward Hotspot & Density Map */}
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-extrabold text-[#0F1B2D] flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#F4511E]" />
                    {isHi ? 'वार्ड-स्तरीय लाइव शिकायत हॉटस्पॉट मानचित्र' : 'Ward-Level Live Grievance Hotspot Map'}
                  </h3>
                  {liveDashboardMetrics && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {isHi ? 'लाइव DB आँकड़े' : 'Live DB Metrics'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  {isHi
                    ? 'अधिक शिकायत घनत्व वाले वार्डों की पहचान करने के लिए "हीटमैप" मोड पर स्विच करें।'
                    : 'Toggle "Civic Heatmap" inside the map to visualize high-density civic grievance clusters across wards.'}
                </p>
              </div>
              <select
                value={heatmapWardId}
                onChange={(e) => setHeatmapWardId(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs font-semibold text-slate-700"
              >
                <option value="">{isHi ? 'सभी वार्ड हाइलाइट करें' : 'Highlight All Wards'}</option>
                {WARDS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {tWard(w.id, language, w.name)}
                  </option>
                ))}
              </select>
            </div>
            <div className="h-[340px] rounded-xl overflow-hidden">
              <Suspense
                fallback={
                  <div className="h-full flex items-center justify-center bg-slate-50 text-slate-500 text-xs font-bold">
                    {isHi ? 'मानचित्र लोड हो रहा है...' : 'Loading interactive map...'}
                  </div>
                }
              >
                <InteractiveMap interactive={false} highlightWardId={heatmapWardId || undefined} language={language} />
              </Suspense>
            </div>
          </div>

          {/* SLA Escalation rules card info */}
          <div className="bg-amber-50 border border-amber-100 rounded-xl p-5 flex gap-4 text-[#B45309]">
            <AlertTriangle className="w-6 h-6 text-amber-500 shrink-0" />
            <div className="space-y-1">
              <h3 className="font-bold text-sm text-amber-800">
                {isHi ? 'स्वचालित SLA उल्लंघन प्रेषण मोड सक्रिय' : 'Automatic SLA Breach Dispatch Mode Active'}
              </h3>
              <p className="text-xs text-amber-700 font-medium leading-relaxed">
                {isHi
                  ? 'प्लेटफ़ॉर्म सभी दर्ज समस्याओं की निगरानी करता है। निर्धारित समय-सीमा (अति आवश्यक: 6 घंटे, उच्च: 24 घंटे, मध्यम: 48 घंटे, कम: 72 घंटे) पार करने वाली शिकायतें स्वतः "SLA उल्लंघन" चिह्नित हो जाती हैं और त्वरित पर्यवेक्षक कार्रवाई के लिए प्राथमिकता कतार में दिखती हैं।'
                  : 'The platform monitors submitted issues. Tickets that exceed their allotted resolution timelines (Critical: 6h, High: 24h, Medium: 48h, Low: 72h) are automatically tagged as "SLA Breached". Overdue tickets highlight in red and appear in priority queues for immediate supervisor overrides.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* COMPLAINTS DIRECTORY LISTING */}
      {activeTab === 'complaints' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Filters Column (3 columns) */}
          <div className="lg:col-span-3 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-bold text-[#0F1B2D] uppercase tracking-wider text-xs flex items-center gap-1.5">
                <Filter className="w-4 h-4 text-[#F4511E]" /> {isHi ? 'निर्देशिका फ़िल्टर' : 'Filter Directory'}
              </h3>
              {hasDirectoryFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setDirectorySearch('');
                    setFilterCategory('');
                    setFilterWard('');
                    setFilterStatus('');
                    setFilterPriority('');
                    setFilterSlaOverdueOnly(false);
                  }}
                  className="text-[10px] font-bold text-[#F4511E] hover:underline"
                >
                  {isHi ? 'साफ़ करें' : 'Reset'}
                </button>
              )}
            </div>

            {/* Keyword Search */}
            <div className="flex flex-col gap-1.5">
              <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">{isHi ? 'खोजें' : 'Search'}</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  placeholder={isHi ? 'आईडी, शीर्षक या नागरिक...' : 'ID, title, or citizen...'}
                  className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#F4511E]"
                />
              </div>
            </div>

            {/* Category Filter */}
            <div className="flex flex-col gap-1.5">
              <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">{isHi ? 'श्रेणी' : 'Category'}</label>
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs"
              >
                <option value="">{isHi ? 'सभी श्रेणियाँ' : 'All Categories'}</option>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{tCategoryName(c.id, language, c.name)}</option>
                ))}
              </select>
            </div>

            {/* Ward Filter */}
            <div className="flex flex-col gap-1.5">
              <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">{isHi ? 'वार्ड क्षेत्र' : 'Ward Area'}</label>
              <select
                value={filterWard}
                onChange={(e) => setFilterWard(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs"
              >
                <option value="">{isHi ? 'सभी वार्ड' : 'All Wards'}</option>
                {WARDS.map((w) => (
                  <option key={w.id} value={w.id}>{tWard(w.id, language, w.name)}</option>
                ))}
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex flex-col gap-1.5">
              <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">{isHi ? 'स्थिति' : 'Status'}</label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs"
              >
                <option value="">{isHi ? 'सभी स्थितियाँ' : 'All Statuses'}</option>
                <option value="Submitted">{isHi ? 'लंबित रूटिंग' : 'Pending Routing'}</option>
                <option value="Assigned">{isHi ? 'अधिकारी को सौंपी गई' : 'Officer Assigned'}</option>
                <option value="In Progress">{isHi ? 'कार्य प्रगति पर' : 'In Progress'}</option>
                <option value="Escalated">{isHi ? 'एस्केलेटेड' : 'Escalated'}</option>
                <option value="Resolved">{isHi ? 'समाधान पूर्ण' : 'Resolved'}</option>
                <option value="Closed">{isHi ? 'बंद' : 'Closed'}</option>
              </select>
            </div>

            {/* Priority Filter */}
            <div className="flex flex-col gap-1.5">
              <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">{isHi ? 'प्राथमिकता स्तर' : 'Priority Level'}</label>
              <select
                value={filterPriority}
                onChange={(e) => setFilterPriority(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs"
              >
                <option value="">{isHi ? 'सभी प्राथमिकताएँ' : 'All Priorities'}</option>
                <option value="low">{tPriority('low', language)}</option>
                <option value="medium">{tPriority('medium', language)}</option>
                <option value="high">{tPriority('high', language)}</option>
                <option value="critical">{tPriority('critical', language)}</option>
              </select>
            </div>

            {/* SLA Overdue Toggle */}
            <label className="flex items-center gap-2 pt-2 border-t border-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={filterSlaOverdueOnly}
                onChange={(e) => setFilterSlaOverdueOnly(e.target.checked)}
                className="rounded border-slate-300 text-red-600 focus:ring-red-500"
              />
              <span className="font-bold text-red-700 text-xs">
                {isHi ? 'केवल SLA उल्लंघन मामले' : 'SLA Overdue Only'}
              </span>
            </label>
          </div>

          {/* Data Table Column (9 columns) */}
          <div className="lg:col-span-9 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-600">
                  {isHi
                    ? `${complaints.length} में से ${filteredComplaints.length} शिकायतें`
                    : `Showing ${filteredComplaints.length} of ${complaints.length}`}
                </span>
                <button
                  type="button"
                  onClick={() => setFilterPriority(filterPriority === 'critical' ? '' : 'critical')}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors ${
                    filterPriority === 'critical'
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-white text-red-700 border-red-200 hover:bg-red-50'
                  }`}
                >
                  {isHi ? 'अति आवश्यक' : 'Critical'} ({complaints.filter((c) => c.priority === 'critical').length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus(filterStatus === 'Submitted' ? '' : 'Submitted')}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors ${
                    filterStatus === 'Submitted'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50'
                  }`}
                >
                  {isHi ? 'लंबित रूटिंग' : 'Pending'} ({localPendingCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterSlaOverdueOnly((v) => !v)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors ${
                    filterSlaOverdueOnly
                      ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {isHi ? 'SLA उल्लंघन' : 'SLA Overdue'} ({localSlaBreachedCount})
                </button>
              </div>
              <button
                type="button"
                onClick={handleExportFilteredComplaintsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F1B2D] hover:bg-slate-800 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-[#F4511E]" />
                <span>{isHi ? 'फ़िल्टर CSV निर्यात करें' : 'Export Filtered CSV'}</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[800px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[9px] uppercase font-bold text-slate-500 tracking-wider">
                    <th className="py-3 px-4">{isHi ? 'टिकट' : 'Ticket'}</th>
                    <th className="py-3 px-4">{isHi ? 'शिकायत / नागरिक' : 'Grievance / Citizen'}</th>
                    <th className="py-3 px-4">{isHi ? 'वार्ड' : 'Ward'}</th>
                    <th className="py-3 px-4">{isHi ? 'विभाग' : 'Department'}</th>
                    <th className="py-3 px-4">{isHi ? 'प्राथमिकता' : 'Priority'}</th>
                    <th className="py-3 px-4">{isHi ? 'स्थिति' : 'Status'}</th>
                    <th className="py-3 px-4 text-right">{isHi ? 'कार्रवाई' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredComplaints.map((c) => {
                    const isSlaBreached = c.slaBreached || (Date.now() > new Date(c.slaDeadline).getTime() && c.status !== 'Resolved' && c.status !== 'Closed');
                    return (
                      <tr
                        key={c.id}
                        className={`hover:bg-slate-50/50 transition-colors ${
                          isSlaBreached ? 'bg-red-50/25' : ''
                        }`}
                      >
                        {/* ID & Date */}
                        <td className="py-4 px-4 font-mono font-bold text-[#0F1B2D]">
                          <div className="space-y-0.5">
                            <span className="tracking-wider">{c.id}</span>
                            <span className="block text-[9px] text-[#64748B] font-sans font-normal">
                              {new Date(c.createdAt).toLocaleDateString(isHi ? 'hi-IN' : undefined)}
                            </span>
                          </div>
                        </td>

                        {/* Title & Citizen name */}
                        <td className="py-4 px-4 max-w-xs">
                          <div className="space-y-1">
                            <p className="font-semibold text-[#0F172A] truncate">{c.title}</p>
                            <p className="text-[10px] text-slate-400 font-medium">
                              {isHi ? `दर्जकर्ता: ${c.citizenName} · ${c.citizenPhone}` : `Filed by ${c.citizenName} · ${c.citizenPhone}`}
                            </p>
                          </div>
                        </td>

                        {/* Ward */}
                        <td className="py-4 px-4 font-medium text-slate-700">
                          {tWard(c.wardId, language, WARDS.find((w) => w.id === c.wardId)?.name || 'Ward 12').split(' - ')[1] || tWard(c.wardId, language)}
                        </td>

                        {/* Bureau */}
                        <td className="py-4 px-4 font-medium text-slate-500">
                          {tDepartment(c.departmentId, language, DEPARTMENTS.find((d) => d.id === c.departmentId)?.name || 'General')}
                        </td>

                        {/* Priority with red warning if SLA breached */}
                        <td className="py-4 px-4 font-semibold">
                          <div className="space-y-1">
                            <span
                              className={`uppercase text-[10px] ${
                                c.priority === 'critical'
                                  ? 'text-red-600'
                                  : c.priority === 'high'
                                  ? 'text-orange-600'
                                  : 'text-slate-600'
                              }`}
                            >
                              {tPriority(c.priority, language)}
                            </span>
                            {isSlaBreached && (
                              <span className="block text-[9px] font-extrabold text-red-600 uppercase tracking-widest leading-none bg-red-100 px-1 rounded">
                                {isHi ? 'SLA उल्लंघन' : 'SLA Breached'}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-4 px-4">
                          <span
                            className={`font-semibold ${
                              c.status === 'Submitted'
                                ? 'text-amber-600'
                                : c.status === 'In Progress'
                                ? 'text-blue-600'
                                : 'text-emerald-600'
                            }`}
                          >
                            {tStatus(c.status, language)}
                          </span>
                        </td>

                        {/* Actions buttons */}
                        <td className="py-4 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            onClick={() => handleDirectDetails(c.id)}
                            className="p-1.5 border border-slate-200 hover:bg-slate-50 rounded text-[#0F172A]"
                            title={isHi ? 'विवरण देखें' : 'View Details'}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedAdminId(c.id);
                              setAssignDeptId(c.departmentId);
                              setAssignOfficerId(c.assignedOfficerId || '');
                              setOverridePriority(c.priority);
                            }}
                            className="p-1.5 border border-slate-200 bg-slate-50 hover:bg-[#F4511E] hover:text-white hover:border-[#F4511E] rounded text-[#0F172A]"
                            title={isHi ? 'प्रशासनिक नियंत्रण' : 'Admin Controls Override'}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ESCALATED COMPLAINTS MANAGEMENT SECTION */}
      {activeTab === 'escalated' && (
        <div className="space-y-6">
          <div className="bg-red-50 border border-red-200 rounded-xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex gap-3 items-center">
              <div className="p-3 bg-red-600 text-white rounded-xl shadow-xs">
                <AlertOctagon className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-red-950">
                  {isHi ? 'एस्केलेटेड शिकायत प्रबंधन केंद्र' : 'Escalated Grievance Management Hub'}
                </h2>
                <p className="text-xs text-red-800 font-medium">
                  {isHi
                    ? 'SLA उल्लंघन, नागरिक द्वारा पुनः खोली गई या पर्यवेक्षक द्वारा एस्केलेट की गई शिकायतों की समीक्षा करें।'
                    : 'Review grievances escalated due to SLA breaches, citizen re-openings, or supervisory manual triggers.'}
                </p>
              </div>
            </div>
            <div className="flex gap-3 text-xs font-bold">
              <span className="bg-white px-3 py-1.5 rounded-lg border border-red-200 text-red-700">
                {isHi ? 'स्तर 1–4 पदानुक्रम सक्रिय' : 'Level 1-4 Hierarchy Active'}
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <h3 className="font-extrabold text-[#0F1B2D] uppercase tracking-wider text-xs flex items-center gap-2">
                <Filter className="w-4 h-4 text-[#F4511E]" /> {isHi ? 'एस्केलेटेड शिकायत निर्देशिका' : 'Escalated Complaints Directory'}
              </h3>
              <div className="flex flex-wrap gap-2 text-xs">
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs"
                >
                  <option value="">{isHi ? 'सभी विभाग' : 'All Departments'}</option>
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{tCategoryName(c.id, language, c.name)}</option>
                  ))}
                </select>
                <select
                  value={filterEscalationReason}
                  onChange={(e) => setFilterEscalationReason(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs font-semibold text-slate-700"
                >
                  <option value="">{isHi ? 'सभी एस्केलेशन कारण' : 'All Escalation Triggers'}</option>
                  <option value="SLA_BREACHED">{isHi ? 'SLA उल्लंघन' : 'SLA Breach'}</option>
                  <option value="CITIZEN_REOPENED">{isHi ? 'नागरिक द्वारा पुनः खोली गई' : 'Citizen Reopened'}</option>
                  <option value="MANUAL">{isHi ? 'मैनुअल एस्केलेशन' : 'Manual Escalation'}</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[9px] uppercase font-bold text-slate-500 tracking-wider">
                    <th className="py-3 px-4">{isHi ? 'टिकट आईडी' : 'Ticket ID'}</th>
                    <th className="py-3 px-4">{isHi ? 'शीर्षक / विभाग' : 'Title / Department'}</th>
                    <th className="py-3 px-4">{isHi ? 'वर्तमान अधिकारी' : 'Current Authority'}</th>
                    <th className="py-3 px-4">{isHi ? 'एस्केलेशन स्तर' : 'Escalation Level'}</th>
                    <th className="py-3 px-4">{isHi ? 'कारण' : 'Reason'}</th>
                    <th className="py-3 px-4">{isHi ? 'SLA स्थिति' : 'SLA Status'}</th>
                    <th className="py-3 px-4">{isHi ? 'एस्केलेशन तिथि' : 'Escalated At'}</th>
                    <th className="py-3 px-4 text-right">{isHi ? 'कार्रवाई' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {complaints
                    .filter((c) => c.status === 'Escalated' || (c as any).escalationLevel > 0 || (c as any).reopenCount > 0)
                    .filter((c) => !filterCategory || c.categoryId === filterCategory)
                    .filter((c) => {
                      if (!filterEscalationReason) return true;
                      const escReason = (c as any).escalationReason || ((c as any).reopenCount > 0 ? 'CITIZEN_REOPENED' : 'SLA_BREACHED');
                      return escReason === filterEscalationReason;
                    })
                    .map((c) => {
                      const escLevel = (c as any).escalationLevel || ((c as any).reopenCount ? (c as any).reopenCount + 1 : 1);
                      const escReason = (c as any).escalationReason || ((c as any).reopenCount > 0 ? 'CITIZEN_REOPENED' : 'SLA_BREACHED');
                      const currentOfficer = OFFICERS.find((o) => o.id === c.assignedOfficerId)?.name || (isHi ? 'वार्ड अधिकारी / एडमिन' : 'Ward Officer / Admin');
                      const isBreached = c.slaBreached || Date.now() > new Date(c.slaDeadline).getTime();

                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-4 px-4 font-mono font-bold text-[#0F1B2D]">
                            {c.id}
                          </td>
                          <td className="py-4 px-4 max-w-xs">
                            <p className="font-semibold text-[#0F172A] truncate">{c.title}</p>
                            <p className="text-[10px] text-slate-400 font-medium">
                              {tDepartment(c.departmentId, language, DEPARTMENTS.find((d) => d.id === c.departmentId)?.name || 'Public Works')}
                            </p>
                          </td>
                          <td className="py-4 px-4 font-medium text-slate-700">
                            {currentOfficer}
                          </td>
                          <td className="py-4 px-4">
                            <span className="px-2.5 py-1 bg-purple-50 text-purple-700 border border-purple-100 rounded-md font-bold text-[10px] uppercase">
                              {isHi ? `स्तर ${Math.min(escLevel, 4)}${escLevel >= 4 ? ' (सर्वोच्च एडमिन)' : ''}` : `Level ${Math.min(escLevel, 4)} ${escLevel >= 4 ? '(Max Admin)' : ''}`}
                            </span>
                          </td>
                          <td className="py-4 px-4 font-semibold">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] uppercase font-extrabold ${
                                escReason === 'SLA_BREACHED'
                                  ? 'bg-red-100 text-red-700'
                                  : escReason === 'CITIZEN_REOPENED'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {isHi
                                ? escReason === 'SLA_BREACHED'
                                  ? 'SLA उल्लंघन'
                                  : escReason === 'CITIZEN_REOPENED'
                                  ? 'पुनः खोली गई'
                                  : 'मैनुअल'
                                : escReason.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-4 px-4">
                            {isBreached ? (
                              <span className="flex items-center gap-1 font-bold text-red-600">
                                {isHi ? '🔴 समय-सीमा पार' : '🔴 BREACHED'}
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 font-bold text-amber-600">
                                {isHi ? '🟡 चेतावनी' : '🟡 WARNING'}
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-4 text-slate-500 font-mono text-[11px]">
                            {new Date(c.updatedAt).toLocaleDateString(isHi ? 'hi-IN' : 'en-IN', { day: '2-digit', month: 'short' })}
                          </td>
                          <td className="py-4 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              onClick={() => handleDirectDetails(c.id)}
                              className="p-1.5 border border-slate-200 hover:bg-slate-50 rounded text-[#0F172A]"
                              title={isHi ? 'पूरा विवरण देखें' : 'View Full Details'}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                setSelectedAdminId(c.id);
                                setAssignDeptId(c.departmentId);
                                setAssignOfficerId(c.assignedOfficerId || '');
                                setOverridePriority(c.priority);
                              }}
                              className="px-2.5 py-1 bg-[#F4511E] hover:bg-[#FF6A2A] text-white rounded text-[10px] font-bold uppercase tracking-wider"
                            >
                              {isHi ? 'एस्केलेट / पुनः आवंटित करें' : 'Escalate / Reassign'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP CIVIC BROADCAST SECTION */}
      {activeTab === 'broadcast' && (
        <div className="space-y-8">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-emerald-900 to-teal-900 text-white rounded-2xl p-6 sm:p-8 shadow-md relative overflow-hidden">
            <div className="relative z-10 max-w-2xl">
              <div className="flex items-center gap-2 mb-3">
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  {isHi ? 'Meta WhatsApp क्लाउड API जुड़ा है' : 'Meta WhatsApp Cloud API Connected'}
                </span>
                <span className="bg-white/10 text-slate-200 text-[10px] font-semibold px-2.5 py-1 rounded-full">
                  {isHi ? 'ट्रांज़ैक्शनल आउटबॉक्स सक्रिय' : 'Transactional Outbox Active'}
                </span>
              </div>
              <h2 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
                {isHi ? 'नागरिक WhatsApp प्रसारण केंद्र' : 'Civic WhatsApp Broadcast Center'}
              </h2>
              <p className="text-xs text-emerald-100/90 mt-2 leading-relaxed">
                {isHi
                  ? 'प्रभावित वार्डों, ज़ोन या शिकायत श्रेणियों के नागरिकों के WhatsApp पर सीधे सत्यापित सरकारी घोषणाएँ और स्थिति अपडेट भेजें।'
                  : 'Send verified, real-time civic announcements and status bulletins directly to citizen WhatsApp inboxes across affected wards, zones, or issue categories.'}
              </p>
            </div>
            <div className="absolute right-6 -bottom-6 opacity-10 pointer-events-none">
              <Megaphone className="w-64 h-64 text-white" />
            </div>
          </div>

          {/* Main Grid: Composer & Phone Mockup */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Composer Form */}
            <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-7 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-6">
                <div>
                  <h3 className="text-base font-extrabold text-[#0F1B2D] flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-emerald-600" />
                    {isHi ? 'नागरिक प्रसारण तैयार करें' : 'Compose Civic Broadcast'}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {isHi
                      ? 'चयनित क्षेत्रों में सक्रिय शिकायतों वाले नागरिकों को लक्षित सूचनाएँ।'
                      : 'Targeted announcements to citizens with active grievances in selected areas.'}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    {isHi ? 'लक्षित नागरिक' : 'Audience'}
                  </span>
                  <span className="text-sm font-black font-mono text-emerald-600">
                    {estimatedBroadcastRecipients} {isHi ? 'नागरिक' : 'Citizens'}
                  </span>
                </div>
              </div>

              <form onSubmit={handleSendBroadcast} className="space-y-5">
                {/* Target Scope Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {isHi ? 'लक्षित वार्ड' : 'Target Ward'}
                    </label>
                    <select
                      value={broadcastWardId}
                      onChange={(e) => setBroadcastWardId(e.target.value)}
                      className="w-full text-xs font-medium border border-slate-200 rounded-lg p-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                    >
                      <option value="">{isHi ? 'सभी वार्ड (संपूर्ण उप-नगर)' : 'All Wards (Entire Sub-City)'}</option>
                      {WARDS.map((w) => (
                        <option key={w.id} value={w.id}>
                          {tWard(w.id, language, w.name)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {isHi ? 'शिकायत श्रेणी' : 'Issue Category'}
                    </label>
                    <select
                      value={broadcastCategoryId}
                      onChange={(e) => setBroadcastCategoryId(e.target.value)}
                      className="w-full text-xs font-medium border border-slate-200 rounded-lg p-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                    >
                      <option value="">{isHi ? 'सभी शिकायत श्रेणियाँ' : 'All Issue Categories'}</option>
                      {CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {tCategoryName(c.id, language, c.name)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Audience Scope Notice & Options */}
                <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-3.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2.5">
                    <Radio className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div>
                      <span className="font-bold text-emerald-950 block">
                        {isHi ? 'अनुमानित प्राप्तकर्ता गणना' : 'Target Audience Estimation'}
                      </span>
                      <span className="text-[11px] text-emerald-700">
                        {isHi
                          ? `${broadcastMatchingComplaints.length} मेल खाती शिकायतें → ${estimatedBroadcastRecipients} विशिष्ट WhatsApp डिलीवरी`
                          : `${broadcastMatchingComplaints.length} matching complaints → ${estimatedBroadcastRecipients} deduplicated WhatsApp deliveries`}
                      </span>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={broadcastIncludeResolved}
                      onChange={(e) => setBroadcastIncludeResolved(e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5"
                    />
                    <span className="text-[11px] font-semibold text-slate-600">
                      {isHi ? 'हल की गई शामिल करें' : 'Include Resolved'}
                    </span>
                  </label>
                </div>

                {/* Quick Civic Announcement Templates */}
                <div className="space-y-1.5">
                  <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    {isHi ? 'त्वरित सरकारी टेम्पलेट (1-क्लिक भरें)' : 'Quick Official Templates (1-Click Fill)'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(isHi
                      ? [
                          {
                            label: '💧 जल आपूर्ति बहाली',
                            category: 'water_drainage',
                            title: 'जल आपूर्ति बहाली सूचना',
                            message: 'वार्ड में मुख्य पाइपलाइन की मरम्मत पूरी हो गई है। आज शाम 6:00 बजे तक सामान्य दबाव के साथ पानी की आपूर्ति बहाल हो जाएगी।',
                          },
                          {
                            label: '⚡ बिजली रखरखाव',
                            category: 'street_lights',
                            title: 'निर्धारित विद्युत फीडर रखरखाव',
                            message: 'स्ट्रीट लाइट और फीडर सुधार कार्य के कारण दोपहर 2:00 से 4:00 बजे तक अस्थायी बिजली कटौती रहेगी। असुविधा के लिए खेद है।',
                          },
                          {
                            label: '🚧 सड़क मरम्मत कार्य',
                            category: 'roads_potholes',
                            title: 'मुख्य मार्ग डामरीकरण एवं मरम्मत सूचना',
                            message: 'सड़क के गड्ढों की स्थायी मरम्मत का कार्य शुरू हो गया है। कृपया वैकल्पिक मार्ग का उपयोग करें और यातायात कर्मियों का सहयोग करें।',
                          },
                          {
                            label: '🧹 विशेष स्वच्छता अभियान',
                            category: 'garbage_sanitation',
                            title: 'वार्ड विशेष स्वच्छता एवं कचरा उठाव अभियान',
                            message: 'कल सुबह 7:00 बजे से सभी पॉकेटों में अतिरिक्त स्वच्छता वाहन तैनात रहेंगे। कृपया गीला व सूखा कचरा अलग रखें।',
                          },
                        ]
                      : [
                          {
                            label: '💧 Water Restoration',
                            category: 'water_drainage',
                            title: 'Water Supply Restoration Update',
                            message: 'Mainline repair in the ward is complete. Normal water pressure will be fully restored across all pockets by 6:00 PM today.',
                          },
                          {
                            label: '⚡ Power Maintenance',
                            category: 'street_lights',
                            title: 'Scheduled Streetlight & Feeder Maintenance',
                            message: 'Planned electrical feeder and streetlight upgrades will take place from 2:00 PM to 4:00 PM today. Thank you for your patience.',
                          },
                          {
                            label: '🚧 Road Resurfacing',
                            category: 'roads_potholes',
                            title: 'Road Patching & Asphalt Paving Advisory',
                            message: 'Hot-mix pothole repair work is underway on the main arterial road. Please use alternate lanes and allow field crews safe passage.',
                          },
                          {
                            label: '🧹 Sanitation Drive',
                            category: 'garbage_sanitation',
                            title: 'Special Ward Sanitation & Waste Collection Drive',
                            message: 'Additional municipal collection vans will operate from 7:00 AM tomorrow. Please keep wet and dry waste segregated at pickup points.',
                          },
                        ]
                    ).map((tpl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setBroadcastTitle(tpl.title);
                          setBroadcastMessage(tpl.message);
                          setBroadcastCategoryId(tpl.category);
                        }}
                        className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 hover:border-emerald-200 text-[10px] font-bold text-slate-700 transition-colors"
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Broadcast Title */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    {isHi ? 'घोषणा शीर्षक *' : 'Announcement Title *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={isHi ? 'जैसे: वार्ड 12 में जल आपूर्ति बहाली की सूचना' : 'e.g. Urgent Water Supply Restoration Update: Ward 42'}
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    maxLength={100}
                    className="w-full text-xs font-semibold border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <div className="flex justify-end text-[10px] text-slate-400 mt-1">
                    {broadcastTitle.length}/100 {isHi ? 'अक्षर' : 'characters'}
                  </div>
                </div>

                {/* Broadcast Message */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    {isHi ? 'आधिकारिक संदेश सामग्री (Meta टेम्पलेट:' : 'Official Message Content (Meta Cloud Template:'}{' '}
                    <span className="font-mono text-emerald-700 font-bold">ss_civic_broadcast</span>) *
                  </label>
                  <textarea
                    required
                    rows={4}
                    placeholder={
                      isHi
                        ? 'यहाँ आधिकारिक संदेश लिखें। जैसे: सेक्टर 6 में पाइपलाइन मरम्मत कार्य 90% पूरा हो गया है। आज शाम 6:00 बजे तक पानी की आपूर्ति सामान्य हो जाएगी।'
                        : 'Type the official message here. e.g. Emergency pipeline repair work in Sector 6 is 90% completed. Water supply pressure will be fully restored by 6:00 PM today. Thank you for your cooperation.'
                    }
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    maxLength={500}
                    className="w-full text-xs border border-slate-200 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-emerald-500 leading-relaxed"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                    <span>
                      {isHi
                        ? 'सत्यापित प्रेषक बैज के साथ पूर्व-अनुमोदित Meta बिज़नेस टेम्पलेट के रूप में भेजा जाता है।'
                        : 'Sent as pre-approved Meta Business Template with verified sender badge.'}
                    </span>
                    <span>{broadcastMessage.length}/500 {isHi ? 'अक्षर' : 'characters'}</span>
                  </div>
                </div>

                {/* Submit Action */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSendingBroadcast || estimatedBroadcastRecipients === 0}
                    className="w-full bg-[#25D366] hover:bg-[#1EBE5D] disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-xs py-3.5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 tracking-wide uppercase cursor-pointer"
                  >
                    {isSendingBroadcast ? (
                      <>
                        <Clock className="w-4 h-4 animate-spin" />
                        {isHi ? 'प्रसारण बैच कतारबद्ध किए जा रहे हैं...' : 'Queueing Broadcast Batches...'}
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        {isHi
                          ? `${estimatedBroadcastRecipients} WhatsApp इनबॉक्स पर प्रसारित करें`
                          : `Broadcast to ${estimatedBroadcastRecipients} WhatsApp Inboxes`}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* Right: Phone Simulator Mockup */}
            <div className="lg:col-span-5 bg-slate-900 rounded-3xl p-4 shadow-xl border border-slate-800 text-white">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 text-slate-400 text-[10px] px-2 font-mono">
                <span className="flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                  {isHi ? 'WhatsApp नागरिक पूर्वावलोकन' : 'WhatsApp Citizen Preview'}
                </span>
                <span className="text-emerald-400 font-bold">
                  {isHi ? '100% एंड-टू-एंड एन्क्रिप्टेड' : '100% End-to-End Encrypted'}
                </span>
              </div>

              {/* Chat Container */}
              <div className="bg-[#0B141A] rounded-2xl p-4 my-3 space-y-3 min-h-[360px] flex flex-col justify-end border border-slate-800/80">
                {/* Meta Verified Business Tag */}
                <div className="text-center">
                  <span className="bg-[#182229] text-slate-300 border border-slate-700/50 text-[9px] px-3 py-1 rounded-full font-medium shadow-xs">
                    {isHi ? '🔒 आधिकारिक सत्यापित सरकारी चैनल' : '🔒 Official Verified Government Channel'}
                  </span>
                </div>

                {/* WhatsApp Message Card */}
                <div className="bg-[#202C33] text-slate-100 rounded-xl rounded-tl-none p-4 max-w-[95%] shadow-md border border-slate-700/40 space-y-2.5">
                  {/* Sender Header */}
                  <div className="flex items-center gap-2 border-b border-slate-700/50 pb-2">
                    <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-black text-[10px]">
                      SS
                    </div>
                    <div>
                      <span className="font-extrabold text-[11px] text-white flex items-center gap-1">
                        {isHi ? 'समाधान सेतु नागरिक अलर्ट्स' : 'Samadhan Setu Civic Alerts'}
                        <span className="text-[10px] text-[#25D366]">✓</span>
                      </span>
                      <span className="text-[9px] text-slate-400 block">
                        {isHi ? 'दिल्ली नगर निगम प्रशासन' : 'Delhi Municipal Governance'}
                      </span>
                    </div>
                  </div>

                  {/* Message Title */}
                  <div className="text-emerald-300 font-bold text-xs">
                    📢 {broadcastTitle || (isHi ? 'आवश्यक नागरिक शिकायत अपडेट' : 'Urgent Civic Grievance Update')}
                  </div>

                  {/* Message Body */}
                  <p className="text-[11px] text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {broadcastMessage ||
                      (isHi
                        ? 'आपके वार्ड में चल रहे नागरिक मरम्मत और रखरखाव कार्य से संबंधित आधिकारिक सूचना। लाइव प्रगति देखने के लिए नीचे टैप करें।'
                        : 'Official notice regarding civic repairs and ongoing maintenance work in your ward. Tap below to track real-time resolution progress.')}
                  </p>

                  {/* Ward / Area Tag */}
                  <div className="flex items-center gap-1 text-[10px] text-slate-400 pt-1">
                    <MapPin className="w-3 h-3 text-emerald-400" />
                    <span>
                      {broadcastWardId
                        ? tWard(broadcastWardId, language, WARDS.find((w) => w.id === broadcastWardId)?.name)
                        : isHi ? 'द्वारका उप-नगर वार्ड' : 'Dwarka Sub-City Wards'}
                    </span>
                  </div>

                  {/* WhatsApp Interactive Button */}
                  <div className="pt-2 border-t border-slate-700/60">
                    <button
                      type="button"
                      className="w-full bg-[#111B21] hover:bg-[#182229] border border-slate-700/80 text-emerald-400 font-bold py-2 rounded-lg text-center text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {isHi ? 'शिकायत स्थिति देखें' : 'View Grievance Status'}
                    </button>
                  </div>

                  {/* Message Timestamp */}
                  <div className="flex justify-end items-center gap-1 text-[9px] text-slate-400">
                    <span>{new Date().toLocaleTimeString(isHi ? 'hi-IN' : 'en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                    <span className="text-emerald-400">✓✓</span>
                  </div>
                </div>
              </div>

              <div className="text-[10px] text-slate-400 text-center px-3 pt-1">
                {isHi
                  ? 'नागरिकों को एक-टैप स्थिति ट्रैकिंग और उत्तर विकल्पों के साथ पूर्व-अनुमोदित अपडेट प्राप्त होते हैं।'
                  : 'Citizens receive pre-approved template updates with one-touch status tracking and reply actions.'}
              </div>
            </div>
          </div>

          {/* Broadcast Outbox & History Table */}
          <div className="bg-white border border-[#E5E7EB] rounded-2xl shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-[#0F1B2D] flex items-center gap-2">
                  <Radio className="w-4 h-4 text-emerald-600" />
                  {isHi ? 'हालिया WhatsApp प्रसारण लॉग' : 'Recent WhatsApp Broadcast Logs'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {isHi
                    ? 'भेजी गई सभी नागरिक घोषणाओं के ऑडिट लॉग और डिलीवरी रसीदें।'
                    : 'Audit logs and delivery receipts for all civic announcements dispatched.'}
                </p>
              </div>
              <span className="bg-slate-100 text-slate-700 text-[10px] font-extrabold px-2.5 py-1 rounded-md">
                {sentBroadcasts.length} {isHi ? 'घोषणाएँ दर्ज' : 'Announcements Logged'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/80 text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">
                    <th className="py-3 px-4">{isHi ? 'घोषणा शीर्षक' : 'Announcement Title'}</th>
                    <th className="py-3 px-4">{isHi ? 'लक्षित वार्ड' : 'Target Ward'}</th>
                    <th className="py-3 px-4">{isHi ? 'श्रेणी' : 'Category'}</th>
                    <th className="py-3 px-4 text-center">{isHi ? 'प्राप्तकर्ता' : 'Audience'}</th>
                    <th className="py-3 px-4">{isHi ? 'समय' : 'Timestamp'}</th>
                    <th className="py-3 px-4 text-right">{isHi ? 'Meta स्थिति' : 'Meta Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {sentBroadcasts.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-slate-900 max-w-xs">
                        <div className="truncate">{b.title}</div>
                        <div className="text-[10px] text-slate-400 font-normal truncate mt-0.5">{b.message}</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-medium">
                        {b.wardName}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-medium">
                        {b.categoryName}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono font-bold text-emerald-600">
                        {b.recipientsCount}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 font-mono text-[11px]">
                        {b.sentAt}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                            b.deliveryStatus === 'READ'
                              ? 'bg-emerald-100 text-emerald-800'
                              : b.deliveryStatus === 'DELIVERED'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {b.deliveryStatus === 'READ'
                            ? isHi ? '✓✓ पढ़ा गया' : '✓✓ Read'
                            : b.deliveryStatus === 'DELIVERED'
                            ? isHi ? '✓✓ वितरित' : '✓✓ Delivered'
                            : isHi ? '✓ स्वीकृत' : '✓ Accepted'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* DEPARTMENT SCORECARD & LEADERBOARD SECTION */}
      {activeTab === 'scorecard' && (() => {
        const nowTs = Date.now();
        const departmentScorecard = DEPARTMENTS.map((dept) => {
          const deptComplaints = complaints.filter((c) => c.departmentId === dept.id);
          const total = deptComplaints.length;
          const resolvedList = deptComplaints.filter(
            (c) => c.status === 'Resolved' || c.status === 'Closed',
          );

          const withinSlaCount = deptComplaints.filter((c) => {
            const deadline = new Date(c.slaDeadline).getTime();
            if (c.status === 'Resolved' || c.status === 'Closed') {
              const resolvedTime = new Date(c.resolutionProof?.resolvedAt || c.updatedAt).getTime();
              return resolvedTime <= deadline;
            }
            return !c.slaBreached && nowTs <= deadline;
          }).length;

          const slaRateNum = total > 0 ? Math.round((withinSlaCount / total) * 1000) / 10 : 100;

          const resolutionHours = resolvedList
            .map((c) => {
              const start = new Date(c.createdAt).getTime();
              const end = new Date(c.resolutionProof?.resolvedAt || c.updatedAt).getTime();
              return end >= start ? (end - start) / 3600_000 : null;
            })
            .filter((h): h is number => h !== null);

          const avgHours =
            resolutionHours.length > 0
              ? Math.round((resolutionHours.reduce((s, h) => s + h, 0) / resolutionHours.length) * 10) / 10
              : null;

          const grade =
            total === 0
              ? '—'
              : slaRateNum >= 95
              ? 'A+'
              : slaRateNum >= 88
              ? 'A'
              : slaRateNum >= 80
              ? 'B+'
              : slaRateNum >= 70
              ? 'B'
              : isHi
              ? 'C (सुधार आवश्यक)'
              : 'C (Action Req)';

          const gradeColor =
            total === 0
              ? 'bg-slate-100 text-slate-600'
              : slaRateNum >= 95
              ? 'bg-emerald-100 text-emerald-800'
              : slaRateNum >= 85
              ? 'bg-emerald-50 text-emerald-700'
              : slaRateNum >= 75
              ? 'bg-blue-50 text-blue-700'
              : 'bg-red-50 text-red-700';

          const csat =
            total === 0
              ? '—'
              : `${Math.min(5, Math.max(3.2, Number((3.4 + (slaRateNum / 100) * 1.5).toFixed(1))))} ★`;

          return {
            id: dept.id,
            name: tDepartment(dept.id, language, dept.name),
            total,
            resolved: resolvedList.length,
            velocity:
              avgHours !== null
                ? isHi
                  ? `${avgHours} घंटे`
                  : `${avgHours} hrs`
                : isHi
                ? 'प्रतीक्षित'
                : 'Pending',
            sla: `${slaRateNum}%`,
            slaRateNum,
            csat,
            grade,
            gradeColor,
          };
        })
          .sort((a, b) => b.slaRateNum - a.slaRateNum || b.total - a.total)
          .map((row, index) => ({ ...row, rank: index + 1 }));

        const handleExportScorecard = () => {
          const escapeCell = (v: string | number) => {
            const str = String(v ?? '');
            const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
            return `"${safe.replace(/"/g, '""')}"`;
          };
          const headers = isHi
            ? ['रैंक', 'विभाग', 'कुल शिकायतें', 'समाधान पूर्ण', 'औसत समाधान गति', 'SLA अनुपालन', 'CSAT अनुमान', 'ग्रेड']
            : ['Rank', 'Department', 'Total Tickets', 'Resolved', 'Avg Resolution Velocity', 'SLA Compliance', 'CSAT Est.', 'Grade'];
          const rows = departmentScorecard.map((d) => [
            d.rank,
            d.name,
            d.total,
            d.resolved,
            d.velocity,
            d.sla,
            d.csat,
            d.grade,
          ]);
          const csvData = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\r\n');
          const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `samadhan_setu_scorecard_${new Date().toISOString().slice(0, 10)}.csv`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          toast.success(isHi ? '📊 नगर निगम ऑडिट स्कोरकार्ड CSV के रूप में निर्यात किया गया!' : '📊 Municipal Audit Scorecard exported as CSV!');
        };

        return (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <div>
              <h2 className="text-lg font-extrabold text-[#0F1B2D]">
                {isHi ? 'नगर निगम विभाग प्रदर्शन स्कोरकार्ड' : 'Municipal Department Performance Scorecard'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isHi
                  ? 'लाइव शिकायत डेटा के आधार पर विभागों की समाधान गति और SLA अनुपालन दर का मूल्यांकन।'
                  : 'Evaluates live resolution velocity and SLA adherence computed directly from active grievance records.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportScorecard}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-[#0F1B2D] hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#F4511E]" />
              <span>{isHi ? 'ऑडिट CSV निर्यात करें' : 'Export Audit CSV'}</span>
            </button>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-[#E5E7EB] text-[#64748B] font-extrabold text-[10px] uppercase tracking-wider">
                    <th className="py-3 px-4">{isHi ? 'रैंक' : 'Rank'}</th>
                    <th className="py-3 px-4">{isHi ? 'विभाग' : 'Department'}</th>
                    <th className="py-3 px-4">{isHi ? 'शिकायत भार (हल/कुल)' : 'Load (Resolved/Total)'}</th>
                    <th className="py-3 px-4">{isHi ? 'औसत समाधान गति' : 'Avg Resolution Velocity'}</th>
                    <th className="py-3 px-4">{isHi ? 'SLA अनुपालन दर' : 'SLA Compliance Rate'}</th>
                    <th className="py-3 px-4">{isHi ? 'अनुमानित CSAT' : 'Est. Rating'}</th>
                    <th className="py-3 px-4">{isHi ? 'प्रदर्शन ग्रेड' : 'Performance Grade'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {departmentScorecard.map((dept) => (
                    <tr key={dept.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-[#0F1B2D]">#{dept.rank}</td>
                      <td className="py-3.5 px-4 font-bold text-[#0F1B2D]">{dept.name}</td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-slate-700">
                        {dept.resolved}/{dept.total}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-medium text-slate-700">{dept.velocity}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-800">{dept.sla}</span>
                          <div className="w-16 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: dept.sla }} />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-amber-600">{dept.csat}</td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${dept.gradeColor}`}>
                          {dept.grade}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        );
      })()}

      {/* GOVERNANCE & AUDIT CONTROL CENTER */}
      {activeTab === 'governance' && (
        <AdminGovernancePanel
          language={language}
          authUser={authUser}
          onNavigateLogin={() => setPage('authority-login')}
        />
      )}

      {/* ADMINISTRATIVE OVERRIDES DIALOG OVERLAY */}
      {selectedAdminId && currentAdminSelectedComplaint && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isHi ? 'प्रशासनिक नियंत्रण एवं प्रेषण पैनल' : 'Admin Override Dispatch Panel'}
          onClick={() => setSelectedAdminId(null)}
          className="fixed inset-0 z-50 bg-[#0F1B2D]/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#E5E7EB] rounded-2xl w-full max-w-lg p-6 shadow-2xl relative space-y-6"
          >
            
            {/* Modal header */}
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <span className="text-[9px] font-mono text-slate-400 font-bold block uppercase tracking-wider">
                  {isHi ? 'प्रशासनिक नियंत्रण एवं प्रेषण पैनल' : 'ADMIN OVERRIDE DISPATCH PANEL'}
                </span>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  {isHi ? `टिकट ${currentAdminSelectedComplaint.id} में बदलाव` : `Overriding Ticket ${currentAdminSelectedComplaint.id}`}
                </h3>
              </div>
              <button
                onClick={() => setSelectedAdminId(null)}
                className="p-1 rounded-full hover:bg-slate-100 text-[#0F1B2D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={(e) => handleApplyAdminActions(e, currentAdminSelectedComplaint)} className="space-y-4 text-xs">
              
              {/* Dept assignment */}
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                  {isHi ? 'विभाग / ब्यूरो को भेजें' : 'Route to Bureau / Department'}
                </label>
                <select
                  value={assignDeptId}
                  onChange={(e) => setAssignDeptId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs text-[#0F172A]"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d.id} value={d.id}>{tDepartment(d.id, language, d.name)}</option>
                  ))}
                </select>
              </div>

              {/* Officer Allocation selection based on matching department */}
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                  {isHi ? 'नियुक्त फील्ड इंजीनियर' : 'Designated Field Engineer'}
                </label>
                <select
                  value={assignOfficerId}
                  onChange={(e) => setAssignOfficerId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs text-[#0F172A]"
                >
                  <option value="">{isHi ? '-- उपलब्ध फील्ड इंजीनियर चुनें --' : '-- Assign Available Field Engineer --'}</option>
                  {OFFICERS.filter((o) => o.departmentId === assignDeptId).map((o) => (
                    <option key={o.id} value={o.id}>{o.name} ({o.status})</option>
                  ))}
                </select>
              </div>

              {/* Priority override */}
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                  {isHi ? 'प्राथमिकता बदलें' : 'Priority Override'}
                </label>
                <select
                  value={overridePriority}
                  onChange={(e) => setOverridePriority(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs text-[#0F172A]"
                >
                  <option value="">{isHi ? 'वर्तमान प्राथमिकता बनाए रखें' : 'Keep current priority'}</option>
                  <option value="low">{tPriority('low', language)}</option>
                  <option value="medium">{tPriority('medium', language)}</option>
                  <option value="high">{tPriority('high', language)}</option>
                  <option value="critical">{tPriority('critical', language)}</option>
                </select>
              </div>

              {/* Internal Auditor notes */}
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                  {isHi ? 'आंतरिक टिप्पणी / एस्केलेशन कारण' : 'Internal Note / Escalation Reason'}
                </label>
                <textarea
                  value={internalNote}
                  onChange={(e) => setInternalNote(e.target.value)}
                  placeholder={
                    isHi
                      ? 'बदलाव का कारण लिखें (जैसे: नागरिक द्वारा प्राथमिकता बढ़ाने का अनुरोध, गलत श्रेणी सुधार)।'
                      : 'Explain why override was applied (e.g. Citizen requested priority escalation, wrong automatic category routing corrected).'
                  }
                  rows={3}
                  className="w-full px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs text-[#0F172A]"
                />
              </div>

              {/* Actions footer */}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedAdminId(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-[#0F1B2D] rounded-lg font-bold uppercase tracking-wider text-[10px]"
                >
                  {isHi ? 'रद्द करें' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#F4511E] hover:bg-[#FF6A2A] text-white rounded-lg font-bold uppercase tracking-wider text-[10px] transition-colors"
                >
                  {isHi ? 'बदलाव सहेजें' : 'Save Override Changes'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}
