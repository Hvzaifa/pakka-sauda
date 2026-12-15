'use client';
// Pakka Sauda: F2: the farmer SAYS which crop (voice first), or taps his crop's picture in the grid below.
// The crops and the words for them come from the catalogue (crops table), so a crop an admin adds appears here
// without code. A spoken name is matched with fixed keywords, no AI; an unclear name plays crop_retry. The chosen
// crop is read back on F7 before anything is saved. Owner: Workstream B.
import { Check } from 'lucide-react';
import { useState } from 'react';
import { playUrl, schedule } from '@/components/voice/player';
import { VoiceCapture } from '@/components/voice/VoiceCapture';
import type { Crop } from '@/lib/types';
import { clipUrl } from '@/lib/voice/clips';
import { matchCrop } from '@/lib/voice/understand';
import { CropArt } from './CropArt';

export function CropStep({
  crops,
  value,
  onPick,
}: {
  crops: Crop[]; // active catalogue crops
  value: string | null;
  onPick: (crop: string, transcript?: string) => void;
}) {
  const [heard, setHeard] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-center gap-5 pt-2">
      <VoiceCapture
        onTranscript={(t) => {
          setHeard(t || null);
          const crop = t ? matchCrop(t, crops) : null;
          if (crop) onPick(crop, t);
          else void schedule(() => playUrl(clipUrl('crop_retry')), 'now');
        }}
      />
      {heard ? (
        <p className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-center text-xl leading-[1.9] text-ink-muted">“{heard}”</p>
      ) : null}
      <div className="grid w-full grid-cols-3 gap-2" role="radiogroup" aria-label="فصل / Crop">
        {crops.map((c) => {
          const selected = value === c.id;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${c.name_ur} / ${c.name_en}`}
              onClick={() => onPick(c.id)}
              className={`relative flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl border bg-surface p-2 shadow-card transition-colors duration-150 active:scale-[0.98] ${
                selected ? 'border-brand ring-2 ring-brand/20' : 'border-line hover:border-line-strong'
              }`}
            >
              <CropArt crop={c.id} icon={c.icon} className="size-14 rounded-xl" />
              <span className="text-xl font-semibold leading-[1.9] text-ink">{c.name_ur}</span>
              {selected ? (
                <span className="absolute top-1.5 left-1.5 flex size-6 items-center justify-center rounded-full bg-brand text-white" aria-hidden>
                  <Check className="size-4" strokeWidth={3} />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
