import React, { useState } from 'react';
import { FileText, ArrowRight, RefreshCw, CheckCircle2, ShieldCheck, Clock, Building2, Search } from 'lucide-react';
import { CATEGORIES, DEPARTMENTS, getDepartmentForCategory, getSLADurationHours } from '../data/mockData';
import { tCategoryName, tDepartment, tPriority } from '../i18n/translations';

interface HowItWorksPageProps {
  language?: 'en' | 'hi';
  setPage?: (page: string) => void;
}

export default function HowItWorksPage({ language = 'en', setPage }: HowItWorksPageProps) {
  const isHi = language === 'hi';
  const [estCategoryId, setEstCategoryId] = useState<string>('roads_potholes');
  const [estPriority, setEstPriority] = useState<'critical' | 'high' | 'medium' | 'low'>('high');

  const estDeptId = getDepartmentForCategory(estCategoryId);
  const estDept = DEPARTMENTS.find((d) => d.id === estDeptId);
  const estSlaHours = getSLADurationHours(estPriority);

  const steps = isHi
    ? [
        {
          num: '01',
          title: 'रिपोर्ट करें',
          subtitle: 'नागरिक समस्या दर्ज करते हैं',
          desc: 'हमारे डिजिटल प्लेटफ़ॉर्म पर कोई भी नागरिक 2 मिनट से कम समय में स्थानीय शिकायत दर्ज कर सकता है। फोटो साक्ष्य जोड़ें, नक्शे पर स्थान पिन करें और OTP से मोबाइल सत्यापित करें।',
          icon: <FileText className="w-8 h-8 text-[#F4511E]" />,
        },
        {
          num: '02',
          title: 'रूटिंग',
          subtitle: 'स्वचालित विभाग आवंटन',
          desc: 'चयनित श्रेणी के आधार पर समाधान सेतु शिकायत को स्वतः संबंधित नगर निगम विभाग और वार्ड इंजीनियर को भेजता है। प्रशासक कतार और समय-सीमा की निगरानी करते हैं।',
          icon: <RefreshCw className="w-8 h-8 text-blue-500 animate-spin-slow" />,
        },
        {
          num: '03',
          title: 'समाधान',
          subtitle: 'अधिकारी द्वारा मरम्मत और प्रमाण',
          desc: 'नियुक्त फील्ड इंजीनियर को सीधे पोर्टल पर कार्य आदेश मिलता है। अधिकारी स्थल पर जाकर समस्या ठीक करते हैं और कार्य पूर्ण होने का फोटो व विवरण अपलोड करते हैं।',
          icon: <CheckCircle2 className="w-8 h-8 text-emerald-500" />,
        },
        {
          num: '04',
          title: 'सत्यापन',
          subtitle: 'नागरिक जांच और अंतिम पुष्टि',
          desc: 'मरम्मत पूर्ण होते ही नागरिक को तुरंत सूचना मिलती है। नागरिक समाधान को स्वीकृत कर शिकायत बंद कर सकते हैं या असंतुष्ट होने पर 48 घंटे में "पुनः खोलें" चुन सकते हैं।',
          icon: <ShieldCheck className="w-8 h-8 text-indigo-500" />,
        },
      ]
    : [
        {
          num: '01',
          title: 'REPORT',
          subtitle: 'Citizen reports a civic issue',
          desc: 'Using our digital platform, any resident can report local grievances in under 2 minutes. Attach visual photo evidence, pin coordinates on our vector map, and verify your mobile number securely.',
          icon: <FileText className="w-8 h-8 text-[#F4511E]" />,
        },
        {
          num: '02',
          title: 'ROUTE',
          subtitle: 'Automatic algorithmic routing',
          desc: 'Based on the chosen category, Samadhan Setu automatically routes the complaint to the appropriate municipal bureau and ward engineers. General administrators overlook queue dispatches and override bottlenecks.',
          icon: <RefreshCw className="w-8 h-8 text-blue-500 animate-spin-slow" />,
        },
        {
          num: '03',
          title: 'RESOLVE',
          subtitle: 'Officer repair & verification',
          desc: 'Designated field engineers receive a work order directly on their operational portal. Officers arrive on site, patch/repair the civic failure, and upload complete photo/document proof of resolution.',
          icon: <CheckCircle2 className="w-8 h-8 text-emerald-500" />,
        },
        {
          num: '04',
          title: 'VERIFY',
          subtitle: 'Citizen checks & closes',
          desc: 'The citizen receives an instant notification showing resolution logs. Residents can approve the repair to officially close the ticket or click "Reopen" within 48 hours to trigger secondary supervisor audits.',
          icon: <ShieldCheck className="w-8 h-8 text-indigo-500" />,
        },
      ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12 text-xs">
      
      {/* Intro Header */}
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <span className="text-[10px] font-extrabold tracking-widest text-[#F4511E] bg-orange-50 px-3 py-1.5 rounded-md border border-orange-100 uppercase">
          {isHi ? 'प्रक्रिया पारदर्शिता' : 'PROCESS TRANSPARENCY'}
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F1B2D] mt-2">
          {isHi ? 'शिकायत से समाधान तक।' : 'From complaint to resolution.'}
        </h1>
        <p className="text-sm text-[#64748B] leading-relaxed">
          {isHi
            ? 'कैसे समाधान सेतु पारदर्शी और त्वरित जन-सेवा कार्रवाई के लिए नागरिकों को सीधे नगर निगम इंजीनियरों से जोड़ता है।'
            : 'How Samadhan Setu connects residents directly with municipal engineers for real, transparent public-service actions.'}
        </p>
      </div>

      {/* Timeline steps */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 pt-6">
        {steps.map((step) => (
          <div key={step.num} className="bg-white border border-[#E5E7EB] rounded-2xl p-6 space-y-5 shadow-xs relative flex flex-col justify-between">
            {/* Step number on top */}
            <div className="flex justify-between items-start">
              <span className="text-3xl font-mono font-extrabold text-[#F4511E]/20">{step.num}</span>
              <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl">
                {step.icon}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-[11px] font-extrabold tracking-wider text-[#F4511E] uppercase">{step.title}</h3>
              <h4 className="font-extrabold text-[#0F172A] text-sm leading-snug">{step.subtitle}</h4>
              <p className="text-[#64748B] text-xs leading-relaxed font-medium">{step.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Interactive SLA & Routing Estimator */}
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#F4511E] bg-orange-50 px-2.5 py-1 rounded-full border border-orange-100">
              <Clock className="w-3 h-3" /> {isHi ? 'लाइव SLA कैलकुलेटर' : 'Interactive SLA Estimator'}
            </span>
            <h2 className="text-xl font-extrabold text-[#0F1B2D]">
              {isHi ? 'जानें आपकी शिकायत किस विभाग में और कितने घंटों में हल होगी' : 'Check Which Department & SLA Applies to Your Issue'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              sessionStorage.setItem('preselected_category_id', estCategoryId);
              setPage?.('raise');
            }}
            className="inline-flex items-center justify-center gap-1.5 bg-[#0F1B2D] hover:bg-slate-800 text-white px-4 py-2.5 rounded-lg font-bold uppercase tracking-wider text-[11px] transition-colors shrink-0"
          >
            {isHi ? 'इस श्रेणी में शिकायत दर्ज करें' : 'File Under This Category'} <ArrowRight className="w-3.5 h-3.5 text-[#FF6A2A]" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                {isHi ? '1. समस्या श्रेणी चुनें' : '1. Choose Issue Category'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setEstCategoryId(cat.id)}
                    className={`p-2.5 rounded-xl border text-left font-bold text-[11px] transition-all ${
                      estCategoryId === cat.id
                        ? 'bg-orange-50 border-[#F4511E] text-[#F4511E] shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                    }`}
                  >
                    {tCategoryName(cat.id, language, cat.name)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                {isHi ? '2. समस्या की गंभीरता (प्राथमिकता)' : '2. Select Urgency Level'}
              </label>
              <div className="grid grid-cols-4 gap-2">
                {(['critical', 'high', 'medium', 'low'] as const).map((prio) => (
                  <button
                    key={prio}
                    type="button"
                    onClick={() => setEstPriority(prio)}
                    className={`py-2 px-2 rounded-lg border text-center font-extrabold text-[10px] uppercase tracking-wider transition-all ${
                      estPriority === prio
                        ? 'bg-[#0F1B2D] border-[#0F1B2D] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                    }`}
                  >
                    {tPriority(prio, language)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-100 rounded-xl p-4 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-[#F4511E]" />
                {isHi ? 'उत्तरदायी विभाग' : 'Responsible Bureau'}
              </span>
              <p className="font-extrabold text-sm text-[#0F1B2D]">
                {tDepartment(estDeptId, language, estDept?.name || 'Municipal Division')}
              </p>
              <p className="text-[11px] text-slate-500">
                {isHi ? 'विभाग प्रमुख:' : 'Dept Head:'} {estDept?.headName}
              </p>
            </div>

            <div className="bg-white border border-slate-100 rounded-xl p-4 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                {isHi ? 'गारंटीड SLA समय' : 'Guaranteed SLA Window'}
              </span>
              <p className="font-mono font-black text-2xl text-[#F4511E]">
                {isHi ? `${estSlaHours} घंटे` : `${estSlaHours} Hours`}
              </p>
              <p className="text-[11px] text-slate-500">
                {isHi ? 'समय पार होने पर स्वतः एस्केलेशन' : 'Auto-escalates upon breach'}
              </p>
            </div>

            <div className="sm:col-span-2 bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 flex items-center gap-3 text-emerald-900">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              <p className="text-[11px] font-semibold leading-snug">
                {isHi
                  ? 'नागरिक सुरक्षा गारंटी: कार्य पूर्ण होने के बाद आपके पास 48 घंटे तक फ़ोटो प्रमाण की जांच करने, संतुष्टि दर्ज करने या शिकायत पुनः खोलने का पूरा अधिकार रहता है।'
                  : 'Citizen Verification Guarantee: After repair completion, you have a 48-hour window to inspect before/after photos, confirm closure, or 1-click reopen for senior audit.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom confidence block */}
      <div className="bg-[#0F1B2D] text-white rounded-2xl p-8 max-w-4xl mx-auto border-b-4 border-[#F4511E] shadow-xs flex flex-col md:flex-row items-center gap-6 justify-between">
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-white">
            {isHi ? 'क्या आपको अभी किसी समस्या की रिपोर्ट करनी है?' : 'Need to report an issue now?'}
          </h3>
          <p className="text-xs text-gray-300">
            {isHi
              ? '2 मिनट से भी कम समय में शिकायत दर्ज करें। रिपोर्ट करने के लिए किसी अनिवार्य लॉगिन की आवश्यकता नहीं है।'
              : 'File a complaint in less than 2 minutes. No mandatory user sign-ups required to report.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setPage?.('track')}
            className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white px-5 py-3 rounded-lg font-bold uppercase tracking-wider text-xs transition-all cursor-pointer"
          >
            <Search className="w-4 h-4 text-[#FF6A2A]" />
            {isHi ? 'शिकायत ट्रैक करें' : 'Track Complaint'}
          </button>
          <button
            type="button"
            onClick={() => setPage?.('raise')}
            className="flex items-center gap-1.5 bg-[#F4511E] hover:bg-[#FF6A2A] text-white px-6 py-3 rounded-lg font-bold uppercase tracking-wider text-xs shadow-xs transition-all cursor-pointer"
          >
            {isHi ? 'शिकायत दर्ज करें' : 'Raise a Complaint'} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

    </div>
  );
}
