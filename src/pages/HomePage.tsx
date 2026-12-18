import React, { useState, useEffect } from 'react';
import DynamicCarousel from '../components/DynamicCarousel';
import RealtimeWorkflowShowcase from '../components/RealtimeWorkflowShowcase';
import { CATEGORIES, Complaint } from '../data/mockData';
import { tCategoryName, tStatus } from '../i18n/translations';
import {
  Search,
  ArrowRight,
  MapPin,
  Clock,
  CheckCircle2,
  FileText,
  Building2,
  TrafficCone,
  Lightbulb,
  Droplet,
  Trash2,
  Shield,
  Grid,
  ChevronRight,
} from 'lucide-react';

interface HomePageProps {
  setPage: (page: string) => void;
  language: 'en' | 'hi';
  complaints: Complaint[];
  setTrackingInput: (id: string) => void;
  setSelectedTrackedId: (id: string) => void;
}

export default function HomePage({
  setPage,
  language,
  complaints,
  setTrackingInput,
  setSelectedTrackedId,
}: HomePageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [trackIdInput, setTrackIdInput] = useState('');
  const [liveStats, setLiveStats] = useState<{
    available: boolean;
    total: number;
    resolved: number;
    inProgress: number;
    resolutionRate: number;
    departmentsCount: number;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/public/stats', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.available && typeof data.total === 'number' && data.total > 0) {
          setLiveStats({
            available: true,
            total: data.total,
            resolved: data.resolved ?? 0,
            inProgress: data.inProgress ?? 0,
            resolutionRate: data.resolutionRate ?? 0,
            departmentsCount: Array.isArray(data.departments) ? data.departments.length : 18,
          });
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // Localization strings
  const content = {
    en: {
      eyebrow: 'CLEANER CITIES. STRONGER COMMUNITIES.',
      heroLine1: 'Your complaint.',
      heroLine2: 'Our responsibility.',
      heroDesc: 'Report local civic issues in your area and help build a better, cleaner and safer community. Raise a complaint, track its progress and see real action.',
      btnRaise: 'Raise a Complaint',
      btnTrack: 'Track a Complaint',
      infoCardTitle: 'A cleaner tomorrow starts with your report.',
      infoCardBody: 'Real issues.\nReal action.\nStronger communities.',
      helpTitle: 'What do you need help with?',
      helpSubtitle: 'Search or choose a category to raise your complaint.',
      searchPlaceholder: 'Search for an issue (e.g. pothole, street light, drainage...)',
      searchBtn: 'Search',
      trackTitle: 'Track your complaint',
      trackSubtitle: 'Enter your complaint ID to see the latest status and updates.',
      trackInputPlaceholder: 'Enter Complaint ID (e.g. SS2025001234)',
      trackBtn: 'Track',
      statRegistered: 'Complaints registered',
      statResolved: 'Resolved',
      statDepts: 'Departments connected',
      statAvgTime: 'Avg. response time',
      sampleIdLabel: 'Complaint ID',
      sampleDate: 'Submitted on 12 Sep 2026',
      sampleCategory: 'Roads & Potholes',
      sampleLoc: 'Parvati Nagar, Dwarka, Delhi',
      sampleSubmitted: 'Submitted',
      sampleAssigned: 'Assigned',
      sampleProgress: 'In Progress',
      sampleResolved: 'Resolved',
      samplePending: 'Pending',
      sampleLastUpdated: 'Last updated',
      sampleTime: '14 Sep 2026, 10:24 AM',
      sampleViewDetails: 'View Details',
    },
    hi: {
      eyebrow: 'स्वच्छ शहर। मजबूत समुदाय।',
      heroLine1: 'आपकी शिकायत।',
      heroLine2: 'हमारी जिम्मेदारी।',
      heroDesc: 'अपने क्षेत्र में स्थानीय नागरिक समस्याओं की रिपोर्ट करें और एक बेहतर, स्वच्छ और सुरक्षित समुदाय बनाने में मदद करें। शिकायत दर्ज करें, इसकी प्रगति को ट्रैक करें और वास्तविक कार्रवाई देखें।',
      btnRaise: 'शिकायत दर्ज करें',
      btnTrack: 'शिकायत ट्रैक करें',
      infoCardTitle: 'एक स्वच्छ कल की शुरुआत आपकी रिपोर्ट से होती है।',
      infoCardBody: 'वास्तविक मुद्दे।\nवास्तविक कार्रवाई।\nमजबूत समुदाय।',
      helpTitle: 'आपको किस सहायता की आवश्यकता है?',
      helpSubtitle: 'अपनी शिकायत दर्ज करने के लिए एक श्रेणी खोजें या चुनें।',
      searchPlaceholder: 'समस्या खोजें (जैसे गड्ढा, स्ट्रीट लाइट...)',
      searchBtn: 'खोजें',
      trackTitle: 'अपनी शिकायत ट्रैक करें',
      trackSubtitle: 'नवीनतम स्थिति देखने के लिए अपनी शिकायत आईडी दर्ज करें।',
      trackInputPlaceholder: 'शिकायत आईडी दर्ज करें (जैसे SS2025001234)',
      trackBtn: 'ट्रैक',
      statRegistered: 'कुल दर्ज शिकायतें',
      statResolved: 'सफलतापूर्वक हल',
      statDepts: 'संबद्ध सरकारी विभाग',
      statAvgTime: 'औसत समाधान समय',
      sampleIdLabel: 'शिकायत आईडी',
      sampleDate: '12 सितंबर 2026 को दर्ज',
      sampleCategory: 'सड़कें और गड्ढे',
      sampleLoc: 'पार्वती नगर, द्वारका, दिल्ली',
      sampleSubmitted: 'दर्ज',
      sampleAssigned: 'सौंपी गई',
      sampleProgress: 'कार्य प्रगति पर',
      sampleResolved: 'समाधान पूर्ण',
      samplePending: 'लंबित',
      sampleLastUpdated: 'अंतिम अपडेट',
      sampleTime: '14 सितंबर 2026, सुबह 10:24',
      sampleViewDetails: 'विवरण देखें',
    },
  }[language];

  const categoryTranslations: Record<string, { hi: { name: string; desc: string } }> = {
    roads_potholes: { hi: { name: 'सड़कें और गड्ढे', desc: 'सड़क मरम्मत, गड्ढे और फुटपाथ' } },
    street_lights: { hi: { name: 'स्ट्रीट लाइट्स', desc: 'खराब या बंद स्ट्रीट लाइट' } },
    water_drainage: { hi: { name: 'पानी और जल निकासी', desc: 'पानी की सप्लाई, लीकेज, सीवर ओवरफ्लो' } },
    garbage_sanitation: { hi: { name: 'कचरा और स्वच्छता', desc: 'कचरा उठाव और सार्वजनिक सफाई' } },
    public_safety: { hi: { name: 'सार्वजनिक सुरक्षा', desc: 'अतिक्रमण और खुले खतरे' } },
    other_issue: { hi: { name: 'अन्य नागरिक मुद्दे', desc: 'कोई अन्य नगर निगम समस्या' } },
  };

  // Map category icon names to Lucide icons
  const getCategoryIcon = (iconName: string) => {
    switch (iconName) {
      case 'Road':
        return <TrafficCone className="w-5 h-5 shrink-0" />;
      case 'Lightbulb':
        return <Lightbulb className="w-5 h-5 shrink-0" />;
      case 'Droplet':
        return <Droplet className="w-5 h-5 shrink-0" />;
      case 'Trash':
        return <Trash2 className="w-5 h-5 shrink-0" />;
      case 'Shield':
        return <Shield className="w-5 h-5 shrink-0" />;
      default:
        return <Grid className="w-5 h-5 shrink-0" />;
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const query = searchQuery.toLowerCase().trim();

    const keywordMap: Array<{ id: string; pattern: RegExp }> = [
      { id: 'roads_potholes', pattern: /(pothole|road|footpath|asphalt|गड्ढ|सड़क|फुटपाथ)/ },
      { id: 'street_lights', pattern: /(light|lamp|electric|wire|pole|spark|स्ट्रीट|लाइट|बत्ती|बिजली|तार|खंभ)/ },
      { id: 'water_drainage', pattern: /(water|drain|sewage|sewer|manhole|leak|पानी|जल|नाली|सीवर|मेनहोल|रिसाव)/ },
      { id: 'garbage_sanitation', pattern: /(garbage|waste|trash|sanitation|clean|कूड़ा|कचरा|सफाई|गंदगी)/ },
      { id: 'public_safety', pattern: /(safety|encroach|hazard|park|सुरक्षा|अतिक्रमण|खतरा|पार्क)/ },
    ];

    const matchedByKeyword = keywordMap.find((entry) => entry.pattern.test(query));
    const matched =
      CATEGORIES.find((c) => {
        const hiMeta = categoryTranslations[c.id]?.hi;
        return (
          c.name.toLowerCase().includes(query) ||
          c.description.toLowerCase().includes(query) ||
          c.subcategories.some((s) => s.toLowerCase().includes(query)) ||
          Boolean(hiMeta && (hiMeta.name.toLowerCase().includes(query) || hiMeta.desc.toLowerCase().includes(query)))
        );
      }) || (matchedByKeyword ? CATEGORIES.find((c) => c.id === matchedByKeyword.id) : undefined);

    if (matched) {
      sessionStorage.setItem('preselected_category_id', matched.id);
      setPage('raise');
    } else {
      sessionStorage.setItem('preselected_category_id', 'other_issue');
      setPage('raise');
    }
  };

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackIdInput.trim()) return;
    setTrackingInput(trackIdInput.trim());
    setSelectedTrackedId(trackIdInput.trim());
    setPage('track');
  };

  const handleDirectTrack = (id: string) => {
    setTrackingInput(id);
    setSelectedTrackedId(id);
    setPage('track');
  };

  const featuredComplaint = complaints[0] || null;
  const featuredStage = (() => {
    const s = featuredComplaint?.status;
    if (s === 'Resolved' || s === 'Closed') return 3;
    if (s === 'In Progress' || s === 'Escalated') return 2;
    if (s === 'Assigned') return 1;
    return 0;
  })();
  const featuredCatObj = CATEGORIES.find((c) => c.id === featuredComplaint?.categoryId);
  const featuredProgressPct = featuredStage === 3 ? '76%' : featuredStage === 2 ? '50%' : featuredStage === 1 ? '25%' : '0%';

  return (
    <div className="space-y-10 pb-16 bg-[#F8FAFC]">
      
      {/* 1. HERO SECTION */}
      <section className="relative bg-white border-b border-[#E5E7EB] pt-8 pb-14 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            
            {/* Hero Left Content */}
            <div className="lg:col-span-5 space-y-6">
              <span className="text-[10px] font-bold tracking-widest text-[#64748B] block uppercase">
                {content.eyebrow}
              </span>
              <h1 className="text-5xl sm:text-6xl font-extrabold tracking-tight text-[#0F1B2D] leading-[1.1]">
                {content.heroLine1}
                <span className="block text-[#F4511E] mt-1">{content.heroLine2}</span>
              </h1>
              <p className="text-[15px] text-[#64748B] leading-relaxed max-w-lg">
                {content.heroDesc}
              </p>
              
              <div className="flex flex-col sm:flex-row gap-4 pt-2">
                <button
                  onClick={() => setPage('raise')}
                  className="flex items-center justify-center gap-2 bg-[#F4511E] hover:bg-[#FF6A2A] text-white px-6 py-4 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shadow-xs"
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                  {content.btnRaise} &rarr;
                </button>
                <button
                  onClick={() => {
                    const el = document.getElementById('tracking-section');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="flex items-center justify-center gap-2 border border-[#E5E7EB] bg-white hover:bg-slate-50 text-[#0F172A] px-6 py-4 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shadow-xs"
                >
                  <Search className="w-4 h-4 text-[#64748B]" />
                  {content.btnTrack}
                </button>
              </div>
            </div>

            {/* Hero Right Visual: Full-Width Dynamic Process Showcase */}
            <div className="lg:col-span-7 min-h-[410px] h-auto rounded-2xl overflow-hidden border border-[#E5E7EB] bg-white shadow-xl shadow-slate-200/50">
              <DynamicCarousel language={language} />
            </div>

          </div>
        </div>
      </section>

      {/* 2. REAL-TIME RESOLUTION WORKFLOW ENGINE SHOWCASE */}
      <RealtimeWorkflowShowcase
        language={language}
        onRaiseClick={() => setPage('raise')}
        onTrackClick={() => {
          const el = document.getElementById('tracking-section');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }}
      />

      {/* 3. COMPLAINT CATEGORY SECTION (Matches Reference proportions) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8 pb-6 border-b border-slate-100">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F1B2D]">
                {content.helpTitle}
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-1">
                {content.helpSubtitle}
              </p>
            </div>
            
            {/* Elegant Row-aligned Search for Desktop */}
            <form onSubmit={handleSearch} className="w-full lg:max-w-xl flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={content.searchPlaceholder}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#F4511E] focus:bg-white transition-all text-[#0F172A]"
                />
              </div>
              <button
                type="submit"
                className="bg-[#F4511E] hover:bg-[#FF6A2A] text-white px-6 py-3 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shrink-0"
              >
                {content.searchBtn}
              </button>
            </form>
          </div>

          {/* Grid of Categories matching exact reference colors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            {CATEGORIES.map((category) => {
              let categoryBg = 'bg-slate-50';
              let categoryText = 'text-slate-700';
              let categoryBorder = 'border-slate-200';

              if (category.id === 'roads_potholes') {
                categoryBg = 'bg-[#FFF8F6]';
                categoryText = 'text-[#F4511E]';
                categoryBorder = 'border-[#FFF0EC]';
              } else if (category.id === 'street_lights') {
                categoryBg = 'bg-[#FFFDF5]';
                categoryText = 'text-[#F59E0B]';
                categoryBorder = 'border-[#FFFBEB]';
              } else if (category.id === 'water_drainage') {
                categoryBg = 'bg-[#F5F8FF]';
                categoryText = 'text-[#2563EB]';
                categoryBorder = 'border-[#EEF2FF]';
              } else if (category.id === 'garbage_sanitation') {
                categoryBg = 'bg-[#F4FDF7]';
                categoryText = 'text-[#16A34A]';
                categoryBorder = 'border-[#ECFDF5]';
              } else if (category.id === 'public_safety') {
                categoryBg = 'bg-[#FFF5F5]';
                categoryText = 'text-[#DC2626]';
                categoryBorder = 'border-[#FEE2E2]';
              }

              return (
                <button
                  key={category.id}
                  onClick={() => {
                    sessionStorage.setItem('preselected_category_id', category.id);
                    setPage('raise');
                  }}
                  className={`flex flex-col justify-between text-left p-6 rounded-xl border bg-white hover:border-[#F4511E] hover:shadow-xs transition-all duration-150 group h-40`}
                >
                  <div className={`p-2 rounded-lg border ${categoryBg} ${categoryText} ${categoryBorder} w-fit`}>
                    {getCategoryIcon(category.icon)}
                  </div>
                  <div className="space-y-1 mt-4">
                    <h3 className="font-extrabold text-xs text-[#0F1B2D] leading-snug flex items-center justify-between w-full">
                      <span>{language === 'hi' && categoryTranslations[category.id] ? categoryTranslations[category.id].hi.name : category.name}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#F4511E] group-hover:translate-x-0.5 transition-all" />
                    </h3>
                    <p className="text-[10px] text-[#64748B] leading-tight line-clamp-2">
                      {language === 'hi' && categoryTranslations[category.id] ? categoryTranslations[category.id].hi.desc : category.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. TRACK COMPLAINT SECTION */}
      <section id="tracking-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F1B2D]">
                {content.trackTitle}
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-1">
                {content.trackSubtitle}
              </p>
            </div>

            <div className="w-full lg:max-w-xl space-y-2">
              <form onSubmit={handleTrackSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <FileText className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={trackIdInput}
                    onChange={(e) => setTrackIdInput(e.target.value)}
                    placeholder={content.trackInputPlaceholder}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs font-mono focus:outline-none focus:border-[#F4511E] text-[#0F172A]"
                  />
                </div>
                <button
                  type="submit"
                  className="bg-[#F4511E] hover:bg-[#FF6A2A] text-white px-6 py-3 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shrink-0"
                >
                  {content.trackBtn}
                </button>
              </form>
              {complaints.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="text-slate-400 font-semibold">
                    {language === 'hi' ? 'त्वरित जांच:' : 'Quick inspect:'}
                  </span>
                  {complaints.slice(0, 3).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleDirectTrack(item.id)}
                      className="font-mono font-bold text-[#0F1B2D] bg-slate-100 hover:bg-orange-50 hover:text-[#F4511E] px-2 py-0.5 rounded border border-slate-200 transition-colors"
                    >
                      {item.id}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Live Featured Complaint Status Preview Card */}
          <div className="border border-slate-200 rounded-xl bg-[#FFFDFB]/40 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            
            {/* Col 1: Complaint ID (2 cols) */}
            <div className="lg:col-span-2 space-y-1">
              <span className="text-[10px] text-[#64748B] font-medium block">{content.sampleIdLabel}</span>
              <p className="font-mono text-sm font-extrabold text-[#0F172A] tracking-wider">
                {featuredComplaint ? featuredComplaint.id : 'SS2025012343'}
              </p>
              <span className="text-[10px] text-slate-400 block">
                {featuredComplaint
                  ? `${language === 'hi' ? 'दर्ज:' : 'Filed'} ${new Date(featuredComplaint.createdAt).toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
                  : content.sampleDate}
              </span>
            </div>

            {/* Col 2: Category (2 cols) */}
            <div className="lg:col-span-2 flex items-center gap-3">
              <div className="p-3 bg-[#FFF3EE] border border-[#FFE7DD] rounded-lg text-[#F4511E]">
                {getCategoryIcon(featuredCatObj?.icon || 'Road')}
              </div>
              <div className="space-y-0.5 min-w-0">
                <h4 className="font-extrabold text-xs text-[#0F1B2D] truncate">
                  {featuredComplaint
                    ? tCategoryName(featuredComplaint.categoryId, language, featuredCatObj?.name || content.sampleCategory)
                    : content.sampleCategory}
                </h4>
                <p className="text-[10px] text-[#64748B] font-medium flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 text-[#F4511E] shrink-0" />
                  <span className="truncate">{featuredComplaint ? featuredComplaint.address : content.sampleLoc}</span>
                </p>
              </div>
            </div>

            {/* Col 3: Status Timeline (5 cols) */}
            <div className="lg:col-span-5 py-2">
              <div className="grid grid-cols-4 relative items-center">
                {/* Horizontal progress connector lines */}
                <div className="absolute top-2.5 left-[12%] right-[12%] h-0.5 bg-slate-200 -z-1" />
                <div
                  className="absolute top-2.5 left-[12%] h-0.5 bg-[#16A34A] -z-1 transition-all duration-300"
                  style={{ width: featuredProgressPct }}
                />

                {[
                  { label: content.sampleSubmitted, idx: 0 },
                  { label: content.sampleAssigned, idx: 1 },
                  { label: content.sampleProgress, idx: 2 },
                  { label: content.sampleResolved, idx: 3 },
                ].map((node) => {
                  const isDone = featuredStage > node.idx || (node.idx === 3 && featuredStage === 3);
                  const isCurrent = featuredStage === node.idx && !(node.idx === 3 && featuredStage === 3);
                  return (
                    <div
                      key={node.idx}
                      className={`flex flex-col items-center text-center ${
                        !isDone && !isCurrent ? 'opacity-40' : ''
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border-2 shadow-xs ${
                          isDone
                            ? 'bg-[#16A34A] text-white border-white'
                            : isCurrent
                            ? 'bg-white border-[#16A34A]'
                            : 'bg-slate-200 border-slate-300'
                        }`}
                      >
                        {isDone ? '✓' : isCurrent ? <span className="w-2 h-2 rounded-full bg-[#16A34A]" /> : null}
                      </div>
                      <span
                        className={`text-[10px] font-bold mt-1.5 ${
                          isDone || isCurrent ? 'text-[#0F1B2D]' : 'text-slate-500'
                        }`}
                      >
                        {node.label}
                      </span>
                      <span className="text-[9px] text-slate-400 font-mono">
                        {isDone
                          ? language === 'hi' ? 'पूर्ण' : 'Done'
                          : isCurrent
                          ? language === 'hi' ? 'सक्रिय' : 'Active'
                          : content.samplePending}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Col 4: Status Indicator (2 cols) */}
            <div className="lg:col-span-2 flex flex-col items-start lg:items-end gap-1 text-left lg:text-right border-t lg:border-t-0 lg:border-l border-slate-100 pt-3 lg:pt-0 lg:pl-4">
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                {featuredComplaint ? tStatus(featuredComplaint.status, language) : content.sampleProgress}
              </div>
              <span className="text-[9px] text-[#64748B]">{content.sampleLastUpdated}</span>
              <span className="text-[10px] font-extrabold text-[#0F172A]">
                {featuredComplaint
                  ? new Date(featuredComplaint.updatedAt).toLocaleString(language === 'hi' ? 'hi-IN' : 'en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : content.sampleTime}
              </span>
            </div>

            {/* Col 5: Action Button (1 col) */}
            <div className="lg:col-span-1 text-right">
              <button
                type="button"
                onClick={() => handleDirectTrack(featuredComplaint ? featuredComplaint.id : 'SS2025012343')}
                className="w-full lg:w-auto inline-flex items-center justify-center gap-1.5 bg-white border border-[#E5E7EB] hover:bg-slate-50 px-4 py-2 rounded-lg text-xs font-bold text-[#0F172A] shadow-xs transition-colors whitespace-nowrap"
              >
                {content.sampleViewDetails} &rarr;
              </button>
            </div>

          </div>
        </div>
      </section>

      {/* 4. CIVIC IMPACT PLEDGE BANNER */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative bg-gradient-to-r from-[#0F1B2D] via-slate-900 to-[#182635] border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl overflow-hidden">
          <div className="absolute -top-16 -right-16 w-64 h-64 bg-[#F4511E] rounded-full blur-3xl opacity-20 pointer-events-none" />
          <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-white/10 border border-white/10 rounded-xl flex items-center justify-center text-[#FF6A2A] shrink-0 shadow-inner">
                <Shield className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg sm:text-xl font-extrabold text-white leading-tight">
                  {content.infoCardTitle}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 font-medium leading-relaxed max-w-2xl">
                  {content.infoCardBody.replace(/\n/g, '  •  ')}
                </p>
              </div>
            </div>
            <button
              onClick={() => setPage('raise')}
              className="inline-flex items-center gap-2 bg-[#F4511E] hover:bg-[#FF6A2A] text-white px-5 py-3 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shrink-0 shadow-sm"
            >
              <span>{content.btnRaise}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 5. STATISTICS STRIP */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-xs">
          {liveStats?.available && (
            <div className="flex justify-end mb-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {language === 'hi' ? 'लाइव डेटाबेस आँकड़े' : 'Live Registry Stats'}
              </span>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-100">
            
            {/* Stat Item 1 */}
            <div className="flex items-center gap-4 py-3 md:py-0 md:pl-6 first:pl-0">
              <div className="p-3 bg-[#FFF3EE] rounded-lg text-[#F4511E]">
                <FileText className="w-5 h-5 shrink-0" />
              </div>
              <div>
                <p className="text-xl font-extrabold font-mono text-[#0F172A] tabular-nums leading-none">
                  {liveStats?.available ? liveStats.total.toLocaleString('en-IN') : '12,482'}
                </p>
                <p className="text-[11px] text-[#64748B] font-semibold mt-1">{content.statRegistered}</p>
              </div>
            </div>

            {/* Stat Item 2 */}
            <div className="flex items-center gap-4 py-3 md:py-0 md:pl-6">
              <div className="p-3 bg-emerald-50 rounded-lg text-[#16A34A]">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
              </div>
              <div>
                <p className="text-xl font-extrabold font-mono text-[#0F172A] tabular-nums leading-none">
                  {liveStats?.available ? liveStats.resolved.toLocaleString('en-IN') : '9,215'}
                </p>
                <p className="text-[11px] text-[#64748B] font-semibold mt-1">{content.statResolved}</p>
              </div>
            </div>

            {/* Stat Item 3 */}
            <div className="flex items-center gap-4 py-3 md:py-0 md:pl-6">
              <div className="p-3 bg-blue-50 rounded-lg text-[#2563EB]">
                <Building2 className="w-5 h-5 shrink-0" />
              </div>
              <div>
                <p className="text-xl font-extrabold font-mono text-[#0F172A] tabular-nums leading-none">
                  {liveStats?.available ? liveStats.departmentsCount : 18}
                </p>
                <p className="text-[11px] text-[#64748B] font-semibold mt-1">{content.statDepts}</p>
              </div>
            </div>

            {/* Stat Item 4 */}
            <div className="flex items-center gap-4 py-3 md:py-0 md:pl-6">
              <div className="p-3 bg-amber-50 rounded-lg text-[#F59E0B]">
                <Clock className="w-5 h-5 shrink-0" />
              </div>
              <div>
                <p className="text-xl font-extrabold font-mono text-[#0F172A] tabular-nums leading-none">
                  {liveStats?.available
                    ? `${liveStats.resolutionRate}%`
                    : language === 'hi'
                    ? '2.4 दिन'
                    : '2.4 days'}
                </p>
                <p className="text-[11px] text-[#64748B] font-semibold mt-1">
                  {liveStats?.available
                    ? language === 'hi'
                      ? 'निपटान दर'
                      : 'Resolution rate'
                    : content.statAvgTime}
                </p>
              </div>
            </div>

          </div>
        </div>
      </section>

    </div>
  );
}
