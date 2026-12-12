import React, { useState } from 'react';
import { Upload, FileText, CheckCircle2, AlertCircle, Image as ImageIcon, Loader2, X, ShieldCheck } from 'lucide-react';

interface CustomerKYCUploadProps {
  docType: string;
  fullName: string;
  docNumber: string;
  userId: string;
  userEmail: string;
  dob?: string;
  streetAddress?: string;
  city?: string;
  postalCode?: string;
  country?: string;
  onUploadComplete?: (results: Array<{ label: string; url: string; fileName: string; fileId: string }>) => void;
  showToast?: (msg: string, type: 'success' | 'error' | 'info') => void;
}
type SlotKey = 'idFront' | 'idBack' | 'proofRes';
interface Slot { key: SlotKey; label: string; file: File | null; previewUrl: string | null; progress: number; uploading: boolean; error: string | null; }

function uploadDocument(file: File, label: string, onProgress: (progress: number) => void): Promise<{ id: string; fileName: string }> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', '/api/kyc/files');
    request.withCredentials = true;
    request.setRequestHeader('Content-Type', file.type);
    request.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    request.setRequestHeader('X-Document-Label', encodeURIComponent(label));
    request.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
    };
    request.onerror = () => reject(new Error('Network error while uploading the document.'));
    request.onload = () => {
      let result: any = {};
      try { result = JSON.parse(request.responseText || '{}'); } catch { reject(new Error('Document service returned an invalid response.')); return; }
      if (request.status < 200 || request.status >= 300 || !result.success || !result.file?.id) {
        reject(new Error(result.error || 'Document upload failed. No file was stored.'));
        return;
      }
      resolve({ id: result.file.id, fileName: result.file.fileName || file.name });
    };
    request.send(file);
  });
}

