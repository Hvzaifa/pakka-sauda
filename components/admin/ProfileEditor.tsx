'use client';
// Pakka Sauda: reviewer edits a crop's grading profile and publishes it as a NEW version (old versions stay, so
// listings graded earlier keep their meaning). One generic form for every crop: rows are attributes from the shared
// library, columns are the worst value grade A / B / C accepts. Owner: Workstream D.
import { Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { publishGradingProfile } from '@/app/actions/grading';
import { errorText } from '@/components/buyer/errors';
import { Card } from '@/components/design/Card';
import { criteriaErrors } from '@/lib/grading';
import { PublishGradingProfileSchema } from '@/lib/schemas';
import { GRADES, type CropLite, type Grade, type Grading, type GradingCriterion, type ProfileKind, type QualityAttribute } from '@/lib/types';

const control =
  'h-10 min-w-0 w-full rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/20';
const label = 'flex min-w-0 flex-1 basis-40 flex-col gap-1.5 text-xs font-medium text-ink-muted';

interface Row {
  attributeKey: string;
  required: boolean;
  limits: Record<Grade, string>; // '' = any
}

const toRows = (g: Grading | undefined): Row[] =>
  (g?.profile.criteria ?? []).map((c) => ({
    attributeKey: c.attribute_key,
    required: c.required,
    limits: { A: c.limits.A == null ? '' : String(c.limits.A), B: c.limits.B == null ? '' : String(c.limits.B), C: c.limits.C == null ? '' : String(c.limits.C) },
  }));

export function ProfileEditor({ crops, attributes, gradings }: { crops: CropLite[]; attributes: QualityAttribute[]; gradings: Record<string, Grading> }) {
  const router = useRouter();
  const [crop, setCrop] = useState(crops[0]?.id ?? '');
  const current = gradings[crop];
  const [rows, setRows] = useState<Row[]>(() => toRows(current));
  const [kind, setKind] = useState<ProfileKind>(current?.profile.kind ?? 'market');
  const [illustrative, setIllustrative] = useState(current?.profile.illustrative ?? true);
  const [standardName, setStandardName] = useState(current?.profile.standard_name ?? '');
  const [source, setSource] = useState(current?.profile.source ?? 'ILLUSTRATIVE');
  const [effectiveDate, setEffectiveDate] = useState(current?.profile.effective_date ?? '');
  const [notes, setNotes] = useState(current?.profile.notes ?? '');
  const [adding, setAdding] = useState('');
  const [busy, setBusy] = useState(false);
  const byKey = new Map(attributes.map((a) => [a.key, a]));

  function pickCrop(id: string) {
    const g = gradings[id];
    setCrop(id);
    setRows(toRows(g));
    setKind(g?.profile.kind ?? 'market');
    setIllustrative(g?.profile.illustrative ?? true);
    setStandardName(g?.profile.standard_name ?? '');
    setSource(g?.profile.source ?? 'ILLUSTRATIVE');
    setEffectiveDate(g?.profile.effective_date ?? '');
    setNotes(g?.profile.notes ?? '');
  }
  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const setLimit = (i: number, g: Grade, v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, limits: { ...r.limits, [g]: v } } : r)));

  function criteria(): GradingCriterion[] {
    return rows.map((r) => {
      const a = byKey.get(r.attributeKey);
      const val = (s: string) => (s.trim() === '' ? null : a?.kind === 'number' ? Number(s) : s);
      return { attribute_key: r.attributeKey, required: r.required, limits: { A: val(r.limits.A), B: val(r.limits.B), C: val(r.limits.C) } };
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const c = criteria();
    const engineErrors = criteriaErrors(attributes, c);
    if (engineErrors.length > 0) return void toast.error(errorText(`BAD_CRITERIA:${engineErrors[0]}`));
    const input = {
      crop,
      kind,
      illustrative: kind === 'official' ? false : illustrative,
      standardName: standardName.trim() || null,
      source: source.trim() || null,
      effectiveDate: effectiveDate || null,
      notes: notes.trim() || null,
      criteria: c.map((x) => ({ attributeKey: x.attribute_key, required: x.required, limits: x.limits })),
    };
    const check = PublishGradingProfileSchema.safeParse(input);
    if (!check.success) return void toast.error(check.error.issues[0]?.message ?? 'Check the form');
    setBusy(true);
    const res = await publishGradingProfile(check.data);
    setBusy(false);
    if (!res.ok) return void toast.error(errorText(res.error));
    toast.success('New profile version published');
    router.refresh();
  }

  const unused = attributes.filter((a) => !rows.some((r) => r.attributeKey === a.key));

  return (
    <Card
      title="Edit grading profile"
      description={current ? `Editing ${crop} v${current.profile.version}. Saving publishes v${current.profile.version + 1}.` : 'This crop has no profile yet. Saving publishes v1.'}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <label className={label}>
            Crop
            <select value={crop} onChange={(e) => pickCrop(e.target.value)} className={control}>
              {crops.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_en}
                  {gradings[c.id] ? ` (v${gradings[c.id].profile.version})` : ' (no profile)'}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Type
            <select value={kind} onChange={(e) => setKind(e.target.value as ProfileKind)} className={control}>
              <option value="market">Market-based (wholesale spec)</option>
              <option value="official">Official standard</option>
              <option value="custom">Custom (agreed by buyer and seller)</option>
            </select>
          </label>
        </div>
        {kind === 'official' ? (
          <div className="flex flex-wrap gap-3">
            <label className={label}>
              Standard name
              <input value={standardName} onChange={(e) => setStandardName(e.target.value)} className={control} placeholder="As published" />
            </label>
            <label className={label}>
              Publisher
              <input value={source} onChange={(e) => setSource(e.target.value)} className={control} />
            </label>
            <label className={label}>
              Effective date
              <input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className={control} />
            </label>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <label className={label}>
              Source
              <input value={source} onChange={(e) => setSource(e.target.value)} className={control} placeholder="e.g. Lahore mandi spec, or ILLUSTRATIVE" />
            </label>
            <label className="flex h-10 items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={illustrative} onChange={(e) => setIllustrative(e.target.checked)} className="size-4 accent-brand" />
              ILLUSTRATIVE (demo thresholds)
            </label>
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line bg-subtle/70 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                <th className="px-3 py-2">Attribute</th>
                {GRADES.map((g) => (
                  <th key={g} className="px-2 py-2">
                    Worst for {g}
                  </th>
                ))}
                <th className="px-2 py-2">Req.</th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r, i) => {
                const a = byKey.get(r.attributeKey);
                return (
                  <tr key={r.attributeKey}>
                    <td className="px-3 py-2">
                      <span className="font-medium text-ink">{a?.label_en ?? r.attributeKey}</span>
                      <span className="block text-xs text-ink-muted">
                        {a?.kind === 'number' ? `${a.better === 'higher' ? 'higher' : 'lower'} is better${a.unit ? ` · ${a.unit}` : ''}` : 'best → worst'} ·{' '}
                        {a?.measured_by}
                      </span>
                    </td>
                    {GRADES.map((g) => (
                      <td key={g} className="px-2 py-2">
                        {a?.kind === 'choice' ? (
                          <select value={r.limits[g]} onChange={(e) => setLimit(i, g, e.target.value)} className={control} aria-label={`${a.label_en} grade ${g}`}>
                            <option value="">Any</option>
                            {a.options.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label_en}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            inputMode="decimal"
                            value={r.limits[g]}
                            onChange={(e) => setLimit(i, g, e.target.value.replace(/[^\d.]/g, ''))}
                            className={`${control} tabular-nums`}
                            placeholder="Any"
                            aria-label={`${a?.label_en ?? r.attributeKey} grade ${g}`}
                          />
                        )}
                      </td>
                    ))}
                    <td className="px-2 py-2">
                      <input type="checkbox" checked={r.required} onChange={(e) => setRow(i, { required: e.target.checked })} className="size-4 accent-brand" aria-label="Required" />
                    </td>
                    <td className="px-2 py-2">
                      <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} className="rounded-md p-2 text-ink-muted hover:text-danger" aria-label="Remove">
                        <Trash2 className="size-4" strokeWidth={1.5} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className={label}>
            Add an attribute from the library
            <select value={adding} onChange={(e) => setAdding(e.target.value)} className={control}>
              <option value="">Choose…</option>
              {unused.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label_en} ({a.measured_by})
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!adding}
            onClick={() => {
              setRows((rs) => rs.concat({ attributeKey: adding, required: false, limits: { A: '', B: '', C: '' } }));
              setAdding('');
            }}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-line-strong px-3 text-sm text-ink disabled:opacity-50"
          >
            <Plus className="size-4" strokeWidth={1.5} aria-hidden />
            Add
          </button>
        </div>
        <label className={label}>
          Notes
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} className={`${control} h-auto py-2`} />
        </label>
        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          <span className="text-xs text-ink-muted">Grade A must be at least as strict as B, and B as C. Published versions never change.</span>
          <button
            type="submit"
            disabled={busy || !crop || rows.length === 0}
            className="inline-flex h-10 shrink-0 items-center rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
          >
            {busy ? 'Publishing…' : 'Publish new version'}
          </button>
        </div>
      </form>
    </Card>
  );
}
