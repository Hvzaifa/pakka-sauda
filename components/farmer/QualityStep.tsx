'use client';
// Pakka Sauda: F5: the farmer DESCRIBES his crop in his own words. Which qualities count, the words listened for and
// what each grade means all come from the crop's grading profile (database), not from this file:
// lib/voice/understand.ts reads the attribute values from his words, lib/grading.ts SUGGESTS a grade from them, it
// is read back, and he confirms it or picks another grade. No AI. Owner: Workstream B.
import { Check, RotateCcw } from 'lucide-react';
import { playUrl, schedule } from '@/components/voice/player';
import { SpeakButton } from '@/components/voice/SpeakButton';
import { VoiceCapture } from '@/components/voice/VoiceCapture';
import { criteriaOf, describeValue, evaluate, gradeMeaningUr } from '@/lib/grading';
import { GRADES, type Grade, type Grading, type QualityValues } from '@/lib/types';
import { clipUrl } from '@/lib/voice/clips';
import { readBackQuality } from '@/lib/voice/phrases';
import { readQualityValues } from '@/lib/voice/understand';

const LETTER: Record<Grade, string> = { A: 'bg-success-soft text-success', B: 'bg-warning-soft text-warning', C: 'bg-danger-soft text-danger' };

export function QualityStep({
  grading,
  description,
  values,
  suggested,
  value,
  onDescribe,
  onPick,
}: {
  grading: Grading | null; // the crop's current profile; null = the crop has none yet (he just picks a grade)
  description: string | null;
  values: QualityValues;
  suggested: Grade | null;
  value: Grade | null;
  onDescribe: (description: string, values: QualityValues, suggested: Grade | null) => void;
  onPick: (grade: Grade) => void;
}) {
  const farmerCriteria = grading ? criteriaOf(grading, 'farmer') : [];
  const evaluation = grading ? evaluate(grading, values, 'farmer') : null;

  return (
    <div className="flex flex-col gap-5">
      <VoiceCapture
        onTranscript={(t) => {
          if (!t) return void schedule(() => playUrl(clipUrl('mic_retry')), 'now');
          if (!grading) return onDescribe(t, {}, null);
          const heard = readQualityValues(
            t,
            farmerCriteria.map((c) => c.attribute),
          );
          const ev = evaluate(grading, heard, 'farmer');
          onDescribe(t, heard, ev.grade);
          if (ev.answered === 0) void schedule(() => playUrl(clipUrl('mic_retry')), 'now');
        }}
      />

      {farmerCriteria.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="معیار / Quality">
          {evaluation?.checks.map((c) => {
            const failsAll = c.meets != null && !c.meets.C;
            return (
              <li
                key={c.attribute.key}
                className={`rounded-full border px-3 py-1 text-lg leading-[1.9] ${
                  c.value == null
                    ? 'border-dashed border-line-strong text-ink-muted'
                    : failsAll
                      ? 'border-danger/30 bg-danger-soft text-danger'
                      : 'border-brand/25 bg-brand-soft text-brand'
                }`}
              >
                {c.value == null ? c.attribute.label_ur : describeValue(c.attribute, c.value, 'ur')}
              </li>
            );
          })}
        </ul>
      ) : null}

      {description ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card">
          <p className="text-xl leading-[2] text-ink">“{description}”</p>
          {suggested ? (
            <div className="flex items-start gap-3 rounded-xl border border-attn/30 bg-attn-soft p-3">
              <p className="flex-1 text-lg font-semibold leading-[2] text-ink">{readBackQuality({ grade: suggested, description })}</p>
              <SpeakButton autoPlay text={readBackQuality({ grade: suggested, description })} />
            </div>
          ) : null}
          {suggested ? (
            <button
              type="button"
              onClick={() => onPick(suggested)}
              className="flex min-h-14 items-center justify-center gap-3 rounded-xl bg-brand text-xl font-semibold text-white shadow-card transition-colors hover:bg-brand-hover"
            >
              <Check className="size-6" strokeWidth={2.5} aria-hidden />
              ٹھیک ہے
            </button>
          ) : grading ? (
            <p className="flex items-center gap-2 text-lg text-ink-muted">
              <RotateCcw className="size-5" strokeWidth={1.5} aria-hidden />
              <span dir="ltr" className="text-sm">
                {evaluation?.belowGrade ? 'Below grade C on this crop’s profile: choose below' : 'Not understood: speak again, or choose below'}
              </span>
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-2" role="radiogroup" aria-label="Grade">
        {GRADES.map((g) => {
          const meaning = gradeMeaningUr(grading, g);
          return (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={value === g}
              onClick={() => onPick(g)}
              className={`flex min-h-14 items-center gap-3 rounded-xl border bg-surface px-4 text-right transition-colors duration-150 ${
                value === g ? 'border-brand ring-2 ring-brand/20' : suggested === g ? 'border-attn/50' : 'border-line'
              }`}
            >
              <span dir="ltr" className={`rounded-md px-2 py-0.5 text-lg font-bold ${LETTER[g]}`}>
                {g}
              </span>
              <span className="flex-1 text-lg leading-[1.9] text-ink">{meaning}</span>
              {value === g ? <Check className="size-5 text-brand" strokeWidth={2.5} aria-hidden /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
