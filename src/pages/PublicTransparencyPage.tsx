import React, { useState, useEffect, Suspense, lazy } from 'react';
import toast from 'react-hot-toast';
import { downloadCsv } from '../lib/csv';
import {
  ShieldCheck,
  TrendingUp,
  CheckCircle2,
  Clock,
  AlertOctagon,
  MapPin,
  Download,
  Printer,
  ArrowRight,
  Award,
  Building2,
} from 'lucide-react';
import ChartCard from '../components/ChartCard';
import SpeakButton from '../components/SpeakButton';
import { CATEGORIES, DEPARTMENTS, WARDS, type Complaint } from '../data/mockData';
import { tCategoryName, tDepartment, tWard } from '../i18n/translations';

const InteractiveMap = lazy(() => import('../components/InteractiveMap'));

interface PublicTransparencyPageProps {
  complaints: Complaint[];
  language?: 'en' | 'hi';
  setPage: (page: string) => void;
}

interface LivePublicStats {
  available: boolean;
  total: number;
  resolved: number;
  inProgress: number;
  escalated: number;
  resolutionRate: number;
  departments: Array<{ id: string; code: string; name: string; count: number }>;
  cachedAt?: string;
}

export default function PublicTransparencyPage({
  complaints,
  language = 'en',
  setPage,
}: PublicTransparencyPageProps) {
  const isHi = language === 'hi';
  const [selectedWardId, setSelectedWardId] = useState('');
  const [liveStats, setLiveStats] = useState<LivePublicStats | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/public/stats', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.available && typeof data.total === 'number' && data.total > 0) {
          setLiveStats(data);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // Compute local metrics as seamless fallback when DB is paused
  const localTotal = complaints.length;
  const localResolved = complaints.filter((c) => c.status === 'Resolved' || c.status === 'Closed').length;
  const localInProgress = complaints.filter((c) => c.status === 'In Progress' || c.status === 'Assigned').length;
  const localEscalated = complaints.filter((c) => c.status === 'Escalated' || c.slaBreached).length;

  const totalCount = liveStats ? liveStats.total : localTotal;
  const resolvedCount = liveStats ? liveStats.resolved : localResolved;
  const inProgressCount = liveStats ? liveStats.inProgress : localInProgress;
  const escalatedCount = liveStats ? liveStats.escalated : localEscalated;
  const resolutionRate = liveStats
    ? liveStats.resolutionRate
    : totalCount > 0
    ? Math.round((resolvedCount / totalCount) * 100)
    : 0;

  // Charts
  const wardLoadData = WARDS.map((w) => ({
    label: tWard(w.id, language, w.name),
    value: complaints.filter((c) => c.wardId === w.id).length,
    color: '#2563EB',
  }));

  const categoryShareData = CATEGORIES.map((cat) => {
    const colorMap: Record<string, string> = {
      roads_potholes: '#F4511E',
      street_lights: '#F59E0B',
      water_drainage: '#3B82F6',
      garbage_sanitation: '#10B981',
      public_safety: '#EF4444',
      other_issue: '#64748B',
    };
    return {
      label: tCategoryName(cat.id, language, cat.name),
      value: complaints.filter((c) => c.categoryId === cat.id).length,
      color: colorMap[cat.id] || '#2563EB',
    };
  });

  // Public Department Accountability Table
  const nowTs = Date.now();
  const departmentScorecard = DEPARTMENTS.map((dept) => {
    const deptItems = complaints.filter((c) => c.departmentId === dept.id);
    const total = deptItems.length;
    const resolved = deptItems.filter((c) => c.status === 'Resolved' || c.status === 'Closed').length;
    const active = total - resolved;
    const withinSla = deptItems.filter((c) => {
      const deadline = new Date(c.slaDeadline).getTime();
      if (c.status === 'Resolved' || c.status === 'Closed') {
        const doneAt = new Date(c.resolutionProof?.resolvedAt || c.updatedAt).getTime();
        return doneAt <= deadline;
      }
      return !c.slaBreached && nowTs <= deadline;
    }).length;
    const slaPct = total > 0 ? Math.round((withinSla / total) * 100) : 100;
    const resPct = total > 0 ? Math.round((resolved / total) * 100) : 0;
    return {
      id: dept.id,
      name: tDepartment(dept.id, language, dept.name),
      headName: dept.headName,
      total,
      resolved,
      active,
      slaPct,
      resPct,
    };
  }).sort((a, b) => b.slaPct - a.slaPct || b.resolved - a.resolved);

  const handleExportOpenDataCsv = () => {
    const headers = isHi
      ? ['रैंक', 'विभाग', 'विभाग प्रमुख', 'कुल शिकायतें', 'समाधान पूर्ण', 'सक्रिय लंबित', 'समाधान दर %', 'SLA अनुपालन %']
      : ['Rank', 'Department', 'Department Head', 'Total Grievances', 'Resolved', 'Active Backlog', 'Resolution Rate %', 'SLA Compliance %'];
    const rows = departmentScorecard.map((d, idx) => [
      idx + 1,
      d.name,
      d.headName,
      d.total,
      d.resolved,
      d.active,
      `${d.resPct}%`,
      `${d.slaPct}%`,
    ]);
    downloadCsv(`samadhan-setu-public-transparency-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    toast.success(isHi ? '✓ सार्वजनिक ओपन डेटा CSV डाउनलोड हो गया!' : '✓ Public Open Data CSV downloaded!');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10 text-xs">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0F1B2D] via-slate-900 to-[#182635] text-white rounded-2xl p-6 sm:p-8 border-b-4 border-[#F4511E] shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#FF8A50] text-[10px] font-extrabold uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" />
              {isHi ? 'खुला नागरिक डेटा एवं जवाबदेही पोर्टल' : 'OPEN CIVIC DATA & ACCOUNTABILITY'}
            </span>
            {liveStats?.available && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {isHi ? 'लाइव डेटाबेस सिंक' : 'Live DB Registry'}
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {isHi ? 'सार्वजनिक पारदर्शिता एवं वार्ड स्कोरकार्ड' : 'Public Transparency & Ward Scorecard'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {isHi
              ? 'नागरिकों, RWA और पत्रकारों के लिए रियल-टाइम नगर निगम प्रदर्शन आँकड़े, विभागवार SLA अनुपालन और लाइव समस्या हॉटस्पॉट मानचित्र—बिना किसी लॉगिन के।'
              : 'Real-time municipal performance metrics, department SLA compliance, and live civic hotspot mapping—openly accessible to citizens, RWAs, and journalists without login.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 print:hidden">
          <SpeakButton
            language={language}
            labelEn="Listen Summary"
            labelHi="सारांश सुनें"
            className="!bg-white/10 !text-white !border-white/20 hover:!bg-white/20"
            text={
              isHi
                ? `समाधान सेतु सार्वजनिक पारदर्शिता रिपोर्ट। कुल ${totalCount} शिकायतें दर्ज हुईं, जिनमें से ${resolvedCount} यानी ${resolutionRate} प्रतिशत हल हो चुकी हैं। ${inProgressCount} शिकायतों पर काम चल रहा है और ${escalatedCount} शिकायतें उच्च स्तर पर भेजी गई हैं।`
                : `Samadhan Setu Public Transparency Report. Out of ${totalCount} total logged grievances, ${resolvedCount} have been resolved, a resolution rate of ${resolutionRate} percent. ${inProgressCount} are currently in progress and ${escalatedCount} are escalated.`
            }
          />
          <button
            type="button"
            onClick={handleExportOpenDataCsv}
            className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white border border-white/15 px-4 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[11px] transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#FF8A50]" />
            <span>{isHi ? 'ओपन डेटा CSV' : 'Open Data CSV'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white border border-white/15 px-4 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[11px] transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#FF8A50]" />
            <span>{isHi ? 'प्रिंट / PDF' : 'Print / PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => setPage('raise')}
            className="inline-flex items-center gap-1.5 bg-[#F4511E] hover:bg-[#FF6A2A] text-white px-5 py-2.5 rounded-xl font-bold uppercase tracking-wider text-[11px] transition-colors shadow-xs"
          >
            <span>{isHi ? 'शिकायत दर्ज करें' : 'Report an Issue'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Top 4 Public KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              {isHi ? 'कुल दर्ज शिकायतें' : 'Total Logged'}
            </p>
            <p className="text-2xl sm:text-3xl font-mono font-black text-[#0F1B2D] mt-1 tabular-nums">{totalCount}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-[#0F1B2D]">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              {isHi ? 'सफलतापूर्वक हल' : 'Verified Resolved'}
            </p>
            <p className="text-2xl sm:text-3xl font-mono font-black text-emerald-600 mt-1 tabular-nums">
              {resolvedCount}{' '}
              <span className="text-xs font-bold text-emerald-700">({resolutionRate}%)</span>
            </p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              {isHi ? 'सक्रिय कार्य प्रगति पर' : 'Active In Progress'}
            </p>
            <p className="text-2xl sm:text-3xl font-mono font-black text-blue-600 mt-1 tabular-nums">{inProgressCount}</p>
          </div>
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-100 text-blue-600">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-red-200/80 rounded-2xl p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-red-700">
              {isHi ? 'एस्केलेटेड / ध्यान आवश्यक' : 'Escalated / Attention'}
            </p>
            <p className="text-2xl sm:text-3xl font-mono font-black text-red-600 mt-1 tabular-nums">{escalatedCount}</p>
          </div>
          <div className="p-3 rounded-xl bg-red-50 border border-red-100 text-red-600">
            <AlertOctagon className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Ward & Category Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard
          title={isHi ? 'वार्डवार नागरिक शिकायत भार' : 'Ward-Wise Civic Grievance Load'}
          type="bar"
          data={wardLoadData}
          language={language}
        />
        <ChartCard
          title={isHi ? 'श्रेणी के अनुसार समस्या वितरण' : 'Civic Issue Share by Category'}
          type="donut"
          data={categoryShareData}
          language={language}
        />
      </div>

      {/* Live Public Hotspot Map */}
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#0F1B2D] flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#F4511E]" />
              {isHi ? 'सार्वजनिक लाइव हॉटस्पॉट एवं हीटमैप' : 'Public Live Grievance Hotspot & Heatmap'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isHi
                ? 'किसी विशिष्ट वार्ड का चयन करें या प्राथमिकता के आधार पर सक्रिय नागरिक समस्याएँ फ़िल्टर करें।'
                : 'Filter active neighborhood issues by ward or priority, or toggle the density heatmap.'}
            </p>
          </div>
          <select
            value={selectedWardId}
            onChange={(e) => setSelectedWardId(e.target.value)}
            aria-label={isHi ? 'वार्ड फ़िल्टर' : 'Filter by ward'}
            className="px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs font-semibold text-slate-700"
          >
            <option value="">{isHi ? 'सभी वार्ड दिखाएँ' : 'All Wards'}</option>
            {WARDS.map((w) => (
              <option key={w.id} value={w.id}>
                {tWard(w.id, language, w.name)}
              </option>
            ))}
          </select>
        </div>

        <div className="h-[360px] rounded-xl overflow-hidden">
          <Suspense
            fallback={
              <div className="h-full flex items-center justify-center bg-slate-50 text-slate-500 text-xs font-bold">
                {isHi ? 'सार्वजनिक मानचित्र लोड हो रहा है...' : 'Loading public civic map...'}
              </div>
            }
          >
            <InteractiveMap
              interactive={false}
              highlightWardId={selectedWardId || undefined}
              language={language}
            />
          </Suspense>
        </div>
      </div>

      {/* Department Accountability Leaderboard */}
      <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden shadow-xs">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[#0F1B2D] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#F4511E]" />
              {isHi ? 'विभागवार सार्वजनिक जवाबदेही रैंकिंग' : 'Department Public Accountability Leaderboard'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isHi
                ? 'नागरिक चार्टर SLA समय-सीमा अनुपालन के आधार पर रैंक किया गया।'
                : 'Ranked live by Citizen Charter SLA compliance and verified complaint resolution.'}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[10px] uppercase font-extrabold text-slate-500 tracking-wider">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">{isHi ? 'नगर निगम विभाग' : 'Municipal Department'}</th>
                <th className="py-3 px-4 text-center">{isHi ? 'कुल' : 'Total'}</th>
                <th className="py-3 px-4 text-center">{isHi ? 'हल' : 'Resolved'}</th>
                <th className="py-3 px-4 text-center">{isHi ? 'लंबित' : 'Active'}</th>
                <th className="py-3 px-4">{isHi ? 'SLA अनुपालन दर' : 'SLA Compliance'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {departmentScorecard.map((dept, index) => (
                <tr key={dept.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-4 font-mono font-extrabold text-[#F4511E]">#{index + 1}</td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                      <div>
                        <p className="font-bold text-[#0F1B2D]">{dept.name}</p>
                        <p className="text-[10px] text-slate-500">{dept.headName}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-center font-mono font-bold text-[#0F1B2D]">{dept.total}</td>
                  <td className="py-3.5 px-4 text-center font-mono font-bold text-emerald-600">{dept.resolved}</td>
                  <td className="py-3.5 px-4 text-center font-mono font-bold text-amber-600">{dept.active}</td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden max-w-[140px]">
                        <div
                          className={`h-full rounded-full ${
                            dept.slaPct >= 85 ? 'bg-emerald-500' : dept.slaPct >= 65 ? 'bg-amber-500' : 'bg-red-500'
                          }`}
                          style={{ width: `${dept.slaPct}%` }}
                        />
                      </div>
                      <span className="font-mono font-extrabold text-[#0F1B2D] tabular-nums">{dept.slaPct}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
