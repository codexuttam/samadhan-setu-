import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import InteractiveMap from '../components/InteractiveMap';
import OfficialReceiptModal from '../components/OfficialReceiptModal';
import { CATEGORIES, DEPARTMENTS, WARDS, Complaint, getDepartmentForCategory, computeSLADeadline, getSLADurationHours } from '../data/mockData';
import { tCategoryName, tCategoryDesc, tSubcategory, tWard, tPriority, tStatus } from '../i18n/translations';
import { enqueueOfflineComplaint } from '../lib/offlineQueue';
import { compressImageForUpload, formatBytesCompact } from '../lib/imageCompressor';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  UploadCloud,
  FileText,
  MapPin,
  Lock,
  Phone,
  Layers,
  Sparkles,
  Mic,
  Square,
  Crosshair,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Copy,
} from 'lucide-react';

const DRAFT_STORAGE_KEY = 'samadhan_setu_complaint_draft_v1';

interface RaiseComplaintPageProps {
  onAddComplaint: (complaint: Complaint) => void;
  setPage: (page: string) => void;
  setSelectedTrackedId: (id: string) => void;
  setTrackingInput: (id: string) => void;
  onOfflineQueueChange?: () => void;
  prefillData?: {
    title?: string;
    description?: string;
    categoryId?: string;
    priority?: 'low' | 'medium' | 'high' | 'critical';
    address?: string;
  } | null;
  language?: 'en' | 'hi';
}

