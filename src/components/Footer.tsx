import React from 'react';
import Logo from './Logo';
import { Mail, Phone, Clock, Linkedin, Facebook, Instagram, Youtube } from 'lucide-react';

interface FooterProps {
  setPage: (page: string) => void;
  language?: 'en' | 'hi';
}

export default function Footer({ setPage, language = 'en' }: FooterProps) {
  const isHi = language === 'hi';

  const quickLinks = [
    { id: 'home', label: isHi ? 'मुख्य पृष्ठ' : 'Home' },
    { id: 'raise', label: isHi ? 'शिकायत दर्ज करें' : 'Raise a Complaint' },
    { id: 'track', label: isHi ? 'ट्रैक शिकायत' : 'Track Complaint' },
    { id: 'transparency', label: isHi ? 'सार्वजनिक पारदर्शिता स्कोरकार्ड' : 'Public Transparency Scorecard' },
    { id: 'how-it-works', label: isHi ? 'यह कैसे काम करता है' : 'How It Works' },
    { id: 'help', label: isHi ? 'सहायता एवं समर्थन' : 'Help & Support' },
  ];

  const openHelpSection = (anchorId: string) => {
    setPage('help');
    setTimeout(() => {
      const el = document.getElementById(anchorId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
  };

  return (
    <footer className="bg-[#0F1B2D] text-white py-16 px-4 sm:px-6 lg:px-8 border-t-4 border-[#F4511E]">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-8">
          
          {/* Column 1: Brand description (spanning 5 columns) */}
          <div className="md:col-span-5 space-y-6">
            <Logo inverted={true} className="h-12" language={language} />
            <p className="text-gray-300 text-sm leading-relaxed max-w-md">
              {isHi
                ? 'समाधान सेतु एक समुदाय-संचालित नागरिक बुनियादी ढांचा मंच है। हम नागरिकों को स्थानीय समस्याओं की रिपोर्ट करने, ट्रैक करने और सत्यापित करने में सक्षम बनाते हैं, और स्वच्छ, सुरक्षित व बेहतर मोहल्लों के लिए नगर निगम विभागों के साथ मिलकर काम करते हैं।'
                : 'Samadhan Setu is a community-driven civic infrastructure platform. We empower citizens to report, track, and verify local issues, collaborating closely with municipal departments for cleaner, safer, and better-managed neighborhoods.'}
            </p>
            <div className="flex space-x-4">
              <a href="https://www.linkedin.com/in/samadhan-setu-service/" target="_blank" rel="noreferrer" className="p-2 rounded-full bg-white/5 hover:bg-white/10 hover:text-[#FF6A2A] transition-all" aria-label="LinkedIn">
                <Linkedin className="w-4 h-4" />
              </a>
              <a href="https://www.facebook.com/profile.php?id=61595067632267" target="_blank" rel="noreferrer" className="p-2 rounded-full bg-white/5 hover:bg-white/10 hover:text-[#FF6A2A] transition-all" aria-label="Facebook">
                <Facebook className="w-4 h-4" />
              </a>
              <a href="https://www.instagram.com/supportsamadhansetu/?hl=en" target="_blank" rel="noreferrer" className="p-2 rounded-full bg-white/5 hover:bg-white/10 hover:text-[#FF6A2A] transition-all" aria-label="Instagram">
                <Instagram className="w-4 h-4" />
              </a>
              <a href="https://youtube.com" target="_blank" rel="noreferrer" className="p-2 rounded-full bg-white/5 hover:bg-white/10 hover:text-[#FF6A2A] transition-all" aria-label="YouTube">
                <Youtube className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Column 2: Quick Links (spanning 3 columns) */}
          <div className="md:col-span-3 space-y-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#FF6A2A]">
              {isHi ? 'त्वरित लिंक' : 'Quick Links'}
            </h3>
            <ul className="space-y-3 text-sm">
              {quickLinks.map((link) => (
                <li key={link.id}>
                  <button
                    onClick={() => setPage(link.id)}
                    className="text-gray-300 hover:text-[#FF8A50] transition-colors text-left font-medium"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Support Contact (spanning 4 columns) */}
          <div className="md:col-span-4 space-y-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#FF6A2A]">
              {isHi ? 'आपातकालीन सहायता' : 'Emergency Support'}
            </h3>
            <div className="space-y-4 text-sm text-gray-300">
              <a href="mailto:supportsamadhansetu@gmail.com" className="flex items-center gap-3 group">
                <span className="p-2 rounded-lg bg-white/5 group-hover:bg-white/10 text-[#FF6A2A] transition-colors">
                  <Mail className="w-4 h-4" />
                </span>
                <span className="group-hover:text-white transition-colors">supportsamadhansetu@gmail.com</span>
              </a>
              
              <a href="tel:+918318768905" className="flex items-center gap-3 group">
                <span className="p-2 rounded-lg bg-white/5 group-hover:bg-white/10 text-[#FF6A2A] transition-colors">
                  <Phone className="w-4 h-4" />
                </span>
                <span className="group-hover:text-white transition-colors">+91 83187 68905</span>
              </a>

              <div className="flex items-start gap-3">
                <span className="p-2 rounded-lg bg-white/5 text-slate-400">
                  <Clock className="w-4 h-4" />
                </span>
                <div>
                  <p className="font-semibold text-white">
                    {isHi ? 'नागरिक हेल्पडेस्क समय' : 'Citizen Helpdesk Hours'}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {isHi ? 'सोम – शनि, सुबह 9:00 – शाम 6:00 बजे' : 'Mon – Sat, 9:00 AM – 6:00 PM IST'}
                  </p>
                </div>
              </div>
            </div>
          </div>

        </div>

        {/* Bottom copyright & legal banner */}
        <div className="border-t border-white/10 mt-12 pt-8 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-gray-400 font-sans">
          <p>
            {isHi
              ? '© 2026 समाधान सेतु। नगर निगम शिकायत निवारण प्रणाली।'
              : '© 2026 Samadhan Setu. Municipal Corporation Redressal Infrastructure.'}
          </p>
          <div className="flex gap-6">
            <button type="button" onClick={() => openHelpSection('privacy')} className="hover:text-white transition-colors">
              {isHi ? 'गोपनीयता नीति' : 'Privacy Policy'}
            </button>
            <button type="button" onClick={() => openHelpSection('terms')} className="hover:text-white transition-colors">
              {isHi ? 'उपयोग की शर्तें' : 'Terms of Use'}
            </button>
            <button type="button" onClick={() => openHelpSection('accessibility')} className="hover:text-white transition-colors">
              {isHi ? 'सुगम्यता दिशानिर्देश' : 'Accessibility Guidelines'}
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
