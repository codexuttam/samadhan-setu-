import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import toast, { Toaster } from 'react-hot-toast';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ErrorBoundary from './components/ErrorBoundary';
import CivicConciergeChat, { ConciergePrefill } from './components/CivicConciergeChat';
import LanguagePreferenceModal from './components/LanguagePreferenceModal';
import { authorityLogout, authorityMe, type AuthorityProfile } from './lib/api';
import { flushOfflineQueue, getPendingCount } from './lib/offlineQueue';

// Pages (HomePage eager for immediate first paint, secondary routes lazy-loaded)
import HomePage from './pages/HomePage';
const RaiseComplaintPage = lazy(() => import('./pages/RaiseComplaintPage'));
const CitizenDashboard = lazy(() => import('./pages/CitizenDashboard'));
const OfficerPortal = lazy(() => import('./pages/OfficerPortal'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const ComplaintDetailsPage = lazy(() => import('./pages/ComplaintDetailsPage'));
const HowItWorksPage = lazy(() => import('./pages/HowItWorksPage'));
const HelpPage = lazy(() => import('./pages/HelpPage'));
const AuthorityAuthPage = lazy(() => import('./pages/AuthorityAuthPage'));
const SecureVerificationPage = lazy(() => import('./pages/SecureVerificationPage'));
const PublicTransparencyPage = lazy(() => import('./pages/PublicTransparencyPage'));

// Data Layer
import {
  Complaint,
  ComplaintUpdate,
  Feedback,
  Notification,
  INITIAL_COMPLAINTS,
  INITIAL_UPDATES,
  INITIAL_FEEDBACKS,
  INITIAL_NOTIFICATIONS,
  loadState,
  saveState,
} from './data/mockData';

import { Bell, ShieldAlert, Sparkles, X, Contrast } from 'lucide-react';

const PAGE_TITLES: Record<string, { en: string; hi: string }> = {
  home: { en: 'Samadhan Setu — A Stronger Community Together', hi: 'समाधान सेतु — एक साथ, मजबूत समुदाय' },
  raise: { en: 'Raise a Complaint — Samadhan Setu', hi: 'शिकायत दर्ज करें — समाधान सेतु' },
  track: { en: 'Track Complaint — Samadhan Setu', hi: 'शिकायत ट्रैक करें — समाधान सेतु' },
  'how-it-works': { en: 'How It Works — Samadhan Setu', hi: 'यह कैसे काम करता है — समाधान सेतु' },
  help: { en: 'Help & Emergency Helplines — Samadhan Setu', hi: 'सहायता व आपातकालीन नंबर — समाधान सेतु' },
  transparency: { en: 'Public Transparency & Scorecard — Samadhan Setu', hi: 'सार्वजनिक पारदर्शिता स्कोरकार्ड — समाधान सेतु' },
  dashboard: { en: 'My Grievances — Samadhan Setu', hi: 'मेरी शिकायतें — समाधान सेतु' },
  'officer-portal': { en: 'Field Officer Portal — Samadhan Setu', hi: 'क्षेत्रीय अधिकारी पोर्टल — समाधान सेतु' },
  'dept-portal': { en: 'Department Dashboard — Samadhan Setu', hi: 'विभाग डैशबोर्ड — समाधान सेतु' },
  'admin-portal': { en: 'Admin Command Center — Samadhan Setu', hi: 'एडमिन कमांड सेंटर — समाधान सेतु' },
  'authority-login': { en: 'Authority Login & 2FA — Samadhan Setu', hi: 'अधिकारी लॉगिन व 2FA — समाधान सेतु' },
};

const PAGE_PATHS: Record<string, string> = {
  home: '/',
  raise: '/raise',
  track: '/track',
  'how-it-works': '/how-it-works',
  transparency: '/transparency',
  help: '/help',
  dashboard: '/dashboard',
  'officer-portal': '/officer',
  'dept-portal': '/dept',
  'admin-portal': '/admin',
  'authority-login': '/authority/login',
};

function pathToPage(pathname: string): string {
  if (pathname === '/' || pathname === '') return 'home';
  if (pathname.startsWith('/raise')) return 'raise';
  if (pathname.startsWith('/track')) return 'track';
  if (pathname.startsWith('/how-it-works')) return 'how-it-works';
  if (pathname.startsWith('/transparency')) return 'transparency';
  if (pathname.startsWith('/help')) return 'help';
  if (pathname.startsWith('/dashboard')) return 'dashboard';
  if (pathname.startsWith('/officer')) return 'officer-portal';
  if (pathname.startsWith('/dept')) return 'dept-portal';
  if (pathname.startsWith('/admin')) return 'admin-portal';
  if (pathname.startsWith('/authority')) return 'authority-login';
  return 'home';
}

function TrackRouteView(props: {
  selectedTrackedId: string;
  complaints: Complaint[];
  updates: ComplaintUpdate[];
  onUpdateComplaint: (updated: Complaint) => void;
  onAddUpdateLog: (log: ComplaintUpdate) => void;
  onAddFeedback: (feedback: Feedback) => void;
  onBack: () => void;
  onSelectComplaintId: (id: string) => void;
  language: 'en' | 'hi';
}) {
  const { ref } = useParams<{ ref?: string }>();
  const activeId = ref ? decodeURIComponent(ref) : props.selectedTrackedId;
  return (
    <ComplaintDetailsPage
      complaintId={activeId}
      complaints={props.complaints}
      updates={props.updates}
      onUpdateComplaint={props.onUpdateComplaint}
      onAddUpdateLog={props.onAddUpdateLog}
      onAddFeedback={props.onAddFeedback}
      onBack={props.onBack}
      onSelectComplaintId={props.onSelectComplaintId}
      language={props.language}
    />
  );
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();

  // Navigation & Role Configuration States
  const initialTrackRef = (() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('track')?.trim() || '';
  })();

  const page = pathToPage(location.pathname);
  const [role, setRole] = useState<'citizen' | 'officer' | 'dept_admin' | 'super_admin'>('citizen');
  const [authUser, setAuthUser] = useState<AuthorityProfile | null>(null);
  const [language, setLanguage] = useState<'en' | 'hi'>(() => {
    const saved = localStorage.getItem('preferred_language');
    return saved === 'hi' || saved === 'en' ? saved : 'en';
  });
  const [showLanguageModal, setShowLanguageModal] = useState<boolean>(
    () => !localStorage.getItem('has_selected_language_preference')
  );
  const [textScale, setTextScale] = useState<'md' | 'lg' | 'xl'>(() => {
    const saved = localStorage.getItem('ss_text_scale');
    return saved === 'lg' || saved === 'xl' ? saved : 'md';
  });
  const [highContrast, setHighContrast] = useState<boolean>(() => localStorage.getItem('ss_high_contrast') === 'true');

  useEffect(() => {
    const html = document.documentElement;
    html.lang = language;
    html.classList.remove('text-scale-lg', 'text-scale-xl');
    if (textScale === 'lg') html.classList.add('text-scale-lg');
    if (textScale === 'xl') html.classList.add('text-scale-xl');
    html.classList.toggle('high-contrast', highContrast);
    localStorage.setItem('ss_text_scale', textScale);
    localStorage.setItem('ss_high_contrast', String(highContrast));
  }, [language, textScale, highContrast]);

  useEffect(() => {
    const entry = PAGE_TITLES[page] || PAGE_TITLES.home;
    document.title = entry[language];
  }, [page, language]);

  const handleSelectLanguage = (lang: 'en' | 'hi') => {
    setLanguage(lang);
    localStorage.setItem('preferred_language', lang);
    localStorage.setItem('has_selected_language_preference', 'true');
    if (lang === 'hi') {
      toast.success('✓ भाषा सेट: हिंदी (Hindi)');
    } else {
      toast.success('✓ Language set: English');
    }
  };

  // Interactive Live Database state (synced with localStorage)
  const [complaints, setComplaints] = useState<Complaint[]>(() =>
    loadState<Complaint[]>('complaints', INITIAL_COMPLAINTS)
  );
  const [updates, setUpdates] = useState<ComplaintUpdate[]>(() =>
    loadState<ComplaintUpdate[]>('updates', INITIAL_UPDATES)
  );
  const [feedbacks, setFeedbacks] = useState<Feedback[]>(() =>
    loadState<Feedback[]>('feedbacks', INITIAL_FEEDBACKS)
  );
  const [notifications, setNotifications] = useState<Notification[]>(() =>
    loadState<Notification[]>('notifications', INITIAL_NOTIFICATIONS)
  );

  // Search context
  const [trackingInput, setTrackingInput] = useState<string>(initialTrackRef);
  const [selectedTrackedId, setSelectedTrackedId] = useState<string>(initialTrackRef);
  const latestTrackedIdRef = useRef<string>(initialTrackRef);
  const [conciergePrefill, setConciergePrefill] = useState<ConciergePrefill | null>(null);

  const updateSelectedTrackedId = (id: string) => {
    latestTrackedIdRef.current = id;
    setSelectedTrackedId(id);
  };

  // Sync `?track=<ID>` and legacy `?page=<key>` deep links into canonical routes on mount
  useEffect(() => {
    if (initialTrackRef && !location.pathname.startsWith('/track')) {
      navigate(`/track/${encodeURIComponent(initialTrackRef)}`, { replace: true });
      return;
    }
    const params = new URLSearchParams(location.search);
    const legacyPage = params.get('page');
    if (legacyPage && PAGE_PATHS[legacyPage] && location.pathname === '/') {
      navigate(PAGE_PATHS[legacyPage], { replace: true });
    }
  }, [initialTrackRef, location.pathname, location.search, navigate]);

  // Quietly hydrate live authority session if cookie is present
  useEffect(() => {
    authorityMe()
      .then((profile) => {
        setAuthUser(profile);
        if (profile.role === 'SUPER_ADMIN') setRole('super_admin');
        else if (profile.role === 'DEPT_ADMIN') setRole('dept_admin');
        else setRole('officer');
      })
      .catch(() => {
        // Expected when browsing as citizen or when DB is offline
      });
  }, []);

  const handleAuthorityLogout = async () => {
    await authorityLogout();
    setAuthUser(null);
    setRole('citizen');
    toast.success(language === 'hi' ? 'अधिकारी सत्र समाप्त हो गया।' : 'Signed out from authority session.');
  };

  // Notification center overlay toggle
  const [showNotificationCenter, setShowNotificationCenter] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');

  useEffect(() => {
    if (!showNotificationCenter) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowNotificationCenter(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showNotificationCenter]);

  // Network Connectivity State (PWA Offline Resilience)
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [pendingOfflineCount, setPendingOfflineCount] = useState<number>(0);

  const refreshOfflineCount = () => {
    getPendingCount().then(setPendingOfflineCount).catch(() => {});
  };

  const syncOfflineSubmissions = async () => {
    const result = await flushOfflineQueue();
    refreshOfflineCount();
    if (result.synced.length > 0) {
      const refMap = new Map(result.synced.map((s) => [s.localId, s.publicReference]));
      setComplaints((prev) =>
        prev.map((c) => {
          const syncedRef = refMap.get(c.id);
          return syncedRef ? { ...c, id: syncedRef } : c;
        }),
      );
      toast.success(
        language === 'hi'
          ? `✓ ${result.synced.length} ऑफ़लाइन शिकायत(ें) सफलतापूर्वक सिंक हो गईं!`
          : `✓ Synced ${result.synced.length} queued offline complaint(s)!`,
      );
    }
  };

  useEffect(() => {
    refreshOfflineCount();
    if (navigator.onLine) {
      void syncOfflineSubmissions();
    }

    const handleOnline = () => {
      setIsOnline(true);
      toast.success(
        language === 'hi'
          ? '🌐 इंटरनेट पुनः कनेक्ट हो गया! लाइव सिंक सक्रिय है।'
          : '🌐 Reconnected to internet! Real-time sync active.',
      );
      void syncOfflineSubmissions();
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast(
        language === 'hi'
          ? '📶 ऑफ़लाइन मोड। ड्राफ़्ट स्थानीय रूप से सुरक्षित हैं।'
          : '📶 Working Offline. Local cache and drafts will auto-sync.',
        { icon: '⚠️' },
      );
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [language]);

  // Sync state to localStorage on every change
  useEffect(() => {
    saveState('complaints', complaints);
  }, [complaints]);

  useEffect(() => {
    saveState('updates', updates);
  }, [updates]);

  useEffect(() => {
    saveState('feedbacks', feedbacks);
  }, [feedbacks]);

  useEffect(() => {
    saveState('notifications', notifications);
  }, [notifications]);

  // Operations CRUD Handlers
  const handleAddComplaint = (newComplaint: Complaint) => {
    setComplaints((prev) => [newComplaint, ...prev]);

    // Automatically trigger system logs
    const systemLog: ComplaintUpdate = {
      id: `up_sys_${Date.now()}`,
      complaintId: newComplaint.id,
      title: 'Complaint Registered',
      description: `Grievance registered. Automatic ward routing computed priority: "${newComplaint.priority.toUpperCase()}". SLA target is active.`,
      timestamp: newComplaint.createdAt,
      authorName: 'System',
      authorRole: 'system',
    };
    setUpdates((prev) => [systemLog, ...prev]);

    // Automatically trigger Citizen Notification
    const newNotif: Notification = {
      id: `not_${Date.now()}`,
      title: 'Complaint Registered',
      message: `Your grievance with ID ${newComplaint.id} has been securely logged. Click to check progress.`,
      type: 'success',
      isRead: false,
      timestamp: newComplaint.createdAt,
      recipientRole: 'citizen',
      complaintId: newComplaint.id,
    };
    setNotifications((prev) => [newNotif, ...prev]);
  };

  const handleUpdateComplaint = (updatedComplaint: Complaint) => {
    setComplaints((prev) =>
      prev.some((c) => c.id === updatedComplaint.id)
        ? prev.map((c) => (c.id === updatedComplaint.id ? updatedComplaint : c))
        : [updatedComplaint, ...prev]
    );
  };

  const handleAddUpdateLog = (newLog: ComplaintUpdate) => {
    setUpdates((prev) => [newLog, ...prev]);

    // Also push a notification whenever a status log is added!
    const isCitizenAuthor = newLog.authorRole === 'citizen';
    const notifObj: Notification = {
      id: `not_update_${Date.now()}`,
      title: newLog.title,
      message: newLog.description,
      type: newLog.title.toLowerCase().includes('resolved') ? 'success' : 'info',
      isRead: false,
      timestamp: newLog.timestamp,
      recipientRole: isCitizenAuthor ? 'super_admin' : 'citizen',
      complaintId: newLog.complaintId,
    };
    setNotifications((prev) => [notifObj, ...prev]);
  };

  const handleAddFeedback = (newFeedback: Feedback) => {
    setFeedbacks((prev) => [newFeedback, ...prev]);
  };

  // Helper to trigger active route navigation
  const navigateTo = (targetPage: string, overrideTrackId?: string) => {
    if (targetPage === 'track') {
      const targetId = (overrideTrackId ?? latestTrackedIdRef.current).trim();
      navigate(targetId ? `/track/${encodeURIComponent(targetId)}` : '/track');
    } else {
      navigate(PAGE_PATHS[targetPage] || '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTracked = (id: string) => {
    setTrackingInput(id);
    latestTrackedIdRef.current = id;
    setSelectedTrackedId(id);
    navigate(id ? `/track/${encodeURIComponent(id)}` : '/track');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const unreadNotifsCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC]">
      <Toaster position="bottom-center" toastOptions={{ className: 'text-sm font-semibold' }} />
      
      {/* GLOBAL NAVBAR CONTRACT */}
      <Navbar
        currentPage={page}
        setPage={navigateTo}
        currentRole={role}
        setRole={setRole}
        language={language}
        setLanguage={handleSelectLanguage}
        authUser={authUser}
        onLogout={handleAuthorityLogout}
      />

      {/* FLOATING ACTION ALERTS / SIMULATOR BANNER */}
      <div className="bg-[#0F1B2D] text-white border-y border-white/5 py-2 px-4 flex justify-between items-center text-[11px] font-sans font-medium">
        <div className="max-w-7xl mx-auto w-full flex flex-col sm:flex-row items-center justify-between gap-2 px-2 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="p-1 rounded bg-amber-500 text-white animate-pulse font-mono text-[9px] font-bold">
              {language === 'hi' ? 'लाइव सिम्युलेटर' : 'LIVE SIMULATOR'}
            </span>
            <span>
              {language === 'hi'
                ? 'नागरिक डैशबोर्ड, अधिकारी कार्य-प्रमाण और एडमिन SLA कतार देखने के लिए भूमिका या पृष्ठ बदलें।'
                : 'Switch roles in the top-right menu to test citizen dashboards, officer resolution proofs, and admin SLA queues.'}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            {/* Senior-Friendly Accessibility Controls (Text Size & High Contrast) */}
            <div
              className="flex items-center gap-1 bg-white/10 rounded px-1.5 py-0.5 border border-white/10"
              role="group"
              aria-label={language === 'hi' ? 'अक्षर आकार और कंट्रास्ट विकल्प' : 'Text size and contrast controls'}
            >
              <button
                type="button"
                onClick={() => setTextScale('md')}
                aria-pressed={textScale === 'md'}
                title={language === 'hi' ? 'सामान्य अक्षर' : 'Default text size'}
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-colors ${
                  textScale === 'md' ? 'bg-[#F4511E] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                A
              </button>
              <button
                type="button"
                onClick={() => setTextScale('lg')}
                aria-pressed={textScale === 'lg'}
                title={language === 'hi' ? 'बड़े अक्षर (बुजुर्गों के लिए)' : 'Large text (Senior-friendly)'}
                className={`px-1.5 py-0.5 rounded text-[11px] font-bold transition-colors ${
                  textScale === 'lg' ? 'bg-[#F4511E] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                A+
              </button>
              <button
                type="button"
                onClick={() => setTextScale('xl')}
                aria-pressed={textScale === 'xl'}
                title={language === 'hi' ? 'अति बड़े अक्षर' : 'Extra large text'}
                className={`px-1.5 py-0.5 rounded text-xs font-extrabold transition-colors ${
                  textScale === 'xl' ? 'bg-[#F4511E] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                A++
              </button>
              <span className="w-px h-3 bg-white/20 mx-0.5" />
              <button
                type="button"
                onClick={() => setHighContrast((prev) => !prev)}
                aria-pressed={highContrast}
                title={language === 'hi' ? 'उच्च कंट्रास्ट मोड' : 'Toggle high contrast mode'}
                className={`p-1 rounded transition-colors ${
                  highContrast ? 'bg-amber-400 text-[#0F1B2D]' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Contrast className="w-3 h-3" />
              </button>
            </div>

            <button
              onClick={() => setShowNotificationCenter(!showNotificationCenter)}
              className="flex items-center gap-1.5 bg-white/10 hover:bg-white/15 px-3 py-1 rounded text-white font-bold relative transition-colors"
            >
              <Bell className="w-3.5 h-3.5 text-[#FF6A2A]" />
              <span>{language === 'hi' ? `अलर्ट्स (${unreadNotifsCount})` : `Alerts (${unreadNotifsCount})`}</span>
              {unreadNotifsCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-red-500 absolute -top-0.5 -right-0.5 animate-ping" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* OFFLINE STATUS PWA BANNER */}
      {(!isOnline || pendingOfflineCount > 0) && (
        <div
          className={`${
            !isOnline ? 'bg-amber-600' : 'bg-blue-700'
          } text-white text-xs font-bold py-1.5 px-4 text-center flex items-center justify-center gap-3 shadow-inner flex-wrap`}
        >
          <span className="w-2 h-2 rounded-full bg-white animate-ping" />
          <span>
            {!isOnline
              ? language === 'hi'
                ? 'ऑफ़लाइन मोड: आप अभी इंटरनेट से डिस्कनेक्ट हैं। शिकायतें और ड्राफ़्ट स्थानीय रूप से सुरक्षित हैं और नेटवर्क आने पर सिंक हो जाएंगे।'
                : 'OFFLINE MODE: You are currently disconnected. Grievances and drafts are safely stored locally and will sync when network is restored.'
              : language === 'hi'
              ? `${pendingOfflineCount} ऑफ़लाइन शिकायत(ें) सिंक के लिए लंबित हैं।`
              : `${pendingOfflineCount} queued offline complaint(s) waiting to sync.`}
          </span>
          {pendingOfflineCount > 0 && (
            <span className="bg-white/20 px-2 py-0.5 rounded-full text-[10px] font-mono">
              {language === 'hi' ? `कतार: ${pendingOfflineCount}` : `Queued: ${pendingOfflineCount}`}
            </span>
          )}
          {isOnline && pendingOfflineCount > 0 && (
            <button
              type="button"
              onClick={() => void syncOfflineSubmissions()}
              className="bg-white text-[#0F1B2D] px-2.5 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider hover:bg-slate-100"
            >
              {language === 'hi' ? 'अभी सिंक करें' : 'Sync Now'}
            </button>
          )}
        </div>
      )}

      {/* NOTIFICATION SATELLITE DRAWER PANEL */}
      {showNotificationCenter && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex justify-end"
          onClick={() => setShowNotificationCenter(false)}
        >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={language === 'hi' ? 'अलर्ट्स हब' : 'Alerts Hub'}
          onClick={(e) => e.stopPropagation()}
          className="w-80 sm:w-96 max-w-full h-full bg-white border-l border-slate-200 shadow-2xl p-5 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-xs font-bold uppercase tracking-widest text-[#0F1B2D] flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-[#F4511E]" /> {language === 'hi' ? 'अलर्ट्स हब' : 'Alerts Hub'}
              </h3>
              <button
                type="button"
                aria-label={language === 'hi' ? 'अलर्ट्स बंद करें' : 'Close alerts'}
                onClick={() => setShowNotificationCenter(false)}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex bg-slate-100 p-0.5 rounded-lg text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setNotifFilter('all')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    notifFilter === 'all' ? 'bg-white text-[#0F1B2D] shadow-xs' : 'text-slate-500'
                  }`}
                >
                  {language === 'hi' ? `सभी (${notifications.length})` : `All (${notifications.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setNotifFilter('unread')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    notifFilter === 'unread' ? 'bg-white text-[#F4511E] shadow-xs' : 'text-slate-500'
                  }`}
                >
                  {language === 'hi' ? `अपठित (${unreadNotifsCount})` : `Unread (${unreadNotifsCount})`}
                </button>
              </div>
              {notifications.some((n) => n.isRead) && (
                <button
                  type="button"
                  onClick={() => {
                    setNotifications((prev) => prev.filter((item) => !item.isRead));
                    toast(language === 'hi' ? 'पढ़े हुए अलर्ट हटाए गए।' : 'Cleared read alerts.');
                  }}
                  className="text-[10px] font-bold text-slate-500 hover:text-red-600 transition-colors"
                >
                  {language === 'hi' ? 'पढ़े हुए हटाएँ' : 'Clear Read'}
                </button>
              )}
            </div>

            <div className="space-y-3.5 overflow-y-auto max-h-[68vh] pr-1">
              {(() => {
                const visibleNotifs = notifFilter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;
                if (visibleNotifs.length === 0) {
                  return (
                    <p className="text-xs text-slate-400 text-center py-8">
                      {notifFilter === 'unread'
                        ? language === 'hi' ? 'कोई अपठित अलर्ट नहीं है।' : 'No unread alerts.'
                        : language === 'hi' ? 'कोई सक्रिय सूचना नहीं है।' : 'No notifications active.'}
                    </p>
                  );
                }
                return visibleNotifs.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => {
                      if (n.complaintId) {
                        handleSelectTracked(n.complaintId);
                        setShowNotificationCenter(false);
                      }
                      // Mark as read
                      setNotifications((prev) =>
                        prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
                      );
                    }}
                    className={`p-3 rounded-lg border text-xs cursor-pointer hover:bg-slate-50/50 transition-colors ${
                      n.isRead ? 'border-slate-100 bg-white opacity-70' : 'border-[#F4511E]/20 bg-orange-50/20'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-bold text-[#0F172A] leading-tight">{n.title}</span>
                      <span className="text-[9px] text-[#64748B] font-mono">
                        {new Date(n.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-[#475569] leading-relaxed mb-1.5 font-medium">{n.message}</p>
                    {n.complaintId && (
                      <span className="text-[9px] font-mono text-[#F4511E] font-bold uppercase">
                        {language === 'hi' ? 'ट्रैक करें:' : 'Track:'} {n.complaintId} →
                      </span>
                    )}
                  </div>
                ));
              })()}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
              setShowNotificationCenter(false);
              toast(language === 'hi' ? '✓ सभी अलर्ट पढ़े हुए चिह्नित किए गए!' : '✓ All alerts marked read!');
            }}
            className="w-full bg-[#0F1B2D] text-white py-2 rounded-lg text-[10px] uppercase font-bold tracking-wider hover:bg-slate-800 transition-colors"
          >
            {language === 'hi' ? 'सभी को पढ़ा हुआ चिह्नित करें' : 'Mark All Read'}
          </button>
        </div>
        </div>
      )}

      {/* MAIN LAYOUT CANVAS VIEWPORT */}
      <main id="main-content" className="flex-grow">
        <ErrorBoundary language={language} onReset={() => navigate('/')}>
        <Suspense
          fallback={
            <div className="max-w-4xl mx-auto px-4 py-24 text-center space-y-3 select-none">
              <div className="w-9 h-9 border-4 border-[#F4511E] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-bold text-[#64748B]">
                {language === 'hi' ? 'पृष्ठ लोड हो रहा है...' : 'Loading view...'}
              </p>
            </div>
          }
        >
          <Routes>
            <Route
              path="/"
              element={
                <HomePage
                  setPage={navigateTo}
                  language={language}
                  complaints={complaints}
                  setTrackingInput={setTrackingInput}
                  setSelectedTrackedId={updateSelectedTrackedId}
                />
              }
            />
            <Route
              path="/raise"
              element={
                <RaiseComplaintPage
                  onAddComplaint={handleAddComplaint}
                  setPage={navigateTo}
                  setSelectedTrackedId={updateSelectedTrackedId}
                  setTrackingInput={setTrackingInput}
                  onOfflineQueueChange={refreshOfflineCount}
                  prefillData={conciergePrefill}
                  language={language}
                />
              }
            />
            <Route
              path="/track"
              element={
                <TrackRouteView
                  selectedTrackedId={selectedTrackedId}
                  complaints={complaints}
                  updates={updates}
                  onUpdateComplaint={handleUpdateComplaint}
                  onAddUpdateLog={handleAddUpdateLog}
                  onAddFeedback={handleAddFeedback}
                  onBack={() => navigateTo('home')}
                  onSelectComplaintId={handleSelectTracked}
                  language={language}
                />
              }
            />
            <Route
              path="/track/secure/:token"
              element={<SecureVerificationPage language={language} setPage={navigateTo} />}
            />
            <Route
              path="/verify/:token"
              element={<SecureVerificationPage language={language} setPage={navigateTo} />}
            />
            <Route
              path="/track/:ref"
              element={
                <TrackRouteView
                  selectedTrackedId={selectedTrackedId}
                  complaints={complaints}
                  updates={updates}
                  onUpdateComplaint={handleUpdateComplaint}
                  onAddUpdateLog={handleAddUpdateLog}
                  onAddFeedback={handleAddFeedback}
                  onBack={() => navigateTo('home')}
                  onSelectComplaintId={handleSelectTracked}
                  language={language}
                />
              }
            />
            <Route path="/how-it-works" element={<HowItWorksPage language={language} setPage={navigateTo} />} />
            <Route
              path="/transparency"
              element={<PublicTransparencyPage complaints={complaints} language={language} setPage={navigateTo} />}
            />
            <Route path="/help" element={<HelpPage language={language} />} />
            <Route
              path="/dashboard"
              element={
                <CitizenDashboard
                  complaints={complaints}
                  setPage={navigateTo}
                  setSelectedTrackedId={updateSelectedTrackedId}
                  setTrackingInput={setTrackingInput}
                  language={language}
                />
              }
            />
            <Route
              path="/officer"
              element={
                <OfficerPortal
                  complaints={complaints}
                  officerId="off_rajesh"
                  onUpdateComplaint={handleUpdateComplaint}
                  onAddUpdateLog={handleAddUpdateLog}
                  setPage={navigateTo}
                  setSelectedTrackedId={updateSelectedTrackedId}
                  setTrackingInput={setTrackingInput}
                  authUser={authUser}
                  language={language}
                />
              }
            />
            <Route
              path="/dept"
              element={
                <AdminDashboard
                  complaints={complaints}
                  updates={updates}
                  onUpdateComplaint={handleUpdateComplaint}
                  onAddUpdateLog={handleAddUpdateLog}
                  setPage={navigateTo}
                  setSelectedTrackedId={updateSelectedTrackedId}
                  setTrackingInput={setTrackingInput}
                  authUser={authUser}
                  language={language}
                />
              }
            />
            <Route
              path="/admin"
              element={
                <AdminDashboard
                  complaints={complaints}
                  updates={updates}
                  onUpdateComplaint={handleUpdateComplaint}
                  onAddUpdateLog={handleAddUpdateLog}
                  setPage={navigateTo}
                  setSelectedTrackedId={updateSelectedTrackedId}
                  setTrackingInput={setTrackingInput}
                  authUser={authUser}
                  language={language}
                />
              }
            />
            <Route
              path="/authority/login"
              element={
                <AuthorityAuthPage
                  language={language}
                  authUser={authUser}
                  onAuthChange={setAuthUser}
                  setPage={navigateTo}
                />
              }
            />
            <Route
              path="/authority/activate/:token"
              element={
                <AuthorityAuthPage
                  language={language}
                  authUser={authUser}
                  onAuthChange={setAuthUser}
                  setPage={navigateTo}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </main>

      {/* GLOBAL FOOTER CONTRACT */}
      <Footer setPage={navigateTo} language={language} />

      {/* AI CIVIC CONCIERGE WIDGET ("SAMADHAN SAHAYAK") */}
      <CivicConciergeChat
        onPrefillGrievance={(prefill) => {
          setConciergePrefill(prefill);
          navigateTo('raise');
        }}
        onTrackComplaint={(reference) => {
          handleSelectTracked(reference);
        }}
        currentLanguage={language}
      />

      {/* LANGUAGE PREFERENCE WELCOME DIALOG */}
      {showLanguageModal && (
        <LanguagePreferenceModal
          currentLanguage={language}
          onSelectLanguage={handleSelectLanguage}
          onClose={() => setShowLanguageModal(false)}
        />
      )}

    </div>
  );
}
