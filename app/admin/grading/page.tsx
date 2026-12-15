// Pakka Sauda: crop catalogue, shared quality attributes and per-crop grading profiles. Everything here is data
// read by the generic engine (lib/grading.ts); adding a crop or changing what grade A means needs no code. Owner: D.
import { AttributeForm } from '@/components/admin/AttributeForm';
import { CropForm } from '@/components/admin/CropForm';
import { ProfileEditor } from '@/components/admin/ProfileEditor';
import { DataTable, th } from '@/components/design/DataTable';
import { PageHeader } from '@/components/design/PageHeader';
import { Pill } from '@/components/design/Pill';
import { CropArt } from '@/components/farmer/CropArt';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { profileLabel } from '@/lib/grading';
import { getCrops, getCurrentGradings, getGradingProfiles, getQualityAttributes } from '@/lib/queries';
import { requireUser } from '@/lib/session';

export default async function GradingPage() {
  await requireUser('admin');
  const [crops, attributes, gradings, history] = await Promise.all([getCrops(), getQualityAttributes(), getCurrentGradings(), getGradingProfiles()]);
  const versions = (crop: string) => history.filter((p) => p.crop_id === crop).length;

  return (
    <>
      <PageHeader
        title="Crops & grading"
        description="Each crop has its own versioned grading profile built from shared quality attributes. Farmers' answers only suggest a grade; the buyer records it and you rule disputes."
      />
      <div className="flex flex-col gap-4">
        <DataTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className={th}>Crop</TableHead>
                <TableHead className={th}>Spoken words</TableHead>
                <TableHead className={th}>Profile</TableHead>
                <TableHead className={th}>Graded on</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {crops.map((c) => {
                const g = gradings[c.id];
                return (
                  <TableRow key={c.id} className={c.active ? '' : 'opacity-60'}>
                    <TableCell>
                      <span className="flex items-center gap-3">
                        <CropArt crop={c.id} icon={c.icon} className="size-9 shrink-0 rounded-lg" />
                        <span className="flex flex-col">
                          <span className="font-medium text-ink">{c.name_en}</span>
                          <span lang="ur" className="font-urdu text-xs text-ink-muted">
                            {c.name_ur} · {c.id}
                          </span>
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="max-w-64 truncate text-xs text-ink-muted">{c.keywords.join(', ')}</TableCell>
                    <TableCell>
                      {g ? (
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-ink">{profileLabel(g.profile)}</span>
                          {g.profile.illustrative ? <Pill tone="attn">ILLUSTRATIVE</Pill> : null}
                          {versions(c.id) > 1 ? <span className="text-xs text-ink-muted">{versions(c.id)} versions</span> : null}
                        </span>
                      ) : (
                        <span className="text-xs text-ink-muted">None</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-ink-muted">{g ? g.attributes.map((a) => a.label_en).join(', ') : '—'}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </DataTable>

        <ProfileEditor crops={crops.filter((c) => c.active)} attributes={attributes} gradings={gradings} />

        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          <CropForm crops={crops} withProfile={Object.keys(gradings)} />
          <AttributeForm />
        </div>

        <DataTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className={th}>Attribute library</TableHead>
                <TableHead className={th}>Type</TableHead>
                <TableHead className={th}>Measured by</TableHead>
                <TableHead className={th}>Options (best first) / range</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {attributes.map((a) => (
                <TableRow key={a.key}>
                  <TableCell>
                    <span className="font-medium text-ink">{a.label_en}</span>
                    <span className="block text-xs text-ink-muted">
                      {a.key} · <span lang="ur">{a.label_ur}</span>
                    </span>
                  </TableCell>
                  <TableCell className="text-ink-muted">{a.kind}</TableCell>
                  <TableCell className="text-ink-muted">{a.measured_by}</TableCell>
                  <TableCell className="text-xs text-ink-muted">
                    {a.kind === 'choice'
                      ? a.options.map((o) => o.label_en).join(' › ')
                      : `${a.min_value ?? '…'}–${a.max_value ?? '…'} ${a.unit ?? ''} · ${a.better} is better`}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataTable>
      </div>
    </>
  );
}
