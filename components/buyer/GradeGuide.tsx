// Pakka Sauda: what grade A, B and C mean for this crop, from its grading profile version (database), with the
// farmer's own declared answers beside it. Used by the buyer (listing, collection) and the reviewer (dispute).
// Owner: Workstream D.
import { Card } from '@/components/design/Card';
import { Pill } from '@/components/design/Pill';
import { describeLimit, describeValue, evaluate, profileLabel } from '@/lib/grading';
import { formatDate } from '@/lib/format';
import { GRADES, type Grade, type Grading, type QualityValues } from '@/lib/types';
import { GradeBadge } from './ListingCard';

export function GradeGuide({
  grading,
  cropName,
  declared,
  suggested,
}: {
  grading: Grading | null;
  cropName: string;
  declared?: QualityValues | null; // listing.quality_values (farmer's word, not inspected)
  suggested?: Grade | null; // listing.suggested_grade
}) {
  if (!grading) {
    return (
      <Card title={`Grading · ${cropName}`} description="No grading profile for this crop yet">
        <p className="text-sm text-ink-muted">Grades A, B and C are as the buyer and farmer understand them. A reviewer can add a profile.</p>
      </Card>
    );
  }
  const p = grading.profile;
  const ev = declared ? evaluate(grading, declared) : null;
  return (
    <Card
      title={`Grading · ${cropName}`}
      description={profileLabel(p)}
      actions={p.illustrative ? <Pill tone="attn">ILLUSTRATIVE</Pill> : <Pill tone="info">{p.kind === 'official' ? 'Official' : 'Sourced'}</Pill>}
      bodyClassName="p-0"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-subtle/70 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              <th className="px-5 py-3">Quality</th>
              {GRADES.map((g) => (
                <th key={g} className="px-3 py-3">
                  Grade {g}
                </th>
              ))}
              {declared ? <th className="px-5 py-3">Farmer said</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(ev?.checks ?? evaluate(grading, {}).checks).map((c) => (
              <tr key={c.attribute.key}>
                <td className="px-5 py-3">
                  <span className="font-medium text-ink">{c.attribute.label_en}</span>
                  <span className="block text-xs text-ink-muted">
                    {c.attribute.measured_by === 'inspector' ? 'Measured at collection' : 'Seen by eye and hand'}
                    {c.required ? ' · required' : ''}
                  </span>
                </td>
                {GRADES.map((g) => (
                  <td key={g} className="px-3 py-3 tabular-nums text-ink">
                    {describeLimit(c.attribute, c.limits[g], 'en')}
                  </td>
                ))}
                {declared ? (
                  <td className={`px-5 py-3 ${c.value == null ? 'text-ink-muted' : c.meets && !c.meets.C ? 'text-danger' : 'text-ink'}`}>
                    {c.value == null ? '—' : describeValue(c.attribute, c.value, 'en')}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-1.5 border-t border-line px-5 py-4 text-xs text-ink-muted">
        {declared ? (
          <span className="flex flex-wrap items-center gap-2">
            Suggested from the farmer&apos;s answers (not inspected):{' '}
            {suggested ? <GradeBadge grade={suggested} /> : <span className="text-ink">{ev?.belowGrade ? 'below grade C' : 'none'}</span>}
          </span>
        ) : null}
        <span>
          A grade needs every listed quality within its limit. The grade that counts for payment is the one recorded at collection, agreed by the
          farmer or ruled by the reviewer.
        </span>
        {p.standard_name || p.source ? (
          <span>
            Source: {[p.standard_name, p.source, p.effective_date ? `effective ${formatDate(p.effective_date)}` : null].filter(Boolean).join(' · ')}
          </span>
        ) : null}
        {p.notes ? <span>{p.notes}</span> : null}
      </div>
    </Card>
  );
}