export default function RaiseComplaintPage({
  onAddComplaint,
  setPage,
  setSelectedTrackedId,
  setTrackingInput,
  onOfflineQueueChange,
  prefillData,
  language = 'en',
}: RaiseComplaintPageProps) {
  const isHi = language === 'hi';
  const [currentStep, setCurrentStep] = useState(1);
  
  // Voice recording states for AI Speech-to-Text
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        setIsTranscribing(true);
        try {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          const reader = new FileReader();
          reader.readAsDataURL(audioBlob);
          reader.onloadend = async () => {
            const base64Data = (reader.result as string).split(',')[1];
            
            const response = await fetch('/api/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioData: base64Data, language }),
            });

            if (!response.ok) throw new Error('Transcription request failed');
            const data = await response.json();
            
            if (data.text && data.text.trim()) {
              setDescription(prev => prev ? prev + '\n' + data.text : data.text);
              if (!title && data.summary) {
                setTitle(data.summary);
              }
              if (data.categorySuggestion) {
                const match = CATEGORIES.find(c => 
                  c.name.toLowerCase().includes(data.categorySuggestion.toLowerCase()) ||
                  data.categorySuggestion.toLowerCase().includes(c.name.toLowerCase())
                );
                if (match) {
                  setCategoryId(match.id);
                  toast.success(
                    isHi
                      ? `✨ श्रेणी स्वतः पहचानी गई: ${tCategoryName(match.id, 'hi', match.name)}`
                      : `✨ Category auto-detected: ${match.name}`,
                  );
                }
              }
              if (data.priority && ['low', 'medium', 'high', 'critical'].includes(data.priority)) {
                setPriority(data.priority);
              }
              toast.success(isHi ? '🎙️ Gemini AI द्वारा आपकी आवाज़ का विश्लेषण पूरा हुआ!' : '🎙️ Voice grievance analyzed by Gemini AI!');
            } else {
              toast(isHi ? 'ऑडियो स्पष्ट नहीं था। कृपया माइक के पास बोलें।' : 'Could not transcribe audio. Speak closely into the microphone.');
            }
          };
        } catch (err) {
          console.error(err);
          toast(isHi ? 'ऑडियो ट्रांसक्रिप्शन में त्रुटि हुई।' : 'Error during audio transcription.');
        } finally {
          setIsTranscribing(false);
          stream.getTracks().forEach(track => track.stop());
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error(err);
      toast(
        isHi
          ? 'माइक्रोफ़ोन एक्सेस नहीं मिल सका! कृपया ब्राउज़र में माइक्रोफ़ोन की अनुमति दें।'
          : 'Could not access microphone! Grant microphone permissions to Samadhan Setu in your browser.',
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };
  
  // Form States
  const [categoryId, setCategoryId] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Dwarka, Delhi');
  const [wardId, setWardId] = useState('');
  const [pincode, setPincode] = useState('110075');
  const [lat, setLat] = useState(28.5823);
  const [lng, setLng] = useState(77.0500);
  const [isLocating, setIsLocating] = useState(false);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);

  // Sync AI Concierge prefill data if supplied
  useEffect(() => {
    if (prefillData) {
      if (prefillData.title) setTitle(prefillData.title);
      if (prefillData.description) setDescription(prefillData.description);
      if (prefillData.categoryId) setCategoryId(prefillData.categoryId);
      if (prefillData.priority) setPriority(prefillData.priority);
      if (prefillData.address) setAddress(prefillData.address);
      setCurrentStep(1);
    }
  }, [prefillData]);

  // Nearby active issues detection to prevent redundant complaints
  const [nearbyIssues, setNearbyIssues] = useState<Array<{
    id: string;
    publicReference?: string;
    title: string;
    distanceMeters: number;
    status: string;
  }>>([]);
  const [subscribedIssueIds, setSubscribedIssueIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('ss_upvoted_issues_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [issueUpvoteCounts, setIssueUpvoteCounts] = useState<Record<string, number>>({});

  const handleUpvoteNearby = async (issue: { id: string; publicReference?: string; title: string }) => {
    if (subscribedIssueIds.includes(issue.id)) return;
    const nextIds = [...subscribedIssueIds, issue.id];
    setSubscribedIssueIds(nextIds);
    try {
      localStorage.setItem('ss_upvoted_issues_v1', JSON.stringify(nextIds));
    } catch {}

    let count = (issueUpvoteCounts[issue.id] || 0) + 1;
    try {
      const targetRef = issue.publicReference || issue.id;
      const res = await fetch(`/api/public/complaints/${encodeURIComponent(targetRef)}/upvote`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.totalUpvotes === 'number') {
          count = data.totalUpvotes;
        }
      }
    } catch {
      // Keep local optimistic confirmation when offline
    }
    setIssueUpvoteCounts((prev) => ({ ...prev, [issue.id]: count }));
    toast.success(
      isHi
        ? `👍 ${issue.publicReference || issue.title} के लिए आपका समर्थन दर्ज (${count} प्रभावित नागरिक)!`
        : `👍 Recorded your +1 support for ${issue.publicReference || issue.title} (${count} affected)!`,
    );
  };

  useEffect(() => {
    if (lat && lng) {
      fetch(`/api/public/nearby?lat=${lat}&lng=${lng}${categoryId ? `&categoryId=${categoryId}` : ''}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.nearby && Array.isArray(data.nearby)) {
            setNearbyIssues(data.nearby);
          }
        })
        .catch(() => {});
    }
  }, [lat, lng, categoryId]);

  const [evidenceFiles, setEvidenceFiles] = useState<Array<{ name: string; size: string; type: string; url: string; file?: File }>>([]);
  
  const [citizenName, setCitizenName] = useState('Uttamraj Singh');
  const [citizenPhone, setCitizenPhone] = useState('+91 79881 44248');
  const [citizenEmail, setCitizenEmail] = useState('uttamrajsingh423@gmail.com');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [otpVerificationToken, setOtpVerificationToken] = useState<string>('DEMO_VERIFIED_TOKEN');
  const [isDemoOtpMode, setIsDemoOtpMode] = useState(false);
  const [isOtpBusy, setIsOtpBusy] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setInterval(() => {
      setOtpCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isTriaging, setIsTriaging] = useState(false);
  const [triageSummary, setTriageSummary] = useState<{
    priority: string;
    department?: string;
    reason?: string;
  } | null>(null);
  const [successComplaintId, setSuccessComplaintId] = useState<string | null>(null);
  const [submittedComplaint, setSubmittedComplaint] = useState<Complaint | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);

  // Restore saved complaint draft from localStorage on initial mount (unless prefillData is active)
  useEffect(() => {
    if (prefillData) return;
    const preselected = sessionStorage.getItem('preselected_category_id');
    if (preselected) return;
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (draft && (draft.title || draft.description || draft.address || draft.categoryId)) {
        if (draft.categoryId) setCategoryId(draft.categoryId);
        if (draft.subcategory) setSubcategory(draft.subcategory);
        if (draft.title) setTitle(draft.title);
        if (draft.description) setDescription(draft.description);
        if (draft.priority && ['low', 'medium', 'high', 'critical'].includes(draft.priority)) {
          setPriority(draft.priority);
        }
        if (draft.address) setAddress(draft.address);
        if (draft.city) setCity(draft.city);
        if (draft.wardId) setWardId(draft.wardId);
        if (draft.pincode) setPincode(draft.pincode);
        if (typeof draft.lat === 'number') setLat(draft.lat);
        if (typeof draft.lng === 'number') setLng(draft.lng);
        setDraftRestored(true);
      }
    } catch {
      // Ignore malformed draft payload
    }
  }, []);

  // Auto-save active draft fields to localStorage while composing
  useEffect(() => {
    if (currentStep === 7 || successComplaintId) return;
    const hasContent = Boolean(title.trim() || description.trim() || address.trim() || categoryId);
    if (!hasContent) return;
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          categoryId,
          subcategory,
          title,
          description,
          priority,
          address,
          city,
          wardId,
          pincode,
          lat,
          lng,
          savedAt: new Date().toISOString(),
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [categoryId, subcategory, title, description, priority, address, city, wardId, pincode, lat, lng, currentStep, successComplaintId]);

  const handleSmartTriage = async () => {
    const combined = `${title} ${description}`.trim();
    if (combined.length < 6) {
      toast(isHi ? 'AI विश्लेषण के लिए कृपया पहले शीर्षक या विवरण लिखें।' : 'Please type a short title or description first for AI triage.');
      return;
    }
    setIsTriaging(true);
    try {
      const res = await fetch('/api/ai/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: combined }),
      });
      if (!res.ok) throw new Error('Triage failed');
      const data = await res.json();
      const prio = String(data.priority || '').toLowerCase();
      if (['low', 'medium', 'high', 'critical'].includes(prio)) {
        setPriority(prio as 'low' | 'medium' | 'high' | 'critical');
      }
      if (data.suggestedCategory) {
        const lower = String(data.suggestedCategory).toLowerCase();
        const mappedCat =
          (lower.includes('road') || lower.includes('pothole')) ? 'roads_potholes'
          : (lower.includes('light') || lower.includes('electr')) ? 'street_lights'
          : (lower.includes('water') || lower.includes('drain') || lower.includes('sewer')) ? 'water_drainage'
          : (lower.includes('garbage') || lower.includes('sanit')) ? 'garbage_sanitation'
          : (lower.includes('safety') || lower.includes('hazard') || lower.includes('park')) ? 'public_safety'
          : '';
        if (mappedCat) {
          setCategoryId(mappedCat);
          const catObj = CATEGORIES.find((c) => c.id === mappedCat);
          if (catObj && catObj.subcategories.length > 0 && !catObj.subcategories.includes(subcategory)) {
            setSubcategory(catObj.subcategories[0]);
          }
        }
      }
      setTriageSummary({
        priority: prio || priority,
        department: data.suggestedDepartment,
        reason: data.urgencyReason,
      });
      toast.success(
        isHi
          ? `✨ AI प्राथमिकता निर्धारित: ${tPriority(prio || priority, 'hi')}`
          : `✨ AI detected priority: ${(prio || priority).toUpperCase()}`,
      );
    } catch {
      toast.error(isHi ? 'AI विश्लेषण अभी उपलब्ध नहीं है।' : 'AI triage is temporarily unavailable.');
    } finally {
      setIsTriaging(false);
    }
  };

  const handleClearDraft = () => {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    setCategoryId('');
    setSubcategory('');
    setTitle('');
    setDescription('');
    setPriority('medium');
    setAddress('');
    setWardId('');
    setDraftRestored(false);
    setCurrentStep(1);
    toast(isHi ? 'ड्राफ़्ट साफ़ कर दिया गया है।' : 'Saved draft cleared.');
  };

  // Load preselected category from homepage if any
  useEffect(() => {
    const preselected = sessionStorage.getItem('preselected_category_id');
    if (preselected) {
      setCategoryId(preselected);
      const cat = CATEGORIES.find(c => c.id === preselected);
      if (cat && cat.subcategories.length > 0) {
        setSubcategory(cat.subcategories[0]);
      }
      sessionStorage.removeItem('preselected_category_id');
    }
  }, []);

  const handleCategorySelect = (id: string) => {
    setCategoryId(id);
    const cat = CATEGORIES.find(c => c.id === id);
    if (cat && cat.subcategories.length > 0) {
      setSubcategory(cat.subcategories[0]);
    }
    setCurrentStep(2);
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error(isHi ? 'आपका ब्राउज़र जियोलोकेशन का समर्थन नहीं करता।' : 'Geolocation is not supported by your browser.');
      return;
    }

    setIsLocating(true);
    toast.loading(isHi ? '📡 लाइव लोकेशन के लिए डिवाइस GPS प्राप्त किया जा रहा है...' : '📡 Accessing device GPS for real-time location...', { id: 'gps-fetch' });

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = Number(pos.coords.latitude.toFixed(5));
        const longitude = Number(pos.coords.longitude.toFixed(5));
        const accuracy = Math.round(pos.coords.accuracy);

        setLat(latitude);
        setLng(longitude);
        setLocationAccuracy(accuracy);

        // Attempt reverse geocoding via OpenStreetMap Nominatim
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`
          );
          if (res.ok) {
            const data = await res.json();
            const addr = data.address || {};
            const roadOrSuburb = addr.road || addr.suburb || addr.neighbourhood || addr.residential || (isHi ? 'GPS स्थान क्षेत्र' : 'GPS Located Area');
            const sectorOrColony = addr.suburb || addr.city_district || 'Dwarka';
            const cityResolved = addr.city || addr.town || addr.state_district || 'Dwarka, Delhi';
            const post = addr.postcode || '110075';

            setAddress(`${roadOrSuburb}, ${sectorOrColony}`);
            setPincode(post);
            setCity(cityResolved);

            // Match ward automatically if possible
            if (!wardId && WARDS.length > 0) {
              setWardId(WARDS[0].id);
            }

            toast.success(
              isHi ? `📍 लाइव GPS लॉक हुआ: ${roadOrSuburb} (सटीकता: ±${accuracy} मी)` : `📍 Live GPS locked: ${roadOrSuburb} (Acc: ±${accuracy}m)`,
              { id: 'gps-fetch' },
            );
          } else {
            throw new Error('Reverse geocode failed');
          }
        } catch {
          setAddress(isHi ? 'सेक्टर 10 / द्वारका लाइव निर्देशांक के पास' : `Near Sector 10 / Dwarka Live Coordinates`);
          setPincode('110075');
          if (!wardId && WARDS.length > 0) setWardId(WARDS[0].id);
          toast.success(
            isHi ? `📍 लाइव GPS निर्देशांक लॉक हुए: अक्षांश ${latitude}, देशांतर ${longitude} (±${accuracy} मी)` : `📍 Live GPS coordinates locked: Lat ${latitude}, Lng ${longitude} (±${accuracy}m)`,
            { id: 'gps-fetch' },
          );
        } finally {
          setIsLocating(false);
        }
      },
      (err) => {
        setIsLocating(false);
        let errorMsg = isHi ? 'GPS लोकेशन प्राप्त करने में विफल।' : 'Failed to retrieve GPS location.';
        if (err.code === err.PERMISSION_DENIED) {
          errorMsg = isHi ? 'लोकेशन अनुमति अस्वीकृत। कृपया ब्राउज़र में लोकेशन एक्सेस चालू करें।' : 'Location permission denied. Please allow location access in your browser.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          errorMsg = isHi ? 'लोकेशन उपलब्ध नहीं है। सुनिश्चित करें कि डिवाइस GPS चालू है।' : 'Location position unavailable. Ensure device GPS is enabled.';
        } else if (err.code === err.TIMEOUT) {
          errorMsg = isHi ? 'लोकेशन अनुरोध का समय समाप्त हो गया। कृपया पुनः प्रयास करें।' : 'Location request timed out. Please try again.';
        }
        toast.error(`⚠️ ${errorMsg}`, { id: 'gps-fetch' });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };

  const handleMapPin = (data: { lat: number; lng: number; wardId: string; address: string }) => {
    setLat(data.lat);
    setLng(data.lng);
    setWardId(data.wardId);
    setAddress(data.address);
    // Auto-fill pincode based on ward or Delhi defaults
    if (data.wardId === 'ward_12') setPincode('110075');
    else if (data.wardId === 'ward_8') setPincode('110077');
    else if (data.wardId === 'ward_5') setPincode('110078');
    else if (data.wardId === 'ward_14') setPincode('110078');
  };

  const MAX_EVIDENCE_FILES = 5;
  const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

  const evidenceUrlsRef = useRef<string[]>([]);
  useEffect(() => {
    evidenceUrlsRef.current = evidenceFiles.map((f) => f.url);
  }, [evidenceFiles]);

  useEffect(() => {
    return () => {
      for (const url of evidenceUrlsRef.current) {
        if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
      }
    };
  }, []);

  const handleFileUploadSimulated = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const incoming = Array.from(e.target.files);
    e.target.value = '';
    const remainingSlots = MAX_EVIDENCE_FILES - evidenceFiles.length;
    if (remainingSlots <= 0) {
      toast.error(isHi ? `अधिकतम ${MAX_EVIDENCE_FILES} फ़ाइलें संलग्न की जा सकती हैं।` : `You can attach up to ${MAX_EVIDENCE_FILES} files.`);
      return;
    }

    const accepted: Array<{ name: string; size: string; type: string; url: string; file?: File }> = [];
    let totalSavedBytes = 0;

    for (const rawFile of incoming.slice(0, remainingSlots)) {
      if (rawFile.size > MAX_FILE_SIZE_BYTES) {
        toast.error(
          isHi
            ? `"${rawFile.name}" 10MB से बड़ा है और छोड़ा गया।`
            : `"${rawFile.name}" exceeds 10MB limit and was skipped.`,
        );
        continue;
      }
      const { file, originalBytes, compressedBytes, wasCompressed } = await compressImageForUpload(rawFile);
      if (wasCompressed) {
        totalSavedBytes += Math.max(0, originalBytes - compressedBytes);
      }
      accepted.push({
        name: file.name,
        size: formatBytesCompact(file.size),
        type: file.type || 'image/jpeg',
        url: URL.createObjectURL(file),
        file,
      });
    }

    if (incoming.length > remainingSlots) {
      toast(
        isHi
          ? `केवल पहले ${remainingSlots} फ़ाइल(ें) जोड़ी गईं (अधिकतम ${MAX_EVIDENCE_FILES})।`
          : `Only the first ${remainingSlots} file(s) were added (max ${MAX_EVIDENCE_FILES}).`,
      );
    }

    if (accepted.length > 0) {
      setEvidenceFiles((prev) => [...prev, ...accepted]);
      if (totalSavedBytes > 50 * 1024) {
        toast.success(
          isHi
            ? `⚡ तेज़ अपलोड हेतु फ़ोटो ऑप्टिमाइज़ की गई (${formatBytesCompact(totalSavedBytes)} डेटा बचाया गया)`
            : `⚡ Photo optimized for fast upload (saved ${formatBytesCompact(totalSavedBytes)})`,
        );
      }
    }
  };

  const handleSendOtp = async () => {
    if (otpCooldown > 0) return;
    const cleanedPhone = citizenPhone.replace(/\s+/g, '');
    const digitsOnly = cleanedPhone.replace(/\D/g, '');
    if (digitsOnly.length < 10) {
      setOtpError(isHi ? 'कृपया वैध 10-अंकीय मोबाइल नंबर दर्ज करें।' : 'Please enter a valid 10-digit mobile number.');
      return;
    }
    setIsOtpBusy(true);
    setOtpError('');

    try {
      const res = await fetch('/api/public/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanedPhone, purpose: 'CREATE_TICKET' }),
      });

      if (res.ok) {
        const data = await res.json();
        setOtpChallengeId(data.challengeId || null);
        setIsDemoOtpMode(false);
        setOtpSent(true);
        setOtpCooldown(30);
        const devHint = data.devCode
          ? isHi
            ? ` (डेव कोड: ${data.devCode})`
            : ` (Dev code: ${data.devCode})`
          : '';
        toast.success(
          isHi
            ? `🔐 OTP भेजा गया! कृपया 6-अंकीय कोड दर्ज करें।${devHint}`
            : `🔐 OTP dispatched! Enter your 6-digit verification code.${devHint}`,
        );
        return;
      }
      if (res.status < 500) {
        const errData = await res.json().catch(() => ({}));
        setOtpError(errData?.error?.message || (isHi ? 'OTP भेजने में त्रुटि हुई।' : 'Could not send OTP.'));
        return;
      }
    } catch {
      // Network/DB offline fallback below
    } finally {
      setIsOtpBusy(false);
    }

    // Graceful offline/demo fallback when DB is unreachable
    setOtpChallengeId(null);
    setIsDemoOtpMode(true);
    setOtpSent(true);
    setOtpCooldown(30);
    toast(
      isHi
        ? '🔐 डेमो OTP मोड सक्रिय! सत्यापन के लिए कोड "2026" दर्ज करें।'
        : '🔐 Demo OTP mode active (DB offline)! Enter code "2026" to verify.',
    );
  };

  const handleVerifyOtp = async () => {
    const code = otpCode.trim();
    if (!code) return;
    setOtpError('');

    if (isDemoOtpMode || !otpChallengeId) {
      if (code === '2026') {
        setOtpVerificationToken('DEMO_VERIFIED_TOKEN');
        setOtpVerified(true);
        toast.success(isHi ? '✓ मोबाइल नंबर सत्यापित!' : '✓ Mobile number verified!');
      } else {
        setOtpError(
          isHi
            ? 'अमान्य कोड! इस डेमो सत्यापन के लिए "2026" दर्ज करें।'
            : 'Invalid code! Enter "2026" for this demo verification.',
        );
      }
      return;
    }

    setIsOtpBusy(true);
    try {
      const res = await fetch('/api/public/otp/verify-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: otpChallengeId, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        setOtpError(
          data?.error?.message || (isHi ? 'OTP कोड गलत या समाप्त हो गया है।' : 'Invalid or expired OTP code.'),
        );
        return;
      }
      setOtpVerificationToken(data.token);
      setOtpVerified(true);
      toast.success(isHi ? '✓ मोबाइल नंबर OTP द्वारा सत्यापित!' : '✓ Mobile number verified via OTP!');
    } catch {
      setOtpError(isHi ? 'OTP सत्यापन नेटवर्क त्रुटि। पुनः प्रयास करें।' : 'Network error verifying OTP. Please retry.');
    } finally {
      setIsOtpBusy(false);
    }
  };

  const handleFormSubmission = async () => {
    setIsSubmitting(true);

    let generatedId = `SS-2026-${Math.floor(100000 + Math.random() * 900000)}`;
    const matchedDept = getDepartmentForCategory(categoryId);

    const fieldsPayload: Record<string, string> = {
      categoryId: categoryId || 'roads_potholes',
      ...(subcategory ? { subcategory } : {}),
      priority: priority.toUpperCase(),
      title: title || 'Civic infrastructure repair required',
      description: description || 'Citizen reported civic infrastructure issue.',
      address: address || 'Main Road Intersection',
      area: address || 'Dwarka',
      ...(wardId ? { wardId } : {}),
      city: city || 'Dwarka, Delhi',
      pincode: pincode || '110075',
      ...(lat ? { latitude: lat.toString() } : {}),
      ...(lng ? { longitude: lng.toString() } : {}),
      phone: citizenPhone || '+919876543210',
      otpVerificationToken: otpVerificationToken || 'DEMO_VERIFIED_TOKEN',
    };

    const queueOffline = async () => {
      await enqueueOfflineComplaint({
        localId: generatedId,
        createdAt: new Date().toISOString(),
        fields: fieldsPayload,
        files: evidenceFiles
          .filter((item): item is typeof item & { file: File } => Boolean(item.file))
          .map((item) => ({ name: item.file.name, type: item.file.type || 'image/jpeg', blob: item.file })),
      });
      onOfflineQueueChange?.();
      toast(
        isHi
          ? `📶 ऑफ़लाइन कतार में सुरक्षित (${generatedId}) — इंटरनेट आते ही स्वतः अपलोड हो जाएगी!`
          : `📶 Saved to offline queue (${generatedId}) — will auto-sync when online!`,
      );
    };

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await queueOffline();
      } else {
        const formData = new FormData();
        for (const [k, v] of Object.entries(fieldsPayload)) {
          formData.append(k, v);
        }
        for (const item of evidenceFiles) {
          if (item.file) {
            formData.append('evidence', item.file);
          }
        }

        const res = await fetch('/api/public/complaints', {
          method: 'POST',
          body: formData,
        });

        if (res.ok) {
          const data = await res.json();
          if (data.publicReference) {
            generatedId = data.publicReference;
          } else if (data.ticket?.publicReference) {
            generatedId = data.ticket.publicReference;
          }
        }
      }
    } catch (err) {
      console.warn('Backend complaint sync fallback:', err);
      if (typeof navigator === 'undefined' || !navigator.onLine || err instanceof TypeError) {
        await queueOffline().catch(() => {});
      }
    }

    const createdComplaint: Complaint = {
      id: generatedId,
      citizenId: 'cit_uttam',
      citizenName: citizenName || 'Anonymous Citizen',
      citizenPhone: citizenPhone || '+919876543210',
      citizenEmail,
      categoryId,
      subcategory,
      departmentId: matchedDept,
      wardId: wardId || 'ward_12',
      title,
      description,
      priority,
      latitude: lat,
      longitude: lng,
      address: address || 'Main Road Intersection',
      city,
      pincode,
      status: 'Submitted',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      slaDeadline: computeSLADeadline(new Date().toISOString(), priority),
      slaBreached: false,
      evidenceUrls: evidenceFiles.map((f: any) => f.url || 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?w=400&auto=format&fit=crop&q=60'),
    };

    localStorage.removeItem(DRAFT_STORAGE_KEY);
    setDraftRestored(false);
    onAddComplaint(createdComplaint);
    setSuccessComplaintId(generatedId);
    setSubmittedComplaint(createdComplaint);
    setIsSubmitting(false);
    setCurrentStep(7); // success page step
  };

  const selectedCategoryObj = CATEGORIES.find(c => c.id === categoryId);

  return (
    <div className="max-w-4xl mx-auto px-4 py-10 select-none">
      
      {/* Step Indicators Header */}
      {currentStep <= 6 && (
        <div className="mb-10">
          <div className="flex justify-between items-center text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">
            <button
              onClick={() => {
                if (currentStep > 1) setCurrentStep(currentStep - 1);
                else setPage('home');
              }}
              className="flex items-center gap-1.5 hover:text-[#F4511E] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> {isHi ? 'वापस' : 'Back'}
            </button>
            <span>{isHi ? `चरण ${currentStep} / 6` : `Step ${currentStep} of 6`}</span>
          </div>

          <div className="grid grid-cols-6 gap-2 h-1.5 bg-slate-200 rounded-full overflow-hidden">
            {[1, 2, 3, 4, 5, 6].map((num) => (
              <div
                key={num}
                className={`h-full transition-all duration-300 ${
                  currentStep >= num ? 'bg-[#F4511E]' : 'bg-slate-200'
                }`}
              />
            ))}
          </div>

          {draftRestored && (
            <div className="mt-4 bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900">
              <span className="font-semibold">
                {isHi
                  ? '📝 आपका अधूरा शिकायत ड्राफ़्ट स्वतः पुनर्स्थापित कर दिया गया है।'
                  : '📝 Your saved grievance draft has been automatically restored.'}
              </span>
              <div className="flex items-center gap-2">
                {categoryId && currentStep === 1 && (
                  <button
                    type="button"
                    onClick={() => setCurrentStep(2)}
                    className="bg-[#0F1B2D] hover:bg-slate-800 text-white px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider"
                  >
                    {isHi ? 'ड्राफ़्ट जारी रखें →' : 'Resume Draft →'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClearDraft}
                  className="inline-flex items-center gap-1 text-red-700 hover:text-red-900 font-bold text-[10px] uppercase tracking-wider px-2 py-1 rounded hover:bg-red-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  {isHi ? 'ड्राफ़्ट मिटाएँ' : 'Clear Draft'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 1: CHOOSE CATEGORY */}
      {currentStep === 1 && (
        <div className="space-y-6">
          <div className="text-center space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B2D]">
              {isHi ? 'समस्या क्या है?' : 'What is the issue?'}
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B]">
              {isHi
                ? 'वह श्रेणी चुनें जो आपकी नागरिक शिकायत से सबसे अच्छी तरह मेल खाती हो।'
                : 'Select the category that best matches your civic complaint.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
            {CATEGORIES.map((category) => (
              <button
                key={category.id}
                onClick={() => handleCategorySelect(category.id)}
                className={`flex items-center text-left p-5 rounded-xl border bg-white hover:border-[#F4511E] hover:scale-[1.01] transition-all group ${
                  categoryId === category.id ? 'border-[#F4511E] ring-1 ring-[#F4511E]' : 'border-[#E5E7EB]'
                }`}
              >
                <div className={`p-3 rounded-lg mr-4 border ${category.bgTint}`}>
                  {category.id === 'roads_potholes' && <Layers className="w-6 h-6 shrink-0" />}
                  {category.id !== 'roads_potholes' && <Sparkles className="w-6 h-6 shrink-0" />}
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-[#0F1B2D] group-hover:text-[#F4511E]">
                    {tCategoryName(category.id, language, category.name)}
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {tCategoryDesc(category.id, language, category.description)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* STEP 2: DESCRIBE ISSUE DETAILS */}
      {currentStep === 2 && (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <h2 className="text-xl font-extrabold text-[#0F1B2D]">
              {isHi ? 'समस्या का विवरण' : 'Issue Details'}
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              {isHi
                ? 'स्पष्ट शीर्षक, उप-श्रेणी चुनें और समस्या का पूरा विवरण लिखें।'
                : 'Provide a clear title, category sub-type, and write a detailed description.'}
            </p>
          </div>

          <div className="space-y-4 text-xs">
            {/* Category summary banner */}
            <div className="p-3.5 bg-slate-50 border border-slate-100 rounded-lg flex justify-between items-center">
              <div>
                <span className="text-[10px] text-[#64748B] uppercase tracking-wider block font-bold">
                  {isHi ? 'चयनित श्रेणी' : 'Category selected'}
                </span>
                <span className="font-bold text-[#0F1B2D]">
                  {selectedCategoryObj ? tCategoryName(selectedCategoryObj.id, language, selectedCategoryObj.name) : ''}
                </span>
              </div>
              <button onClick={() => setCurrentStep(1)} className="text-[#F4511E] font-bold hover:underline">
                {isHi ? 'बदलें' : 'Change'}
              </button>
            </div>

            {/* Subcategory */}
            <div className="flex flex-col gap-1.5">
              <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                {isHi ? 'विशिष्ट उप-श्रेणी *' : 'Specific Sub-Category *'}
              </label>
              <select
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#F4511E]"
              >
                {selectedCategoryObj?.subcategories.map(sub => (
                  <option key={sub} value={sub}>{tSubcategory(sub, language)}</option>
                ))}
              </select>
            </div>

            {/* Complaint Title */}
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between items-center">
                <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                  {isHi ? 'शिकायत का शीर्षक *' : 'Complaint Title *'}
                </label>
                <span className={`text-[10px] font-mono ${title.trim().length < 5 ? 'text-slate-400' : 'text-emerald-600 font-bold'}`}>
                  {title.length}/120
                </span>
              </div>
              <input
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isHi ? 'जैसे: DPS स्कूल के मुख्य द्वार के सामने बड़ा खुला गड्ढा' : 'e.g. Huge open pothole opposite DPS school entrance'}
                className="w-full px-3 py-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#F4511E] text-[#0F172A]"
                required
              />
            </div>

            {/* Description */}
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                  {isHi ? 'विस्तृत विवरण *' : 'Detailed Description *'}
                </label>
                
                {/* Voice Dictation & Smart AI Triage Interface */}
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleSmartTriage}
                    disabled={isTriaging || (title.trim().length + description.trim().length) < 6}
                    className="flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 border border-indigo-200 text-indigo-700 px-2.5 py-1 rounded text-[10px] font-extrabold uppercase tracking-wider shadow-xs transition-all"
                  >
                    {isTriaging ? (
                      <Loader2 className="w-2.5 h-2.5 animate-spin shrink-0" />
                    ) : (
                      <Sparkles className="w-2.5 h-2.5 shrink-0" />
                    )}
                    <span>{isHi ? 'AI प्राथमिकता जाँचें' : 'AI Auto-Triage'}</span>
                  </button>
                  {isTranscribing ? (
                    <span className="flex items-center gap-1.5 text-[10px] text-orange-500 font-extrabold animate-pulse">
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-600 animate-ping" />
                      {isHi ? 'ऑडियो लिखा जा रहा है...' : 'Transcribing Audio...'}
                    </span>
                  ) : isRecording ? (
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="flex items-center gap-1 bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 rounded text-[10px] font-extrabold uppercase tracking-wider shadow-xs animate-pulse"
                    >
                      <Square className="w-2.5 h-2.5 fill-white shrink-0" /> {isHi ? 'रिकॉर्डिंग रोकें' : 'Stop Recording'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startRecording}
                      className="flex items-center gap-1 bg-orange-50 hover:bg-orange-100 border border-orange-100 text-[#F4511E] px-2.5 py-1 rounded text-[10px] font-extrabold uppercase tracking-wider shadow-xs transition-all"
                    >
                      <Mic className="w-2.5 h-2.5 text-[#F4511E] shrink-0" /> {isHi ? 'आवाज़ से बोलें (AI)' : 'Dictate with Voice (AI)'}
                    </button>
                  )}
                </div>
              </div>
              <textarea
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isHi
                    ? 'कृपया समस्या का सटीक विवरण, सुरक्षा जोखिम और नज़दीकी लैंडमार्क लिखें ताकि वार्ड अधिकारी स्थान तुरंत ढूंढ सकें।'
                    : 'Please describe the exact issue, safety risks, and specify landmark guides if any to help ward officers find the site immediately.'
                }
                rows={5}
                className="w-full px-3 py-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#F4511E] text-[#0F172A]"
                required
              />
              <div className="flex justify-between items-center text-[10px] text-slate-400">
                <span>
                  {description.trim().length < 10
                    ? isHi ? 'कम से कम 10 अक्षर लिखें' : 'Please enter at least 10 characters'
                    : isHi ? '✓ पर्याप्त विवरण दर्ज किया गया' : '✓ Clear detail length met'}
                </span>
                <span className="font-mono">{description.length}/2000</span>
              </div>

              {triageSummary && (
                <div className="bg-indigo-50/80 border border-indigo-200 rounded-xl px-3.5 py-2.5 text-[11px] text-indigo-900 space-y-0.5">
                  <p className="font-extrabold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    {isHi
                      ? `AI विश्लेषण परिणाम: ${tPriority(triageSummary.priority, 'hi')} प्राथमिकता`
                      : `AI Triage Result: ${triageSummary.priority.toUpperCase()} Priority`}
                  </p>
                  {triageSummary.department && (
                    <p className="text-indigo-800">
                      {isHi ? 'सुझाया गया विभाग:' : 'Suggested Department:'} <strong>{triageSummary.department}</strong>
                    </p>
                  )}
                  {triageSummary.reason && <p className="text-indigo-700">{triageSummary.reason}</p>}
                </div>
              )}
            </div>

            {/* Priority Selector */}
            <div className="flex flex-col gap-1.5">
              <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                {isHi ? 'तात्कालिकता स्तर (प्राथमिकता) *' : 'Urgency Level *'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {(['low', 'medium', 'high', 'critical'] as const).map((pri) => (
                  <button
                    key={pri}
                    type="button"
                    onClick={() => setPriority(pri)}
                    className={`py-2 px-3 rounded-lg border text-center font-bold uppercase tracking-wider text-[10px] transition-all ${
                      priority === pri
                        ? 'bg-[#0F1B2D] border-[#0F1B2D] text-white shadow-xs'
                        : 'border-[#E5E7EB] bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {tPriority(pri, language)}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                {priority === 'low' && (isHi ? 'SLA समय-सीमा: 72 घंटे समाधान समय।' : 'SLA Deadline: 72 hours response time.')}
                {priority === 'medium' && (isHi ? 'SLA समय-सीमा: 48 घंटे समाधान समय।' : 'SLA Deadline: 48 hours response time.')}
                {priority === 'high' && (isHi ? 'SLA समय-सीमा: 24 घंटे समाधान समय।' : 'SLA Deadline: 24 hours response time.')}
                {priority === 'critical' && (isHi ? 'SLA समय-सीमा: 6 घंटे आपातकालीन कार्रवाई।' : 'SLA Deadline: 6 hours emergency response.')}
              </p>
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button
              onClick={() => {
                if (title.trim() && description.trim()) setCurrentStep(3);
                else toast(isHi ? 'कृपया सभी अनिवार्य फ़ील्ड भरें!' : 'Please fill in all required fields!');
              }}
              className="flex items-center gap-1.5 bg-[#F4511E] hover:bg-[#FF6A2A] text-white px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
            >
              {isHi ? 'अगला: स्थान चुनें' : 'Next: Location'} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: SPECIFY LOCATION */}
      {currentStep === 3 && (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-[#0F1B2D]">
                {isHi ? 'समस्या कहाँ है?' : 'Where is the issue?'}
              </h2>
              <p className="text-xs text-[#64748B] mt-1">
                {isHi
                  ? 'नक्शे पर स्थान पिन करें, लाइव GPS से पता चुनें, या पता स्वयं दर्ज करें।'
                  : 'Pin the location on the map, auto-detect with live GPS, or enter address manually.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={isLocating}
              className="flex items-center gap-2 text-xs font-bold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-75 shadow-xs px-3.5 py-2 rounded-lg transition-all shrink-0 cursor-pointer"
            >
              {isLocating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{isHi ? 'डिवाइस GPS प्राप्त हो रहा है...' : 'Accessing Device GPS...'}</span>
                </>
              ) : (
                <>
                  <Crosshair className="w-3.5 h-3.5 text-blue-200" />
                  <span>{isHi ? 'मेरा लाइव लोकेशन उपयोग करें' : 'Use My Real-Time Location'}</span>
                </>
              )}
            </button>
          </div>

          {/* Quick Notice about browser permission */}
          <div className="bg-blue-50/70 border border-blue-100 rounded-xl p-3 flex items-start gap-2.5 text-xs text-[#1E3A8A]">
            <span className="text-base shrink-0 mt-0.5">💡</span>
            <div>
              <p className="font-semibold text-blue-900">
                {isHi ? 'लाइव GPS पहचान कैसे काम करती है:' : 'How Real-Time GPS Detection Works:'}
              </p>
              <p className="text-[11px] text-blue-700 mt-0.5">
                {isHi ? (
                  <>
                    जब आप <strong>"मेरा लाइव लोकेशन उपयोग करें"</strong> पर क्लिक करते हैं, तो आपका ब्राउज़र या फ़ोन अनुमति मांगेगा। सैटेलाइट GPS द्वारा आपका सटीक पता, पिनकोड और वार्ड लॉक करने के लिए <strong>"Allow / अनुमति दें"</strong> पर क्लिक करें।
                  </>
                ) : (
                  <>
                    When you click <strong>"Use My Real-Time Location"</strong>, your browser or mobile phone will request permission. Click <strong>"Allow"</strong> to auto-lock your exact street address, pincode, and ward coordinates via satellite GPS.
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Nearby Active Issues Notice */}
          {nearbyIssues.length > 0 && (
            <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-4 text-amber-900 shadow-xs">
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-amber-800 mb-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {isHi
                    ? `आस-पास सक्रिय नागरिक समस्याएँ मिलीं (${nearbyIssues.length})`
                    : `Nearby Active Civic Issues Detected (${nearbyIssues.length})`}
                </span>
              </div>
              <p className="text-[11px] text-amber-700 mb-3">
                {isHi
                  ? 'अन्य नागरिकों ने आपके स्थान से 500 मीटर के भीतर इसी तरह की समस्याएँ पहले ही दर्ज की हैं। आप देख सकते हैं कि क्या आपकी समस्या पर पहले से कार्य हो रहा है:'
                  : 'Other citizens have already reported similar civic issues within 500m of your coordinates. You can review them to check if your issue is already being addressed:'}
              </p>
              <div className="space-y-2">
                {nearbyIssues.map((issue) => (
                  <div
                    key={issue.id}
                    className="flex items-center justify-between bg-white border border-amber-200/80 rounded-lg px-3 py-2 text-xs gap-2"
                  >
                    <div className="truncate flex-1">
                      <span className="font-bold text-slate-800">{issue.title}</span>
                      <span className="text-[10px] text-slate-500 ml-2">
                        ({issue.distanceMeters}{isHi ? 'मी दूर' : 'm away'})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                        {tStatus(issue.status, language)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleUpvoteNearby(issue)}
                        disabled={subscribedIssueIds.includes(issue.id)}
                        className={`px-2 py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                          subscribedIssueIds.includes(issue.id)
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-[#0F1B2D] hover:bg-slate-800 text-white'
                        }`}
                      >
                        {subscribedIssueIds.includes(issue.id)
                          ? isHi
                            ? `✓ समर्थित${issueUpvoteCounts[issue.id] ? ` (${issueUpvoteCounts[issue.id]})` : ''}`
                            : `✓ Supported${issueUpvoteCounts[issue.id] ? ` (${issueUpvoteCounts[issue.id]})` : ''}`
                          : isHi
                          ? '+1 मैं भी प्रभावित हूँ'
                          : "+1 I'm Affected"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Fields */}
            <div className="lg:col-span-5 space-y-4 text-xs">
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                  {isHi ? 'वार्ड *' : 'Ward *'}
                </label>
                <select
                  value={wardId}
                  onChange={(e) => setWardId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#F4511E]"
                  required
                >
                  <option value="">{isHi ? '-- वार्ड क्षेत्र चुनें --' : '-- Choose Ward Area --'}</option>
                  {WARDS.map(w => (
                    <option key={w.id} value={w.id}>{tWard(w.id, language, w.name)}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                  {isHi ? 'ब्लॉक / मकान / गली का सटीक पता *' : 'Specific Block/House/Street Address *'}
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={isHi ? 'जैसे: सेक्टर 10, पॉकेट 2, सिटी सेंटर के पास' : 'e.g. Sector 10, Pocket 2, Near City Centre'}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#F4511E] text-[#0F172A]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                    {isHi ? 'शहर' : 'City'}
                  </label>
                  <input
                    type="text"
                    value={city}
                    disabled
                    className="w-full px-3 py-2.5 bg-slate-100 border border-[#E5E7EB] rounded-lg text-xs text-slate-500 font-semibold"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                    {isHi ? 'पिनकोड (6 अंक) *' : 'Pincode (6 digits) *'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="110075"
                    className="w-full px-3 py-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs font-mono focus:outline-none focus:border-[#F4511E] text-[#0F172A]"
                    required
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-100 rounded-lg space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono text-[#64748B] block uppercase tracking-wider">
                    {isHi ? 'पिन किए गए GPS निर्देशांक' : 'Pinned GPS Coordinates'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
                    {isHi ? 'लाइव GPS' : 'Live GPS'}
                  </span>
                </div>
                <p className="font-mono text-[11px] font-bold text-[#0F1B2D]">
                  {isHi ? `अक्षांश: ${lat.toFixed(5)} · देशांतर: ${lng.toFixed(5)}` : `Lat: ${lat.toFixed(5)} · Lng: ${lng.toFixed(5)}`}
                </p>
                {locationAccuracy && (
                  <p className="text-[10px] text-slate-500 font-mono">
                    {isHi ? `सटीकता: ±${locationAccuracy} मीटर` : `Accuracy: ±${locationAccuracy} meters`}
                  </p>
                )}
              </div>
            </div>

            {/* Right: Map Vector */}
            <div className="lg:col-span-7 h-[280px] sm:h-full min-h-[250px] rounded-xl overflow-hidden border border-[#E5E7EB]">
              <InteractiveMap interactive={true} onSelectLocation={handleMapPin} selectedCoords={{ lat, lng }} selectedWardId={wardId} language={language} />
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex justify-between pt-4 border-t border-slate-100">
            <button
              onClick={() => setCurrentStep(2)}
              className="text-slate-500 font-bold text-xs hover:underline uppercase"
            >
              {isHi ? 'पिछला चरण' : 'Previous Step'}
            </button>
            <button
              onClick={() => {
                if (!wardId || !address.trim()) {
                  toast.error(isHi ? 'आगे बढ़ने के लिए कृपया वार्ड और पता दर्ज करें!' : 'Please specify the ward and street address to proceed!');
                  return;
                }
                if (!/^\d{6}$/.test(pincode.trim())) {
                  toast.error(isHi ? 'कृपया वैध 6-अंकीय पिनकोड दर्ज करें (जैसे 110075)।' : 'Please enter a valid 6-digit Indian pincode (e.g. 110075).');
                  return;
                }
                setCurrentStep(4);
              }}
              className="flex items-center gap-1.5 bg-[#F4511E] hover:bg-[#FF6A2A] text-white px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
            >
              {isHi ? 'अगला: साक्ष्य अपलोड' : 'Next: Evidence'} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: UPLOAD EVIDENCE */}
      {currentStep === 4 && (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <h2 className="text-xl font-extrabold text-[#0F1B2D]">
              {isHi ? 'साक्ष्य अपलोड करें' : 'Upload Evidence'}
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              {isHi
                ? 'अपनी शिकायत की पुष्टि के लिए स्पष्ट फ़ोटो, वीडियो या दस्तावेज़ अपलोड करें।'
                : 'Upload clear photos, video, or documents to substantiate your grievance.'}
            </p>
          </div>

          {/* File Drag and Drop Box */}
          <div className="border-2 border-dashed border-slate-200 hover:border-[#F4511E] bg-slate-50 rounded-2xl p-8 text-center transition-all relative">
            <input
              type="file"
              accept="image/*,video/mp4,application/pdf"
              multiple
              onChange={handleFileUploadSimulated}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            />
            <div className="flex flex-col items-center justify-center space-y-3">
              <div className="p-4 bg-white rounded-full border border-slate-100 shadow-xs text-[#F4511E]">
                <UploadCloud className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#0F1B2D]">
                  {isHi ? 'फ़ाइल चुनने के लिए क्लिक करें या यहाँ खींचकर छोड़ें' : 'Drag & Drop or Click to browse'}
                </p>
                <p className="text-[10px] text-[#64748B]">
                  {isHi
                    ? `अधिकतम ${MAX_EVIDENCE_FILES} फ़ाइलें (प्रत्येक 10MB तक) — JPEG, PNG, MP4, PDF समर्थित।`
                    : `Up to ${MAX_EVIDENCE_FILES} files (max 10MB each) — JPEG, PNG, MP4, PDF supported.`}
                </p>
              </div>
            </div>
          </div>

          {/* Uploaded File list with Image Thumbnails */}
          {evidenceFiles.length > 0 && (
            <div className="space-y-2 text-xs">
              <p className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                {isHi
                  ? `अपलोड के लिए तैयार फ़ाइलें (${evidenceFiles.length}/${MAX_EVIDENCE_FILES})`
                  : `Staged Evidence Files (${evidenceFiles.length}/${MAX_EVIDENCE_FILES})`}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {evidenceFiles.map((file, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {file.type.startsWith('image/') && file.url ? (
                        <img
                          src={file.url}
                          alt={file.name}
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4 text-slate-400" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="font-semibold text-[#0F172A] truncate block max-w-[160px]">{file.name}</span>
                        <span className="font-mono text-[10px] text-slate-400">{file.size}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEvidenceFiles((prev) => {
                          const removed = prev[idx];
                          if (removed?.url?.startsWith('blob:')) {
                            URL.revokeObjectURL(removed.url);
                          }
                          return prev.filter((_, i) => i !== idx);
                        })
                      }
                      className="text-red-600 hover:bg-red-50 px-2 py-1 rounded font-sans font-bold text-[10px] shrink-0"
                    >
                      {isHi ? 'हटाएँ' : 'Remove'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div className="flex justify-between pt-4 border-t border-slate-100">
            <button
              onClick={() => setCurrentStep(3)}
              className="text-slate-500 font-bold text-xs hover:underline uppercase"
            >
              {isHi ? 'पिछला चरण' : 'Previous Step'}
            </button>
            <button
              onClick={() => setCurrentStep(5)}
              className="flex items-center gap-1.5 bg-[#F4511E] hover:bg-[#FF6A2A] text-white px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
            >
              {isHi ? 'अगला: संपर्क विवरण' : 'Next: Contact Info'} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 5: CONTACT INFORMATION & DEMO OTP */}
      {currentStep === 5 && (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <h2 className="text-xl font-extrabold text-[#0F1B2D]">
              {isHi ? 'संपर्क सत्यापन' : 'Contact Verification'}
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              {isHi
                ? 'फ़र्ज़ी शिकायतों को रोकने और SMS / WhatsApp पर लाइव अपडेट भेजने के लिए सत्यापित संपर्क आवश्यक है।'
                : 'We require verified contact details to prevent fraudulent reporting and send live status updates via SMS / Email.'}
            </p>
          </div>

          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                  {isHi ? 'पूरा नाम *' : 'Full Name *'}
                </label>
                <input
                  type="text"
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#F4511E] text-[#0F172A]"
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                  {isHi ? 'ईमेल पता' : 'Email Address'}
                </label>
                <input
                  type="email"
                  value={citizenEmail}
                  onChange={(e) => setCitizenEmail(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#F4511E] text-[#0F172A]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-bold text-[#0F1B2D] uppercase tracking-wider">
                {isHi ? 'मोबाइल नंबर (WhatsApp / SMS अपडेट हेतु) *' : 'Mobile Phone Number (WhatsApp / SMS updates) *'}
              </label>
              <div className="flex gap-2">
                <input
                  type="tel"
                  value={citizenPhone}
                  onChange={(e) => setCitizenPhone(e.target.value)}
                  disabled={otpVerified}
                  className="flex-1 px-3 py-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#F4511E] font-semibold text-[#0F172A]"
                  required
                />
                {!otpVerified && (
                  <button
                    type="button"
                    disabled={isOtpBusy || otpCooldown > 0}
                    onClick={() => void handleSendOtp()}
                    className="bg-[#0F1B2D] hover:bg-slate-800 disabled:opacity-60 text-white px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shrink-0"
                  >
                    {isOtpBusy
                      ? isHi
                        ? 'भेजा जा रहा है...'
                        : 'Sending...'
                      : otpCooldown > 0
                      ? isHi
                        ? `पुनः भेजें (${otpCooldown}s)`
                        : `Resend (${otpCooldown}s)`
                      : otpSent
                      ? isHi
                        ? 'OTP पुनः भेजें'
                        : 'Resend OTP'
                      : isHi
                      ? 'OTP भेजें'
                      : 'Send OTP'}
                  </button>
                )}
              </div>
            </div>

            {/* OTP Code Box */}
            {otpSent && !otpVerified && (
              <div className="p-4 bg-orange-50/50 border border-orange-100 rounded-xl space-y-3">
                <div className="flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-[#F4511E]" />
                  <span className="font-bold text-[#0F1B2D]">{isHi ? 'OTP कोड सत्यापित करें' : 'Verify Code'}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {isDemoOtpMode ? (
                    isHi ? (
                      <>
                        {citizenPhone} के लिए डेमो मोड सक्रिय है। सत्यापन के लिए <strong className="text-[#0F1B2D]">2026</strong> दर्ज करें।
                      </>
                    ) : (
                      <>
                        Demo verification active for {citizenPhone}. Enter <strong className="text-[#0F1B2D]">2026</strong> to continue.
                      </>
                    )
                  ) : isHi ? (
                    <>{citizenPhone} पर भेजा गया 6-अंकीय OTP कोड दर्ज करें।</>
                  ) : (
                    <>Enter the 6-digit OTP verification code sent to {citizenPhone}.</>
                  )}
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleVerifyOtp();
                      }
                    }}
                    placeholder={isDemoOtpMode ? '2026' : '123456'}
                    className="max-w-[140px] px-3 py-2 bg-white border border-[#E5E7EB] rounded-lg text-center text-xs font-bold font-mono tracking-widest text-[#0F172A]"
                  />
                  <button
                    type="button"
                    disabled={isOtpBusy}
                    onClick={() => void handleVerifyOtp()}
                    className="bg-[#16A34A] hover:bg-emerald-600 disabled:opacity-60 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
                  >
                    {isOtpBusy ? (isHi ? 'जांच...' : 'Verifying...') : isHi ? 'OTP सत्यापित करें' : 'Verify OTP'}
                  </button>
                </div>
                {otpError && <p className="text-red-500 text-[10px] font-bold mt-1">{otpError}</p>}
              </div>
            )}

            {otpVerified && (
              <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center gap-2 text-emerald-800 font-bold">
                <Check className="w-4 h-4 text-emerald-500 stroke-[3]" /> {isHi ? 'मोबाइल सत्यापन पूर्ण हुआ!' : 'Mobile verification complete!'}
              </div>
            )}
          </div>

          {/* Action Footer */}
          <div className="flex justify-between pt-4 border-t border-slate-100">
            <button
              onClick={() => setCurrentStep(4)}
              className="text-slate-500 font-bold text-xs hover:underline uppercase"
            >
              {isHi ? 'पिछला चरण' : 'Previous Step'}
            </button>
            <button
              onClick={() => {
                if (otpVerified) setCurrentStep(6);
                else toast(isHi ? 'कृपया पहले OTP से अपना मोबाइल नंबर सत्यापित करें! बॉक्स में "2026" दर्ज करें।' : 'Please verify your mobile number with the OTP code first! Enter "2026" inside the OTP block.');
              }}
              className="flex items-center gap-1.5 bg-[#F4511E] hover:bg-[#FF6A2A] text-white px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
            >
              {isHi ? 'अगला: समीक्षा करें' : 'Next: Review'} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 6: REVIEW SUMMARY */}
      {currentStep === 6 && (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs text-xs">
          <div>
            <h2 className="text-xl font-extrabold text-[#0F1B2D]">
              {isHi ? 'समीक्षा करें और सबमिट करें' : 'Review & Submit'}
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              {isHi
                ? 'कृपया सबमिट करने से पहले सुनिश्चित करें कि सभी जानकारी सही और पूर्ण है।'
                : 'Please confirm that all information is complete and accurate before submission.'}
            </p>
          </div>

          <div className="divide-y divide-slate-100 space-y-4">
            {/* Category & Title */}
            <div className="space-y-1 pb-4">
              <div className="flex items-center justify-between">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  {isHi ? 'शिकायत विवरण' : 'COMPLAINT PROFILE'}
                </p>
                <button type="button" onClick={() => setCurrentStep(2)} className="text-[10px] font-bold text-[#F4511E] hover:underline">
                  {isHi ? 'संपादित करें' : 'Edit'}
                </button>
              </div>
              <h3 className="text-base font-extrabold text-[#0F172A]">{title}</h3>
              <p className="text-[#64748B]">
                {isHi ? 'श्रेणी:' : 'Category:'}{' '}
                <strong className="text-[#0F1B2D]">
                  {selectedCategoryObj ? tCategoryName(selectedCategoryObj.id, language, selectedCategoryObj.name) : ''}
                </strong>{' '}
                · {isHi ? 'प्राथमिकता:' : 'Priority:'}{' '}
                <strong className="text-red-500 uppercase">{tPriority(priority, language)}</strong>
              </p>
            </div>

            {/* Description */}
            <div className="py-4 space-y-1">
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                {isHi ? 'विवरण' : 'DESCRIPTION'}
              </p>
              <p className="text-[#475569] leading-relaxed whitespace-pre-wrap font-medium">{description}</p>
            </div>

            {/* Location */}
            <div className="py-4 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  {isHi ? 'स्थान' : 'LOCATION'}
                </p>
                <button type="button" onClick={() => setCurrentStep(3)} className="text-[10px] font-bold text-[#F4511E] hover:underline">
                  {isHi ? 'संपादित करें' : 'Edit'}
                </button>
              </div>
              <p className="text-[#0F172A] font-bold">📍 {address}, {city || 'Dwarka, Delhi'} - {pincode}</p>
              <p className="text-[10px] text-[#64748B]">
                {isHi ? 'वार्ड:' : 'Ward No:'}{' '}
                <strong className="text-[#0F1B2D] uppercase">
                  {tWard(wardId, language, WARDS.find(w => w.id === wardId)?.name || '')}
                </strong>{' '}
                · {isHi ? `निर्देशांक: अक्षांश ${lat.toFixed(4)}, देशांतर ${lng.toFixed(4)}` : `Coords: Lat ${lat.toFixed(4)}, Lng ${lng.toFixed(4)}`}
              </p>
            </div>

            {/* Contact details */}
            <div className="py-4 space-y-1">
              <div className="flex items-center justify-between">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  {isHi ? 'शिकायतकर्ता विवरण (सत्यापित)' : 'REPORTER DETAILS (VERIFIED)'}
                </p>
                <button type="button" onClick={() => setCurrentStep(5)} className="text-[10px] font-bold text-[#F4511E] hover:underline">
                  {isHi ? 'संपादित करें' : 'Edit'}
                </button>
              </div>
              <p className="font-bold text-[#0F172A]">{citizenName}</p>
              <p className="text-slate-500">
                {isHi ? `फ़ोन: ${citizenPhone} · ईमेल: ${citizenEmail}` : `Phone: ${citizenPhone} · Email: ${citizenEmail}`}
              </p>
            </div>

            {/* Files */}
            {evidenceFiles.length > 0 && (
              <div className="py-4 space-y-1">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    {isHi ? 'संलग्न साक्ष्य' : 'ATTACHED EVIDENCE'}
                  </p>
                  <button type="button" onClick={() => setCurrentStep(4)} className="text-[10px] font-bold text-[#F4511E] hover:underline">
                    {isHi ? 'बदलें' : 'Edit'}
                  </button>
                </div>
                <p className="font-medium text-slate-600">
                  {isHi
                    ? `${evidenceFiles.length} फ़ाइलें अपलोड के लिए तैयार हैं।`
                    : `${evidenceFiles.length} files successfully staged for upload.`}
                </p>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex justify-between pt-6 border-t border-slate-100">
            <button
              onClick={() => setCurrentStep(5)}
              className="text-slate-500 font-bold text-xs hover:underline uppercase"
            >
              {isHi ? 'विवरण संपादित करें' : 'Edit Details'}
            </button>
            <button
              onClick={handleFormSubmission}
              disabled={isSubmitting}
              className="flex items-center gap-1.5 bg-[#16A34A] hover:bg-emerald-600 text-white px-6 py-3 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shadow-xs"
            >
              {isSubmitting
                ? isHi ? 'शिकायत दर्ज की जा रही है...' : 'Submitting Complaint...'
                : isHi ? 'शिकायत दर्ज करें ✓' : 'Submit Complaint ✓'}
            </button>
          </div>
        </div>
      )}

      {/* STEP 7: SUCCESS PAGE & Printable receipt */}
      {currentStep === 7 && successComplaintId && (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-8 space-y-6 shadow-xs text-center text-xs max-w-lg mx-auto">
          <div className="flex flex-col items-center justify-center space-y-3">
            <div className="p-4 bg-emerald-50 rounded-full border border-emerald-100 text-emerald-500">
              <CheckCircle2 className="w-12 h-12 stroke-[2.5]" />
            </div>
            <h2 className="text-2xl font-extrabold text-[#0F1B2D]">
              {isHi ? 'शिकायत दर्ज हो गई!' : 'Complaint Filed!'}
            </h2>
            <p className="text-xs text-[#64748B]">
              {isHi
                ? 'आपकी शिकायत सफलतापूर्वक दर्ज हो गई है और समाधान सेतु निर्देशिका में लॉग की जा चुकी है।'
                : 'Your grievance has been successfully submitted and logged inside the Samadhan Setu directory.'}
            </p>
          </div>

          {/* Receipt display block */}
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-5 text-left space-y-3 font-sans">
            <div className="flex justify-between items-center text-[10px] font-mono text-slate-400 border-b border-slate-100 pb-2">
              <span>{isHi ? 'समाधान सेतु रसीद' : 'SAMADHAN SETU RECEIPT'}</span>
              <span>{isHi ? 'दिनांक:' : 'DATE:'} {new Date().toLocaleDateString(isHi ? 'hi-IN' : undefined)}</span>
            </div>
            <div className="space-y-1.5">
              <p className="text-[#64748B]">{isHi ? 'शिकायत ट्रैकिंग आईडी:' : 'Complaint Tracking ID:'}</p>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-extrabold text-[#0F172A] font-mono tracking-widest">{successComplaintId}</p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard?.writeText(successComplaintId);
                      toast.success(isHi ? '✓ ट्रैकिंग आईडी कॉपी हो गई!' : '✓ Tracking ID copied!');
                    } catch {}
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 hover:bg-slate-100 rounded-md text-[10px] font-bold text-[#0F1B2D]"
                >
                  <Copy className="w-3 h-3 text-[#F4511E]" />
                  <span>{isHi ? 'कॉपी' : 'Copy'}</span>
                </button>
              </div>
            </div>
            <div className="space-y-1 pt-1 text-[11px] text-[#475569]">
              <p>
                {isHi ? 'श्रेणी:' : 'Category:'}{' '}
                <strong className="text-[#0F172A]">
                  {selectedCategoryObj ? tCategoryName(selectedCategoryObj.id, language, selectedCategoryObj.name) : ''}
                </strong>
              </p>
              <p>{isHi ? 'पता:' : 'Address:'} <strong className="text-[#0F172A]">{address}</strong></p>
              <p>
                {isHi ? 'SLA लक्ष्य:' : 'SLA Target:'}{' '}
                <strong className="text-red-500 uppercase">
                  {isHi
                    ? `${tPriority(priority, 'hi')} प्राथमिकता (${getSLADurationHours(priority)} घंटे)`
                    : `${priority} priority (${getSLADurationHours(priority)} hours)`}
                </strong>
              </p>
            </div>
          </div>

          {/* Direct CTA */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={() => {
                setTrackingInput(successComplaintId);
                setSelectedTrackedId(successComplaintId);
                setPage('track');
              }}
              className="flex-1 bg-[#0F1B2D] hover:bg-slate-800 text-white py-3 rounded-lg font-bold uppercase tracking-wider transition-colors text-[10px]"
            >
              {isHi ? 'शिकायत ट्रैक करें' : 'Track Complaint'}
            </button>
            <button
              onClick={() => {
                setShowReceiptModal(true);
              }}
              className="flex-1 border-2 border-slate-200 hover:bg-slate-50 text-slate-700 py-3 rounded-lg font-bold uppercase tracking-wider transition-colors text-[10px] flex items-center justify-center gap-1.5"
            >
              <span>{isHi ? 'रसीद देखें और प्रिंट करें 🖨️' : 'View & Print Receipt 🖨️'}</span>
            </button>
          </div>
          
          <div className="flex items-center justify-center gap-5 pt-2">
            <button
              type="button"
              onClick={() => {
                setSuccessComplaintId(null);
                setSubmittedComplaint(null);
                setEvidenceFiles([]);
                setOtpSent(false);
                setOtpVerified(false);
                setOtpCode('');
                handleClearDraft();
              }}
              className="text-slate-600 font-bold hover:underline text-[10px] uppercase tracking-wider"
            >
              {isHi ? '+ नई शिकायत दर्ज करें' : '+ File Another Complaint'}
            </button>
            <button
              type="button"
              onClick={() => setPage('home')}
              className="text-[#F4511E] font-bold hover:underline text-[10px] uppercase tracking-wider"
            >
              {isHi ? 'मुख्य पृष्ठ पर वापस जाएँ' : 'Back to Home Page'}
            </button>
          </div>
        </div>
      )}

      {showReceiptModal && submittedComplaint && (
        <OfficialReceiptModal
          complaint={submittedComplaint}
          onClose={() => setShowReceiptModal(false)}
          language={language}
        />
      )}

    </div>
  );
}
