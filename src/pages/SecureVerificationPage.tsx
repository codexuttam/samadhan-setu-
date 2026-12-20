import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Star,
  Upload,
  Clock,
  MapPin,
  ArrowLeft,
  Loader2,
  ZoomIn,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import { tStatus } from '../i18n/translations';
import { compressImageForUpload } from '../lib/imageCompressor';

interface SecureTicketData {
  id: string;
  publicReference: string;
  department: string;
  category: string;
  subcategory?: string | null;
  title: string;
  description: string;
  address: string;
  area?: string | null;
  ward?: string | null;
  status: string;
  priority: string;
  resolutionNote?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  attachments?: Array<{ id: string; kind: string; name: string; url?: string | null }>;
  timeline?: Array<{ status: string; note?: string | null; timestamp: string; actor: string }>;
}

interface SecureVerificationPageProps {
  language?: 'en' | 'hi';
  setPage: (page: string) => void;
}

export default function SecureVerificationPage({
  language = 'en',
  setPage,
}: SecureVerificationPageProps) {
  const isHi = language === 'hi';
  const { token = '' } = useParams<{ token: string }>();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [ticket, setTicket] = useState<SecureTicketData | null>(null);
  const [tokenScope, setTokenScope] = useState<string>('');

  // Verification submission state
  const [outcome, setOutcome] = useState<'RESOLVED' | 'NOT_RESOLVED'>('RESOLVED');
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidencePreviewUrl, setEvidencePreviewUrl] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; caption: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedStatus, setSubmittedStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!evidenceFile) {
      setEvidencePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(evidenceFile);
    setEvidencePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [evidenceFile]);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox]);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setErrorMsg(isHi ? 'सत्यापन टोकन अनुपस्थित है।' : 'Verification token is missing.');
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setErrorMsg('');

    fetch(`/api/public/track/secure/${encodeURIComponent(token)}`, { signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data?.error?.message ||
              (isHi ? 'यह सत्यापन लिंक अमान्य या समाप्त हो गया है।' : 'This verification link is invalid or has expired.'),
          );
        }
        setTicket(data.ticket);
        setTokenScope(data.tokenScope || 'VIEW');
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return;
        setErrorMsg((err as Error).message);
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [token, isHi]);

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !ticket) return;

    if (outcome === 'NOT_RESOLVED' && !comment.trim()) {
      toast.error(
        isHi
          ? 'कृपया बताएँ कि समस्या अभी क्यों हल नहीं हुई है।'
          : 'Please explain why the issue is still not resolved.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('outcome', outcome);
      if (comment.trim()) {
        formData.append('comment', comment.trim());
        if (outcome === 'NOT_RESOLVED') {
          formData.append('reviewDescription', comment.trim());
        }
      }
      if (outcome === 'RESOLVED') {
        formData.append('rating', String(rating));
      }
      if (evidenceFile) {
        formData.append('evidence', evidenceFile);
      }

      const res = await fetch(`/api/public/verify/${encodeURIComponent(token)}`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error?.message || (isHi ? 'सत्यापन जमा नहीं हो सका।' : 'Could not submit verification.'));
      }

      setSubmittedStatus(data.status || (outcome === 'RESOLVED' ? 'RESOLVED' : 'REOPENED'));
      toast.success(
        outcome === 'RESOLVED'
          ? isHi
            ? '✓ आपकी पुष्टि दर्ज हो गई है! धन्यवाद।'
            : '✓ Resolution confirmed! Thank you for verifying.'
          : isHi
          ? '⚠️ शिकायत पुनः खोल दी गई है और वरिष्ठ अधिकारी को सूचित कर दिया गया है।'
          : '⚠️ Complaint reopened and escalated for re-inspection.',
      );
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-3 select-none">
        <Loader2 className="w-9 h-9 text-[#F4511E] animate-spin mx-auto" />
        <p className="text-xs font-bold text-[#0F1B2D]">
          {isHi ? 'सुरक्षित नागरिक सत्यापन लिंक जांचा जा रहा है...' : 'Validating secure citizen verification link...'}
        </p>
      </div>
    );
  }

  if (errorMsg || !ticket) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center select-none">
        <div className="bg-white border border-red-200 rounded-2xl p-8 shadow-xs space-y-4">
          <AlertTriangle className="w-11 h-11 text-red-500 mx-auto" />
          <h1 className="text-lg font-extrabold text-[#0F1B2D]">
            {isHi ? 'सत्यापन लिंक अमान्य या समाप्त' : 'Verification Link Invalid or Expired'}
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">{errorMsg}</p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPage('track')}
              className="bg-[#F4511E] hover:bg-[#FF6A2A] text-white px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider"
            >
              {isHi ? 'शिकायत आईडी से ट्रैक करें' : 'Track by Complaint ID'}
            </button>
            <button
              type="button"
              onClick={() => setPage('home')}
              className="border border-slate-200 hover:bg-slate-50 text-slate-700 px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider"
            >
              {isHi ? 'मुख्य पृष्ठ' : 'Home'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const canVerify =
    (tokenScope === 'VERIFY' || tokenScope === 'ANY') &&
    ticket.status === 'AWAITING_CITIZEN_VERIFICATION' &&
    !submittedStatus;

  return (
    <div className="max-w-4xl mx-auto px-4 py-10 space-y-6 text-xs">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setPage('home')}
          className="inline-flex items-center gap-1.5 text-slate-600 hover:text-[#F4511E] font-bold"
        >
          <ArrowLeft className="w-4 h-4" /> {isHi ? 'मुख्य पृष्ठ' : 'Back to Home'}
        </button>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px] uppercase tracking-wider">
          <ShieldCheck className="w-3.5 h-3.5" />
          {isHi ? 'सत्यापित सुरक्षित लिंक' : 'Verified Secure Token Link'}
        </span>
      </div>

      {/* Ticket Summary Card */}
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <span className="font-mono text-xs font-extrabold text-[#F4511E]">{ticket.publicReference}</span>
            <h1 className="text-xl font-extrabold text-[#0F1B2D] mt-1">{ticket.title}</h1>
            <p className="text-slate-500 mt-1">
              {ticket.department} · {ticket.category}
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-[#0F1B2D] font-bold uppercase text-[10px]">
            {tStatus(submittedStatus || ticket.status, language)}
          </span>
        </div>

        <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{ticket.description}</p>

        <div className="flex flex-wrap gap-4 text-slate-600 pt-2 border-t border-slate-100">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#F4511E]" />
            {ticket.address} {ticket.ward ? `(${ticket.ward})` : ''}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#F4511E]" />
            {new Date(ticket.createdAt).toLocaleString(isHi ? 'hi-IN' : 'en-IN')}
          </span>
        </div>

        {ticket.resolutionNote && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 block">
              {isHi ? 'अधिकारी का समाधान विवरण' : 'Officer Resolution Summary'}
            </span>
            <p className="text-emerald-950 font-medium">{ticket.resolutionNote}</p>
          </div>
        )}

        {/* Attachments & Resolution Proof Gallery */}
        {ticket.attachments && ticket.attachments.some((a) => Boolean(a.url)) && (
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-[#F4511E]" />
              {isHi ? 'साक्ष्य एवं समाधान फ़ोटो प्रमाण' : 'Evidence & Officer Resolution Photos'}
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {ticket.attachments
                .filter((a) => Boolean(a.url))
                .map((att) => {
                  const isResolution = String(att.kind || '').toUpperCase().includes('RESOLUTION');
                  const label = isResolution
                    ? isHi ? 'समाधान प्रमाण (अधिकारी)' : 'Resolution Proof'
                    : isHi ? 'मूल साक्ष्य (नागरिक)' : 'Citizen Evidence';
                  return (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => setLightbox({ url: att.url!, caption: `${label} — ${att.name}` })}
                      className={`group relative aspect-video rounded-xl overflow-hidden border bg-slate-100 cursor-pointer ${
                        isResolution ? 'border-emerald-300' : 'border-slate-200'
                      }`}
                    >
                      <img src={att.url!} alt={att.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      <span
                        className={`absolute bottom-1 left-1 px-1.5 py-0.5 rounded text-[8px] font-extrabold ${
                          isResolution ? 'bg-emerald-950/85 text-emerald-200' : 'bg-black/75 text-amber-200'
                        }`}
                      >
                        {label}
                      </span>
                      <span className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                        <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100" />
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </div>

      {/* Verification Form or Confirmation */}
      {submittedStatus ? (
        <div className="bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-6 text-center space-y-3">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
          <h2 className="text-base font-extrabold text-emerald-950">
            {isHi ? 'आपका सत्यापन सफलतापूर्वक दर्ज हो गया है' : 'Your Verification Has Been Recorded'}
          </h2>
          <p className="text-emerald-800">
            {isHi ? `अद्यतन स्थिति: ${tStatus(submittedStatus, 'hi')}` : `Updated Status: ${submittedStatus}`}
          </p>
        </div>
      ) : canVerify ? (
        <form onSubmit={handleSubmitVerification} className="bg-white border border-[#E5E7EB] rounded-2xl p-6 shadow-xs space-y-5">
          <div>
            <h2 className="text-base font-extrabold text-[#0F1B2D]">
              {isHi ? 'क्या आपकी समस्या पूरी तरह हल हो गई है?' : 'Has your grievance been completely resolved?'}
            </h2>
            <p className="text-slate-500 mt-1">
              {isHi
                ? 'कृपया कार्य की पुष्टि करें या यदि समस्या बनी हुई है तो शिकायत पुनः खोलें।'
                : 'Confirm if the work was completed satisfactorily, or dispute to reopen and escalate.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setOutcome('RESOLVED')}
              className={`p-4 rounded-xl border-2 text-left flex items-center gap-3 transition-all ${
                outcome === 'RESOLVED'
                  ? 'border-emerald-600 bg-emerald-50/60 text-emerald-950'
                  : 'border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <p className="font-extrabold text-xs">{isHi ? 'हाँ, समस्या हल हो गई' : 'Yes, Issue is Resolved'}</p>
                <p className="text-[11px] opacity-80">{isHi ? 'शिकायत को बंद करने की पुष्टि करें' : 'Confirm and close this grievance'}</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setOutcome('NOT_RESOLVED')}
              className={`p-4 rounded-xl border-2 text-left flex items-center gap-3 transition-all ${
                outcome === 'NOT_RESOLVED'
                  ? 'border-red-600 bg-red-50/60 text-red-950'
                  : 'border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <XCircle className="w-5 h-5 text-red-600 shrink-0" />
              <div>
                <p className="font-extrabold text-xs">{isHi ? 'नहीं, समस्या अभी भी बाकी है' : 'No, Still Not Resolved'}</p>
                <p className="text-[11px] opacity-80">{isHi ? 'पुनः निरीक्षण के लिए एस्केलेट करें' : 'Reopen and escalate to senior officer'}</p>
              </div>
            </button>
          </div>

          {outcome === 'RESOLVED' && (
            <div className="space-y-1.5">
              <label className="font-bold text-[#0F1B2D] uppercase tracking-wider block">
                {isHi ? 'संतुष्टि रेटिंग' : 'Satisfaction Rating'}
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1"
                  >
                    <Star
                      className={`w-6 h-6 ${star <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="font-bold text-[#0F1B2D] uppercase tracking-wider block">
              {outcome === 'RESOLVED'
                ? isHi
                  ? 'टिप्पणी (वैकल्पिक)'
                  : 'Feedback Comment (Optional)'
                : isHi
                ? 'विवाद का कारण *'
                : 'Reason for Dispute *'}
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              required={outcome === 'NOT_RESOLVED'}
              placeholder={
                outcome === 'RESOLVED'
                  ? isHi
                    ? 'कार्य की गुणवत्ता के बारे में अपने विचार साझा करें...'
                    : 'Share your feedback on the quality of work...'
                  : isHi
                  ? 'बताएँ कि अभी भी क्या समस्या बाकी है...'
                  : 'Describe what remains unfixed at the site...'
              }
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#F4511E]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-[#0F1B2D] uppercase tracking-wider block">
              {isHi ? 'फ़ोटो साक्ष्य संलग्न करें (वैकल्पिक)' : 'Attach Photo Evidence (Optional)'}
            </label>
            <label className="flex items-center gap-2 px-4 py-3 bg-slate-50 border border-dashed border-slate-300 rounded-xl cursor-pointer hover:border-[#F4511E]">
              <Upload className="w-4 h-4 text-[#F4511E]" />
              <span className="font-semibold text-slate-700 truncate">
                {evidenceFile
                  ? evidenceFile.name
                  : isHi
                  ? 'फ़ोटो चुनने के लिए क्लिक करें (JPEG/PNG)'
                  : 'Click to choose a photo (JPEG/PNG)'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const picked = e.target.files?.[0] || null;
                  if (!picked) {
                    setEvidenceFile(null);
                    return;
                  }
                  const { file } = await compressImageForUpload(picked);
                  setEvidenceFile(file);
                }}
                className="hidden"
              />
            </label>
            {evidencePreviewUrl && (
              <div className="flex items-center gap-3 p-2.5 bg-slate-50 border border-slate-200 rounded-xl mt-2">
                <img src={evidencePreviewUrl} alt="Preview" className="w-14 h-14 rounded-lg object-cover border border-slate-200" />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-[#0F1B2D] truncate">{evidenceFile?.name}</p>
                  <p className="text-[10px] text-slate-500">
                    {evidenceFile ? `${(evidenceFile.size / (1024 * 1024)).toFixed(2)} MB` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEvidenceFile(null)}
                  className="text-red-600 hover:bg-red-50 px-2 py-1 rounded font-bold text-[10px]"
                >
                  {isHi ? 'हटाएँ' : 'Remove'}
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={`w-full py-3 rounded-xl font-bold uppercase tracking-wider text-white transition-colors ${
              outcome === 'RESOLVED' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
            } disabled:opacity-60`}
          >
            {submitting
              ? isHi
                ? 'जमा हो रहा है...'
                : 'Submitting...'
              : outcome === 'RESOLVED'
              ? isHi
                ? 'समाधान की पुष्टि करें'
                : 'Confirm Resolution'
              : isHi
              ? 'शिकायत पुनः खोलें और एस्केलेट करें'
              : 'Dispute & Reopen Grievance'}
          </button>
        </form>
      ) : null}

      {/* Status Timeline */}
      {ticket.timeline && ticket.timeline.length > 0 && (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 shadow-xs space-y-4">
          <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#0F1B2D]">
            {isHi ? 'आधिकारिक स्थिति इतिहास' : 'Official Status History'}
          </h3>
          <div className="border-l-2 border-slate-200 pl-4 space-y-4">
            {ticket.timeline.map((h, i) => (
              <div key={i} className="space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0F1B2D]">{tStatus(h.status, language)}</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(h.timestamp).toLocaleString(isHi ? 'hi-IN' : 'en-IN')}
                  </span>
                </div>
                {h.note && <p className="text-slate-600">{h.note}</p>}
                <p className="text-[10px] text-slate-400 uppercase font-bold">{h.actor}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Fullscreen Photo Lightbox */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.caption}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl w-full bg-slate-950 rounded-2xl overflow-hidden border border-white/15 shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-white/10 text-white">
              <span className="text-xs font-bold truncate">{lightbox.caption}</span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label={isHi ? 'बंद करें' : 'Close'}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 flex items-center justify-center bg-black">
              <img src={lightbox.url} alt={lightbox.caption} className="max-h-[75vh] w-auto object-contain rounded-lg" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
