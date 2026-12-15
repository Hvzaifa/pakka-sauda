// Pakka Sauda: reference prices per crop. The reviewer copies official rates (AMIS Punjab publishes daily
// wholesale rates per crop and market) with their source and date; the newest sourced row per crop and market is
// what farmers and buyers see. ILLUSTRATIVE rows are placeholders from the seed. Owner: Workstream D.
import { PriceForm } from '@/components/admin/PriceForm';
import { DataTable, num, th } from '@/components/design/DataTable';
import { PageHeader } from '@/components/design/PageHeader';
import { Pill } from '@/components/design/Pill';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cropLite, latestReferencePrices } from '@/lib/crops';
import { formatDate, formatRs, perKgToPerMann } from '@/lib/format';
import { getCrops, getReferencePrices } from '@/lib/queries';
import { requireUser } from '@/lib/session';

export default async function PricesPage() {
  await requireUser('admin');
  const [all, crops] = await Promise.all([getReferencePrices(), getCrops()]);
  const cropName = (id: string) => cropLite(crops, id).name_en;
  const shown = new Set(latestReferencePrices(all).map((p) => p.id));
  const rows = [...all].sort((a, b) => cropName(a.crop).localeCompare(cropName(b.crop)) || (a.source_date < b.source_date ? 1 : -1));

  return (
    <>
      <PageHeader
        title="Reference prices"
        description="Official rates that guide farmers and buyers. Copy them from AMIS Punjab (amis.pk) or a government notification, with the date."
      />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[1fr_420px]">
        <DataTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className={th}>Crop</TableHead>
                <TableHead className={th}>Market</TableHead>
                <TableHead className={`${th} text-right`}>Rs/kg</TableHead>
                <TableHead className={`${th} text-right`}>Rs/mann</TableHead>
                <TableHead className={th}>As published</TableHead>
                <TableHead className={th}>Source</TableHead>
                <TableHead className={th}>Date</TableHead>
                <TableHead className={th}>Shown</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id} className={shown.has(p.id) ? '' : 'opacity-60'}>
                  <TableCell className="font-medium text-ink">{cropName(p.crop)}</TableCell>
                  <TableCell className="text-ink-muted">{p.market}</TableCell>
                  <TableCell className={num}>{formatRs(p.price_per_kg)}</TableCell>
                  <TableCell className={num}>{formatRs(perKgToPerMann(p.price_per_kg))}</TableCell>
                  <TableCell className="text-xs tabular-nums text-ink-muted">
                    {p.source_price != null ? `${p.source_price.toLocaleString('en-US')} · ${p.source_unit}` : '—'}
                  </TableCell>
                  <TableCell>
                    <Pill tone={p.source === 'ILLUSTRATIVE' ? 'attn' : 'info'}>{p.source}</Pill>
                  </TableCell>
                  <TableCell className="text-ink-muted">{formatDate(p.source_date)}</TableCell>
                  <TableCell className="text-xs text-ink-muted">{shown.has(p.id) ? 'Current' : 'History'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataTable>
        <div className="min-w-0 xl:sticky xl:top-24">
          <PriceForm crops={crops.filter((c) => c.active)} />
        </div>
      </div>
    </>
  );
}