export default function CustomerKYCUpload({ docType, fullName, docNumber, dob='', streetAddress='', city='', postalCode='', country='', userId, userEmail, onUploadComplete, showToast }: CustomerKYCUploadProps) {
  const makeSlot = (key: SlotKey, label: string): Slot => ({ key, label, file: null, previewUrl: null, progress: 0, uploading: false, error: null });
  const [slots, setSlots] = useState<Record<SlotKey, Slot>>({
    idFront: makeSlot('idFront', `${docType} Front Page`),
    idBack: makeSlot('idBack', `${docType} Back Page`),
    proofRes: makeSlot('proofRes', 'Proof of Address')
  });
  const [isSubmittingAll, setIsSubmittingAll] = useState(false);

  const handleFileChange = (key: SlotKey, file: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { showToast?.('Each verification document must be 10MB or smaller.', 'error'); return; }
    if (!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)) { showToast?.('Upload a PDF, JPG, PNG or WebP document.', 'error'); return; }
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
    setSlots(prev => ({ ...prev, [key]: { ...prev[key], file, previewUrl, progress: 0, error: null } }));
  };

  const handleSubmit = async () => {
    if (!userId || !userEmail) { showToast?.('A valid AXI customer session is required before submitting KYC.', 'error'); return; }
    if (!fullName.trim() || !docNumber.trim()) { showToast?.('Complete your legal name and document number first.', 'error'); return; }
    if (!slots.idFront.file || !slots.idBack.file || !slots.proofRes.file) { showToast?.('Select all 3 required verification documents.', 'error'); return; }
    setIsSubmittingAll(true);
    try {
      const keys: SlotKey[] = ['idFront','idBack','proofRes'];
      const documents: Array<{label:string;fileId:string;fileName:string}> = [];
      for (const key of keys) {
        const slot = slots[key];
        setSlots(prev => ({ ...prev, [key]: { ...prev[key], uploading: true, progress: 0, error: null } }));
        try {
          const stored = await uploadDocument(slot.file!, slot.label, progress => setSlots(prev => ({ ...prev, [key]: { ...prev[key], progress } })));
          documents.push({ label: slot.label, fileId: stored.id, fileName: stored.fileName });
          setSlots(prev => ({ ...prev, [key]: { ...prev[key], uploading: false, progress: 100 } }));
        } catch (error: any) {
          setSlots(prev => ({ ...prev, [key]: { ...prev[key], uploading: false, error: error?.message || 'Upload failed.' } }));
          throw error;
        }
      }
      const response = await fetch('/api/kyc/submit', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: `KYC-${userId}-${Date.now()}`, fullName: fullName.trim(), dob, streetAddress, city, postalCode, country,
          docType, docNumber: docNumber.trim(), user: fullName.trim(), userEmail,
          type: `${docType} & Proof of Address`, documents,
          fileName: documents.map(document => document.fileName).join(', '),
          submittedAt: new Date().toISOString(), status: 'Pending', level: 1,
          refCode: `DOC-${crypto.randomUUID().slice(0,8).toUpperCase()}`,
          details: { fullName: fullName.trim(), dob, streetAddress, city, postalCode, country, docType, docNumber: docNumber.trim() }
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || 'KYC submission could not be recorded.');
      showToast?.('Documents stored securely and submitted for manual review.', 'success');
      onUploadComplete?.(documents.map(d => ({ ...d, url: `/api/kyc/files/${d.fileId}` })));
    } catch (error: any) {
      await Promise.all(documents.map(document => fetch(`/api/kyc/files/${encodeURIComponent(document.fileId)}`, {method:'DELETE',credentials:'include'}).catch(()=>null)));
      showToast?.(error?.message || 'KYC submission failed. The account was not marked as verified.', 'error');
    } finally { setIsSubmittingAll(false); }
  };

  return <div className="space-y-5">
    <div className="bg-slate-900/90 text-white p-4 rounded-2xl border border-slate-800 flex items-center gap-3 text-xs font-semibold">
      <ShieldCheck className="w-5 h-5 text-emerald-400" />
      <div><div className="font-extrabold">Secure identity document upload</div><div className="text-slate-400 mt-0.5">Documents are stored privately in the AXI PostgreSQL account store. Only authorized compliance administrators can retrieve them.</div></div>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {(['idFront','idBack','proofRes'] as SlotKey[]).map(key => {
        const slot = slots[key];
        return <div key={key} className="rounded-2xl p-4 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
          <div className="flex items-center justify-between mb-3"><div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5"><FileText className="w-4 h-4 text-[#E3000F]" />{slot.label}</div>{slot.progress === 100 ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <span className="text-[10px] font-bold text-slate-400 uppercase">Required</span>}</div>
          {slot.file ? <div className="relative rounded-xl bg-slate-100 dark:bg-slate-900 border p-3 min-h-[120px]">
            {slot.previewUrl ? <img src={slot.previewUrl} alt="Document preview" className="w-full h-20 object-cover rounded-lg mb-2" /> : <ImageIcon className="w-8 h-8 text-slate-400 mx-auto mb-2" />}
            <div className="text-xs font-bold truncate">{slot.file.name}</div>
            <button type="button" onClick={() => { if (slot.previewUrl) URL.revokeObjectURL(slot.previewUrl); setSlots(prev => ({ ...prev, [key]: { ...prev[key], file: null, previewUrl: null, progress: 0, error: null } })); }} className="absolute top-2 right-2 p-1 rounded-full bg-slate-900 text-white"><X className="w-3 h-3" /></button>
          </div> : <label className="border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer min-h-[120px]">
            <Upload className="w-6 h-6 text-[#E3000F] mb-2" /><span className="text-xs font-bold">Choose document</span><span className="text-[10px] text-slate-400 mt-1">PDF, JPG, PNG or WebP up to 10MB</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={e => handleFileChange(key, e.target.files?.[0] || null)} />
          </label>}
          {slot.uploading && <div className="mt-3"><div className="flex justify-between text-[10px] font-bold"><span>Uploading…</span><span>{slot.progress}%</span></div><div className="h-1.5 bg-slate-200 rounded-full mt-1"><div className="h-full bg-[#E3000F] rounded-full" style={{ width: `${slot.progress}%` }} /></div></div>}
          {slot.error && <div className="mt-2 text-[10px] text-rose-500 flex gap-1"><AlertCircle className="w-3 h-3 shrink-0" />{slot.error}</div>}
        </div>;
      })}
    </div>
    <button type="button" onClick={handleSubmit} disabled={isSubmittingAll} className="w-full h-14 bg-[#E3000F] hover:bg-[#c9000d] text-white font-extrabold text-sm rounded-xl disabled:opacity-50 flex items-center justify-center gap-2">
      {isSubmittingAll ? <><Loader2 className="w-5 h-5 animate-spin" />Uploading and submitting…</> : <><Upload className="w-5 h-5" />Upload documents & submit for verification</>}
    </button>
  </div>;
}
