'use client';
// Pakka Sauda: reviewer adds a quality attribute to the shared library (choice or number). Attributes are never
// edited afterwards, because stored answers point at them. Owner: Workstream D.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { addQualityAttribute } from '@/app/actions/grading';
import { errorText } from '@/components/buyer/errors';
import { Card } from '@/components/design/Card';
import { AddQualityAttributeSchema } from '@/lib/schemas';

const control =
  'h-10 min-w-0 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/20';
const label = 'flex min-w-0 flex-1 basis-36 flex-col gap-1.5 text-xs font-medium text-ink-muted';
const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s));

/** One option per line, best first: value | English | Urdu | keyword, keyword */
function parseOptions(text: string) {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [value = '', labelEn = '', labelUr = '', kw = ''] = l.split('|').map((p) => p.trim());
      return { value, labelEn, labelUr, keywords: kw.split(/[,،]/).map((k) => k.trim()).filter(Boolean) };
    });
}

export function AttributeForm() {
  const router = useRouter();
  const [key, setKey] = useState('');
  const [labelEn, setLabelEn] = useState('');
  const [labelUr, setLabelUr] = useState('');
  const [kind, setKind] = useState<'choice' | 'number'>('choice');
  const [measuredBy, setMeasuredBy] = useState<'farmer' | 'inspector'>('farmer');
  const [unit, setUnit] = useState('%');
  const [better, setBetter] = useState<'lower' | 'higher'>('lower');
  const [min, setMin] = useState('0');
  const [max, setMax] = useState('100');
  const [options, setOptions] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const input = {
      key,
      labelEn,
      labelUr,
      kind,
      unit: kind === 'number' ? unit.trim() || null : null,
      better: kind === 'number' ? better : null,
      minValue: kind === 'number' ? numOrNull(min) : null,
      maxValue: kind === 'number' ? numOrNull(max) : null,
      options: kind === 'choice' ? parseOptions(options) : [],
      measuredBy,
    };
    const check = AddQualityAttributeSchema.safeParse(input);
    if (!check.success) return void toast.error(check.error.issues[0]?.message ?? 'Check the form');
    setBusy(true);
    const res = await addQualityAttribute(check.data);
    setBusy(false);
    if (!res.ok) return void toast.error(errorText(res.error));
    toast.success('Attribute added to the library');
    setKey('');
    setLabelEn('');
    setLabelUr('');
    setOptions('');
    router.refresh();
  }

  return (
    <Card title="Add a quality attribute" description="Shared by every crop. Use it in any profile.">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-3">
          <label className={label}>
            Key
            <input value={key} onChange={(e) => setKey(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} className={control} placeholder="colour" />
          </label>
          <label className={label}>
            English label
            <input value={labelEn} onChange={(e) => setLabelEn(e.target.value)} className={control} placeholder="Colour" />
          </label>
          <label className={label}>
            Urdu label
            <input value={labelUr} onChange={(e) => setLabelUr(e.target.value)} dir="rtl" lang="ur" className={`${control} font-urdu`} placeholder="رنگ" />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className={label}>
            Type
            <select value={kind} onChange={(e) => setKind(e.target.value as 'choice' | 'number')} className={control}>
              <option value="choice">Choice (incl. yes/no)</option>
              <option value="number">Number / percentage</option>
            </select>
          </label>
          <label className={label}>
            Measured by
            <select value={measuredBy} onChange={(e) => setMeasuredBy(e.target.value as 'farmer' | 'inspector')} className={control}>
              <option value="farmer">Farmer (by eye, asked by voice)</option>
              <option value="inspector">Inspector (meter or sample)</option>
            </select>
          </label>
        </div>
        {kind === 'number' ? (
          <div className="flex flex-wrap gap-3">
            <label className={label}>
              Unit
              <input value={unit} onChange={(e) => setUnit(e.target.value)} className={control} />
            </label>
            <label className={label}>
              Better when
              <select value={better} onChange={(e) => setBetter(e.target.value as 'lower' | 'higher')} className={control}>
                <option value="lower">Lower</option>
                <option value="higher">Higher</option>
              </select>
            </label>
            <label className={label}>
              Min
              <input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} className={control} />
            </label>
            <label className={label}>
              Max
              <input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} className={control} />
            </label>
          </div>
        ) : (
          <label className={label}>
            Options, best first, one per line: value | English | Urdu | spoken words
            <textarea
              value={options}
              onChange={(e) => setOptions(e.target.value)}
              rows={4}
              className={`${control} h-auto py-2 font-mono text-xs`}
              placeholder={'even | Even colour | ایک رنگ | ایک جیسا, saaf rang\nmixed | Mixed colour | ملا جلا رنگ | ملا جلا, mixed'}
            />
          </label>
        )}
        <button type="submit" disabled={busy} className="inline-flex h-10 items-center justify-center rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50">
          {busy ? 'Adding…' : 'Add attribute'}
        </button>
      </form>
    </Card>
  );
}
