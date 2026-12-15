'use client';
// Pakka Sauda: reviewer form to record an official reference rate exactly as published (e.g. the AMIS Punjab
// daily rate list). The server converts it to rupees per kg; farmers and buyers then see it with its source and
// date. Owner: Workstream D.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { addReferencePrice } from '@/app/actions/admin';
import { errorText } from '@/components/buyer/errors';
import { Card } from '@/components/design/Card';
import { PRICE_UNITS, formatRs, perKgToPerMann, toPerKg, type PriceUnit } from '@/lib/format';
import { AddReferencePriceSchema } from '@/lib/schemas';
import type { CropLite } from '@/lib/types';

const control =
  'h-11 min-w-0 w-full rounded-xl border border-line-strong bg-surface px-3 text-sm text-ink transition-colors focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/20';
const label = 'flex min-w-0 flex-1 basis-40 flex-col gap-2 text-xs font-medium text-ink-muted';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function PriceForm({ crops }: { crops: CropLite[] }) {
  const router = useRouter();
  const [crop, setCrop] = useState<string>(crops[0]?.id ?? '');
  const [market, setMarket] = useState('Lahore');
  const [price, setPrice] = useState('');
  const [unit, setUnit] = useState<PriceUnit>('per_100kg');
  const [source, setSource] = useState('AMIS Punjab');
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);

  const value = Number(price);
  const perKg = value > 0 ? toPerKg(value, unit) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const input = { crop, market, sourcePrice: value, sourceUnit: unit, source, sourceDate: date };
    const check = AddReferencePriceSchema.safeParse(input);
    if (!check.success) {
      toast.error(check.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    setBusy(true);
    const res = await addReferencePrice(check.data);
    setBusy(false);
    if (!res.ok) return void toast.error(errorText(res.error));
    toast.success('Reference price saved');
    setPrice('');
    router.refresh();
  }

  return (
    <Card title="Record an official rate" description="Copy the number and unit exactly as the source publishes them.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <label className={label}>
            Crop
            <select value={crop} onChange={(e) => setCrop(e.target.value)} className={control}>
              {crops.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_en}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Market
            <input value={market} onChange={(e) => setMarket(e.target.value)} className={control} placeholder="Lahore" />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className={label}>
            Price as published (Rs)
            <input
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ''))}
              className={`${control} tabular-nums`}
              placeholder="e.g. 4000"
            />
          </label>
          <label className={label}>
            Unit as published
            <select value={unit} onChange={(e) => setUnit(e.target.value as PriceUnit)} className={control}>
              {(Object.keys(PRICE_UNITS) as PriceUnit[]).map((u) => (
                <option key={u} value={u}>
                  {PRICE_UNITS[u].label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className={label}>
            Source
            <input value={source} onChange={(e) => setSource(e.target.value)} className={control} placeholder="AMIS Punjab" />
          </label>
          <label className={label}>
            Date published
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={control} />
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <span className="text-sm tabular-nums text-ink-muted">
            {perKg != null ? `= ${formatRs(perKg)}/kg · ${formatRs(perKgToPerMann(perKg))}/mann` : 'Enter a price to see it per kg'}
          </span>
          <button
            type="submit"
            disabled={busy || perKg == null}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-medium text-white transition-colors hover:bg-brand-hover disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Save rate'}
          </button>
        </div>
      </form>
    </Card>
  );
}
