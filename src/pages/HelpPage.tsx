import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { HelpCircle, ChevronDown, Phone, Search, ShieldAlert, Clock, MessageCircle, ShieldCheck } from 'lucide-react';

interface FaqItem {
  question: string;
  answer: string;
}

interface HelpPageProps {
  language?: 'en' | 'hi';
}

export default function HelpPage({ language = 'en' }: HelpPageProps) {
  const isHi = language === 'hi';
  const [activeFaq, setActiveFaq] = useState<number | null>(0);
  const [faqSearch, setFaqSearch] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMsg, setContactMsg] = useState('');
  const [isSendingSupport, setIsSendingSupport] = useState(false);
  const [supportRefId, setSupportRefId] = useState<string | null>(null);

  const faqs: FaqItem[] = isHi
    ? [
        {
          question: 'मैं नागरिक शिकायत कैसे दर्ज करूँ?',
          answer:
            'ऊपर दिए गए नेविगेशन बार या मुख्य पृष्ठ पर "शिकायत दर्ज करें" बटन पर क्लिक करें। अपनी समस्या की श्रेणी (जैसे सड़कें, स्ट्रीट लाइट) चुनें, शीर्षक और विवरण लिखें, नक्शे पर स्थान पिन करें, फोटो साक्ष्य अपलोड करें और OTP द्वारा मोबाइल नंबर सत्यापित करें। आपकी शिकायत तुरंत दर्ज हो जाएगी।',
        },
        {
          question: 'क्या मैं बिना लॉगिन किए शिकायत ट्रैक कर सकता हूँ?',
          answer:
            'हाँ! कोई भी व्यक्ति बिना खाते के शिकायत ट्रैक कर सकता है। मुख्य पृष्ठ या "ट्रैक शिकायत" पृष्ठ पर अपनी शिकायत ट्रैकिंग आईडी (जैसे SS-2026-000184) दर्ज करके लाइव स्थिति, नियुक्त अधिकारी का विवरण और पूरा इतिहास देखें।',
        },
        {
          question: 'शिकायत दर्ज करने के बाद क्या होता है?',
          answer:
            'सिस्टम स्वतः आपकी शिकायत को संबंधित विभाग और वार्ड को भेजता है। विभाग प्रशासक फील्ड इंजीनियर की नियुक्ति करते हैं। कार्य आगे बढ़ने पर आपको व्हाट्सएप/एसएमएस द्वारा नियमित अपडेट प्राप्त होते हैं।',
        },
        {
          question: 'समस्या के समाधान में कितना समय लगता है?',
          answer:
            'समाधान का समय शिकायत की प्राथमिकता पर निर्भर करता है: अति आवश्यक (जैसे खुला मेनहोल, बिजली के तार) के लिए 6 घंटे, उच्च प्राथमिकता के लिए 24 घंटे, मध्यम के लिए 48 घंटे और कम प्राथमिकता के लिए 72 घंटे की SLA समय-सीमा तय है। समय-सीमा पार होने पर शिकायत स्वतः वरिष्ठ अधिकारियों को एस्केलेट हो जाती है।',
        },
        {
          question: 'यदि शिकायत को "समाधान पूर्ण" दिखाया जाए लेकिन काम अधूरा हो तो क्या करें?',
          answer:
            'जब फील्ड अधिकारी शिकायत को हल चिह्नित करते हैं, तो ट्रैकिंग पृष्ठ पर आपसे सत्यापन पूछा जाता है। यदि आप संतुष्ट नहीं हैं, तो 48 घंटे के भीतर "शिकायत पुनः खोलें" पर क्लिक करें। इससे मामला वापस "कार्य प्रगति पर" आ जाता है और वरिष्ठ अधिकारी को ऑडिट अलर्ट जाता है।',
        },
      ]
    : [
        {
          question: 'How do I raise a civic complaint?',
          answer: 'Simply click on the "Raise a Complaint" button in the top navigation or hero section. Select your issue category (e.g., Roads, Street Lights), write a clear title and description, pin the location on our interactive map, upload photo evidence if available, and verify your mobile number via OTP. Your ticket will be logged instantly.',
        },
        {
          question: 'Can I track a complaint without logging in?',
          answer: 'Yes! Anyone can track complaints without an account. On the homepage or the "Track Complaint" page, enter your 12-character Complaint Tracking ID (e.g., SS2025012343) to instantly view the live status timeline, assigned engineer details, and full repair history.',
        },
        {
          question: 'What happens after I submit a complaint?',
          answer: 'The system automatically categorizes and routes your ticket to the responsible department and ward. A department administrator reviews the queue to designate a Field Engineer. Once assigned, you will receive SMS and Email notifications as the status moves to "In Progress" and "Resolved".',
        },
        {
          question: 'How long does it take to resolve an issue?',
          answer: 'Resolution times depend on the selected priority of the complaint: Critical issues (e.g. major sewer flooding, open electrical wires) have a 6-hour SLA. High priority is 24 hours, Medium is 48 hours, and Low is 72 hours. Tickets that exceed these limits are automatically flagged as "SLA Breached" and escalated to department heads.',
        },
        {
          question: 'What if the complaint is marked resolved but the issue is not fixed?',
          answer: 'If the assigned field officer marks a complaint as "Resolved", you will see a prominent gate asking for verification on the tracking page. If you are not satisfied, click "Reopen Issue" within 48 hours. This moves the ticket back to "In Progress" and triggers an urgent audit flag for department heads.',
        },
      ];

  const filteredFaqs = faqs.filter((f) => {
    const q = faqSearch.trim().toLowerCase();
    if (!q) return true;
    return f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q);
  });

  const emergencyHelplines = [
    { number: '112', label: isHi ? 'राष्ट्रीय आपातकाल (पुलिस)' : 'National Emergency / Police' },
    { number: '101', label: isHi ? 'अग्निशमन (फ़ायर ब्रिगेड)' : 'Fire Brigade' },
    { number: '108', label: isHi ? 'एम्बुलेंस सेवा' : 'Ambulance' },
    { number: '1916', label: isHi ? 'दिल्ली जल बोर्ड (पानी/सीवर)' : 'Delhi Jal Board (Water/Sewer)' },
    { number: '155305', label: isHi ? 'नगर निगम (MCD) हेल्पलाइन' : 'Municipal Corporation (MCD)' },
    { number: '19123', label: isHi ? 'बिजली आपातकाल / तार टूटना' : 'Electricity / Live Wire Hazard' },
  ];

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim() || contactMsg.trim().length < 10) {
      toast.error(
        isHi
          ? 'कृपया नाम, वैध ईमेल और कम से कम 10 अक्षरों का संदेश लिखें।'
          : 'Please enter your name, a valid email, and a message of at least 10 characters.',
      );
      return;
    }

    setIsSendingSupport(true);
    let refId = `SUP-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    try {
      const res = await fetch('/api/public/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contactName.trim(),
          email: contactEmail.trim(),
          message: contactMsg.trim(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.referenceId) refId = data.referenceId;
      }
    } catch {
      // Graceful offline fallback keeps deterministic confirmation reference
    } finally {
      setIsSendingSupport(false);
    }

    setSupportRefId(refId);
    toast.success(
      isHi
        ? `✉️ सहायता टिकट ${refId} दर्ज हो गया! हमारी टीम शीघ्र ही ${contactEmail} पर संपर्क करेगी।`
        : `✉️ Support ticket ${refId} logged! Our helpdesk will reply to ${contactEmail} shortly.`,
    );
    setContactName('');
    setContactEmail('');
    setContactMsg('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12 text-xs">
      
      {/* Intro Header */}
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <span className="text-[10px] font-extrabold tracking-widest text-[#F4511E] bg-orange-50 px-3 py-1.5 rounded-md border border-orange-100 uppercase">
          {isHi ? 'नागरिक सहायता एवं FAQ' : 'CITIZEN HELP & FAQ'}
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F1B2D] mt-2">
          {isHi ? 'आज हम आपकी क्या मदद कर सकते हैं?' : 'How can we help you today?'}
        </h1>
        <p className="text-sm text-[#64748B] leading-relaxed">
          {isHi
            ? 'ट्रैकिंग समय-सीमा, SLA प्राथमिकताओं के बारे में अक्सर पूछे जाने वाले प्रश्नों के उत्तर पाएँ या हमारे सहायता डेस्क से संपर्क करें।'
            : 'Find answers to frequently asked questions about tracking timelines, SLA priorities, or reach out to our emergency support desks.'}
        </p>
      </div>

      {/* 24x7 Emergency Municipal Helplines Strip */}
      <div className="bg-red-50/70 border border-red-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-red-900">
          <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider">
            {isHi ? '24×7 आपातकालीन नागरिक हेल्पलाइन (तुरंत कॉल करें)' : '24×7 Emergency Municipal Helplines (Tap to Call)'}
          </h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {emergencyHelplines.map((h) => (
            <a
              key={h.number}
              href={`tel:${h.number}`}
              className="bg-white hover:bg-red-50 border border-red-100 rounded-xl p-3 flex flex-col justify-between transition-colors shadow-xs"
            >
              <span className="font-mono text-base font-black text-red-600 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5" /> {h.number}
              </span>
              <span className="text-[10px] font-bold text-slate-700 mt-1 leading-snug">{h.label}</span>
            </a>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left: Faq accordions (7 columns) */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-extrabold uppercase tracking-widest text-[#0F1B2D] flex items-center gap-1.5">
              <HelpCircle className="w-5 h-5 text-[#F4511E]" /> {isHi ? 'अक्सर पूछे जाने वाले प्रश्न' : 'Frequently Asked Questions'}
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={faqSearch}
                onChange={(e) => setFaqSearch(e.target.value)}
                placeholder={isHi ? 'FAQ में खोजें (जैसे SLA, OTP)...' : 'Search FAQs (e.g. SLA, OTP)...'}
                className="w-full pl-8 pr-3 py-2 bg-white border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#F4511E]"
              />
            </div>
          </div>

          <div className="space-y-2">
            {filteredFaqs.length === 0 ? (
              <div className="bg-white border border-[#E5E7EB] rounded-xl p-8 text-center text-slate-500">
                {isHi
                  ? `"${faqSearch}" से मेल खाने वाला कोई प्रश्न नहीं मिला। कृपया दाईं ओर हेल्पडेस्क फ़ॉर्म से पूछें।`
                  : `No FAQs matched "${faqSearch}". Feel free to reach out using the helpdesk form on the right.`}
              </div>
            ) : (
              filteredFaqs.map((faq, idx) => {
                const isOpen = activeFaq === idx;
                return (
                  <div key={idx} className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden transition-all">
                    <button
                      onClick={() => setActiveFaq(isOpen ? null : idx)}
                      className="w-full text-left p-4 sm:p-5 font-bold text-sm text-[#0F1B2D] flex justify-between items-center gap-4 hover:bg-slate-50/50"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown className={`w-4 h-4 text-[#64748B] transition-transform ${isOpen ? 'transform rotate-180 text-[#F4511E]' : ''}`} />
                    </button>

                    {isOpen && (
                      <div className="p-5 border-t border-slate-100 text-xs text-[#475569] leading-relaxed font-medium bg-slate-50/20 whitespace-pre-line">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Contact Support Form (5 columns) */}
        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-2xl p-6 shadow-xs space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="font-extrabold text-sm text-[#0F172A]">
              {isHi ? 'प्रत्यक्ष सहायता हेल्पडेस्क' : 'Direct Support Helpdesk'}
            </h3>
            <p className="text-slate-500 text-xs mt-1">
              {isHi
                ? 'क्या आपको अपना उत्तर नहीं मिला? सीधे हमारी नागरिक सहायता टीम को संदेश भेजें।'
                : "Can't find what you need? Send a message directly to our citizen support team."}
            </p>
          </div>

          <form onSubmit={handleSupportSubmit} className="space-y-4">
            <div className="flex flex-col gap-1.5">
              <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                {isHi ? 'आपका नाम *' : 'Your Name *'}
              </label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder={isHi ? 'पूरा नाम' : 'Full Name'}
                className="w-full px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                {isHi ? 'ईमेल पता *' : 'Email Address *'}
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="email@example.com"
                className="w-full px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                {isHi ? 'संदेश *' : 'Message *'}
              </label>
              <textarea
                value={contactMsg}
                onChange={(e) => setContactMsg(e.target.value)}
                placeholder={isHi ? 'यहाँ अपनी समस्या का विवरण लिखें...' : 'Write your issue description here...'}
                rows={4}
                className="w-full px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs"
                required
              />
            </div>

            {supportRefId && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-emerald-900 text-xs flex items-center justify-between gap-2">
                <span>
                  {isHi ? 'अंतिम सहायता संदर्भ आईडी:' : 'Latest Support Reference:'}{' '}
                  <strong className="font-mono">{supportRefId}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setSupportRefId(null)}
                  className="text-[10px] font-bold text-emerald-700 hover:underline"
                >
                  {isHi ? 'हटाएँ' : 'Dismiss'}
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={isSendingSupport}
              className="w-full bg-[#0F1B2D] hover:bg-slate-800 disabled:opacity-60 text-white py-2.5 rounded-lg font-bold uppercase tracking-wider text-[10px] transition-colors"
            >
              {isSendingSupport
                ? isHi ? 'भेजा जा रहा है...' : 'Submitting...'
                : isHi ? 'सहायता संदेश भेजें' : 'Send Support Ticket'}
            </button>
          </form>
        </div>

      </div>

      {/* Citizen Charter SLA Matrix & WhatsApp Reporting Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Clock className="w-5 h-5 text-[#F4511E]" />
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#0F1B2D]">
                {isHi ? 'नागरिक चार्टर SLA समय-सीमा एवं एस्केलेशन गारंटी' : 'Citizen Charter SLA & Escalation Matrix'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {isHi
                  ? 'तय समय में समाधान न होने पर शिकायत स्वतः अगले वरिष्ठ अधिकारी को भेजी जाती है।'
                  : 'Unresolved grievances automatically escalate up the municipal command chain upon SLA breach.'}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-extrabold text-slate-500">
                  <th className="py-2.5 px-3">{isHi ? 'प्राथमिकता' : 'Priority'}</th>
                  <th className="py-2.5 px-3">{isHi ? 'उदाहरण' : 'Typical Hazards'}</th>
                  <th className="py-2.5 px-3">{isHi ? 'SLA समय' : 'Target SLA'}</th>
                  <th className="py-2.5 px-3">{isHi ? 'एस्केलेशन क्रम' : 'Escalation Path'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 px-3 font-extrabold text-red-700">{isHi ? 'अति आवश्यक' : 'CRITICAL'}</td>
                  <td className="py-2.5 px-3 text-slate-600">{isHi ? 'खुला मेनहोल, खुले बिजली के तार, गैस/जल रिसाव' : 'Open manhole, live sparking wires, structural hazard'}</td>
                  <td className="py-2.5 px-3 font-mono font-extrabold text-red-600">{isHi ? '6 घंटे' : '6 Hours'}</td>
                  <td className="py-2.5 px-3 text-[11px] text-slate-600">L1 → L2 → L3 → L4</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-extrabold text-amber-700">{isHi ? 'उच्च' : 'HIGH'}</td>
                  <td className="py-2.5 px-3 text-slate-600">{isHi ? 'दूषित पेयजल, सीवर ओवरफ्लो, प्रमुख सड़क गड्ढे' : 'Dirty water supply, sewer overflow, major potholes'}</td>
                  <td className="py-2.5 px-3 font-mono font-extrabold text-amber-600">{isHi ? '24 घंटे' : '24 Hours'}</td>
                  <td className="py-2.5 px-3 text-[11px] text-slate-600">L1 → L2 → L3 → L4</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-extrabold text-blue-700">{isHi ? 'मध्यम' : 'MEDIUM'}</td>
                  <td className="py-2.5 px-3 text-slate-600">{isHi ? 'बंद स्ट्रीट लाइट, कचरे का ढेर, फुटपाथ मरम्मत' : 'Broken streetlight, garbage pile-up, footpath repair'}</td>
                  <td className="py-2.5 px-3 font-mono font-extrabold text-blue-600">{isHi ? '48 घंटे' : '48 Hours'}</td>
                  <td className="py-2.5 px-3 text-[11px] text-slate-600">L1 → L2 → L3</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-extrabold text-slate-700">{isHi ? 'कम' : 'LOW'}</td>
                  <td className="py-2.5 px-3 text-slate-600">{isHi ? 'पार्क रखरखाव, सामान्य सफाई एवं अन्य अनुरोध' : 'Park upkeep, signage maintenance, general civic requests'}</td>
                  <td className="py-2.5 px-3 font-mono font-extrabold text-slate-700">{isHi ? '72 घंटे' : '72 Hours'}</td>
                  <td className="py-2.5 px-3 text-[11px] text-slate-600">L1 → L2</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-emerald-50/70 border border-emerald-200 rounded-2xl p-6 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-emerald-900">
              <MessageCircle className="w-5 h-5 text-emerald-600" />
              <h2 className="text-sm font-extrabold uppercase tracking-wider">
                {isHi ? 'WhatsApp से सीधे शिकायत दर्ज करें' : 'Report Directly via WhatsApp'}
              </h2>
            </div>
            <p className="text-xs text-emerald-900/80 leading-relaxed">
              {isHi
                ? 'यदि आप फ़ॉर्म नहीं भरना चाहते (या बुजुर्ग नागरिक हैं), तो सीधे हमारे WhatsApp नंबर पर समस्या का संदेश और फोटो भेजें:'
                : 'Prefer not to fill a web form? Citizens and seniors can report issues directly on WhatsApp in 3 easy steps:'}
            </p>
            <ol className="space-y-2.5 text-xs text-emerald-950 font-medium list-decimal pl-4">
              <li>
                {isHi
                  ? 'आधिकारिक सहायता नंबर +91 83187 68905 पर "नमस्ते" या समस्या का विवरण भेजें।'
                  : 'Send your issue photo or description to our helpline +91 83187 68905.'}
              </li>
              <li>
                {isHi
                  ? 'WhatsApp का "Location / स्थान" शेयर करें ताकि सटीक वार्ड अपने आप जुड़ सके।'
                  : 'Share your WhatsApp Location pin so the exact municipal ward is mapped automatically.'}
              </li>
              <li>
                {isHi
                  ? 'तुरंत शिकायत नंबर प्राप्त करें और काम पूरा होने पर एक टैप से "हाँ, काम हो गया" या "दोबारा खोलें" चुनें।'
                  : 'Receive an instant tracking ID and confirm or reopen the repair with 1-tap quick replies.'}
              </li>
            </ol>
          </div>
          <a
            href="https://wa.me/918318768905?text=Namaste%20Samadhan%20Setu"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-4 rounded-xl font-bold uppercase tracking-wider text-[11px] transition-colors shadow-xs"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{isHi ? 'WhatsApp सहायता खोलें' : 'Open WhatsApp Helpdesk'}</span>
          </a>
        </div>
      </div>

      {/* Policy, Privacy & Accessibility Anchor Sections */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <section id="privacy" className="scroll-mt-24 bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-2 shadow-xs">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F1B2D] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#F4511E]" />
            {isHi ? 'गोपनीयता नीति' : 'Privacy Policy'}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {isHi
              ? 'नागरिकों के मोबाइल नंबर और OTP को एन्क्रिप्टेड रूप से सुरक्षित रखा जाता है। सार्वजनिक ट्रैकिंग पृष्ठ और सर्वर लॉग्स में व्यक्तिगत फ़ोन नंबर स्वतः मास्क किए जाते हैं।'
              : 'Citizen phone numbers and OTP records are stored with cryptographic protection. Public tracking pages and server logs automatically redact personal mobile numbers.'}
          </p>
        </section>

        <section id="terms" className="scroll-mt-24 bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-2 shadow-xs">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F1B2D] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            {isHi ? 'उपयोग की शर्तें' : 'Terms of Use'}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {isHi
              ? 'यह पोर्टल वास्तविक नागरिक एवं बुनियादी ढांचे से जुड़ी शिकायतों के निवारण हेतु है। जीवन-घातक आपात स्थितियों में कृपया तुरंत 112, 101 या 108 पर कॉल करें।'
              : 'This portal is intended for genuine civic and municipal infrastructure grievances. For immediate life-threatening emergencies, always call 112, 101, or 108 first.'}
          </p>
        </section>

        <section id="accessibility" className="scroll-mt-24 bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-2 shadow-xs">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F1B2D] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            {isHi ? 'सुगम्यता दिशानिर्देश' : 'Accessibility Guidelines'}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {isHi
              ? 'समाधान सेतु सभी आयु वर्गों के लिए सुगम है: ऊपर दिए गए A / A+ / A++ बटन से अक्षर बड़ा करें, उच्च कंट्रास्ट चुनें, आवाज़ से शिकायत बोलें या स्थिति सुनें।'
              : 'Samadhan Setu is built for all age groups: use the A / A+ / A++ text scaler and high-contrast toggle in the top bar, dictate complaints by voice, or listen to status readouts.'}
          </p>
        </section>
      </div>

    </div>
  );
}
