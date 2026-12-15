'use client';
// Pakka Sauda: reviewer adds a crop to the catalogue (no code change). It appears on the farmer's crop screen at
// once; it can start from another crop's grading profile. Owner: Workstream D.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { addCrop } from '@/app/actions/grading';
import { errorText } from '@/components/buyer/errors';
import { Card } from '@/components/design/Card';
import { CROP_ICON_KEYS, type CropIconKey } from '@/lib/crops';
import { AddCropSchema } from '@/lib/schemas';
import type { CropLite } from '@/lib/types';

const control =
  'h-10 min-w-0 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/20';
const label = 'flex min-w-0 flex-1 basis-40 flex-col gap-1.5 text-xs font-medium text-ink-muted';

export function CropForm({ crops, withProfile }: { crops: CropLite[]; withProfile: string[] }) {
  const router = useRouter();
  const [id, setId] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nameUr, setNameUr] = useState('');
  const [keywords, setKeywords] = useState('');
  const [icon, setIcon] = useState<CropIconKey>('plant');
  const [copy, setCopy] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const input = {
      id: id.trim(),
      nameEn,
      nameUr,
      keywords: [nameUr, ...keywords.split(/[,،\n]/)].map((k) => k.trim()).filter(Boolean),
      icon,
      copyGradingFrom: copy || null,
    };
    const check = AddCropSchema.safeParse(input);
    if (!check.success) return void toast.error(check.error.issues[0]?.message ?? 'Check the form');
    setBusy(true);
    const res = await addCrop(check.data);
    setBusy(false);
    if (!res.ok) return void toast.error(errorText(res.error));
    toast.success(`${nameEn} added`);
    setId('');
    setNameEn('');
    setNameUr('');
    setKeywords('');
    router.refresh();
  }

  return (
    <Card title="Add a crop" description="Farmers can pick it straight away. The Urdu name is also a spoken keyword.">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-3">
          <label className={label}>
            Id (lowercase)
            <input value={id} onChange={(e) => setId(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} className={control} placeholder="banana" />
          </label>
          <label className={label}>
            English name
            <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} className={control} placeholder="Banana" />
          </label>
          <label className={label}>
            Urdu name
            <input value={nameUr} onChange={(e) => setNameUr(e.target.value)} dir="rtl" lang="ur" className={`${control} font-urdu`} placeholder="کیلا" />
          </label>
        </div>
        <label className={label}>
          Other words a farmer may say (comma-separated: Urdu, Roman Urdu, English)
          <input value={keywords} onChange={(e) => setKeywords(e.target.value)} className={control} placeholder="کیلے, kela, kelay, banana" />
        </label>
        <div className="flex flex-wrap gap-3">
          <label className={label}>
            Picture
            <select value={icon} onChange={(e) => setIcon(e.target.value as CropIconKey)} className={control}>
              {CROP_ICON_KEYS.map((k) => (
                <option key={k} value={k}>
                  {k.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Start grading from
            <select value={copy} onChange={(e) => setCopy(e.target.value)} className={control}>
              <option value="">No profile yet</option>
              {crops
                .filter((c) => withProfile.includes(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    Copy of {c.name_en}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <button type="submit" disabled={busy} className="inline-flex h-10 items-center justify-center rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50">
          {busy ? 'Adding…' : 'Add crop'}
        </button>
      </form>
    </Card>
  );
}
