'use client';
// Pakka Sauda: the farmer picks the grade he believes, plus optional reason chips (no typing). Owner: Workstream B.
import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { uploadEvidence } from '@/app/actions/evidence';
import { farmerDispute } from '@/app/actions/saudas';
import { CameraCapture } from '@/components/media/CameraCapture';
import { playUrl, schedule } from '@/components/voice/player';
import { criteriaOf, gradeMeaningUr } from '@/lib/grading';
import { GRADES, type CropLite, type Grade, type Grading } from '@/lib/types';
import { clipUrl } from '@/lib/voice/clips';
import { BigButton } from './BigButton';
import { GradeCard } from './GradeCard';
import { PromptHeading } from './PromptHeading';
import { useFarmerAction } from './useFarmerAction';

const WEIGHT_WRONG = 'وزن غلط ہے';

export function DisputeSheet({
  open,
  saudaId,
  crop,
  grading,
  onClose,
}: {
  open: boolean;
  saudaId: string;
  crop?: CropLite; // listing.crop_info, for the grade pictures
  grading: Grading | null; // the listing's profile: grade meanings and the qualities he can point at
  onClose: () => void;
}) {
  // Reason chips: the qualities this crop is graded on (from its profile), plus the weight. The reviewer reads them.
  const REASONS = [...(grading ? criteriaOf(grading, 'farmer').map((c) => c.attribute.label_ur) : []), WEIGHT_WRONG];
  const { busy, act } = useFarmerAction();
  const [grade, setGrade] = useState<Grade | null>(null);
  const [reasons, setReasons] = useState<string[]>([]);
  const [photo, setPhoto] = useState<{ file: File; coords: { lat: number; lng: number } | null } | null>(null);
  const [uploading, setUploading] = useState(false);
  if (!open) return null;

  const toggle = (r: string) => setReasons((rs) => (rs.includes(r) ? rs.filter((x) => x !== r) : rs.concat(r)));
  async function submit() {
    if (!grade) return;
    if (photo) {
      // A failed upload never blocks the dispute: play error_generic and submit without the photo.
      setUploading(true);
      const form = new FormData();
      form.set('saudaId', saudaId);
      form.set('kind', 'dispute');
      form.set('file', photo.file);
      if (photo.coords) {
        form.set('lat', String(photo.coords.lat));
        form.set('lng', String(photo.coords.lng));
      }
      const up = await uploadEvidence(form).catch(() => null);
      setUploading(false);
      if (!up?.ok) void schedule(() => playUrl(clipUrl('error_generic')), 'now');
    }
    const ok = await act(() => farmerDispute({ saudaId, claimedGrade: grade, reason: reasons.join('، ') || undefined }));
    if (ok) onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-ink/40" role="dialog" aria-modal="true">
      <div className="pb-safe mx-auto flex max-h-[92dvh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-t-3xl bg-surface px-5 pt-3 shadow-card">
        <span className="mx-auto h-1.5 w-12 shrink-0 rounded-full bg-line-strong" aria-hidden />
        <PromptHeading clip="dispute_grade_ask" autoPlay size="md" />
        {GRADES.map((g) => (
          <GradeCard key={g} grade={g} crop={crop} meaning={gradeMeaningUr(grading, g)} selected={grade === g} onSelect={() => setGrade(g)} />
        ))}
        <div className="flex flex-wrap gap-2">
          {REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => toggle(r)}
              aria-pressed={reasons.includes(r)}
              className={`min-h-14 rounded-full border px-4 text-lg transition-colors duration-150 ${
                reasons.includes(r) ? 'border-danger bg-danger-soft font-semibold text-danger' : 'border-line-strong bg-surface text-ink'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <CameraCapture hint="اپنی فصل کی تصویر لیں" onCapture={(file, coords) => setPhoto({ file, coords })} />
        <BigButton variant="stop" icon={<Check strokeWidth={2.5} aria-hidden />} busy={busy || uploading} disabled={!grade} onClick={submit}>
          گریڈ غلط ہے
        </BigButton>
        <BigButton variant="plain" icon={<X strokeWidth={2} aria-hidden />} disabled={busy || uploading} onClick={onClose}>
          نہیں
        </BigButton>
      </div>
    </div>
  );
}
