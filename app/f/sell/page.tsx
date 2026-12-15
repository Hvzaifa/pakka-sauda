// Pakka Sauda: F2-F7 sell wizard route. Owner: Workstream B. The server part loads the crop catalogue, each crop's
// current grading profile and the reference prices; the wizard itself holds no crop or grading data.
import { SellWizard } from '@/components/farmer/SellWizard';
import { getCrops, getCurrentGradings, getReferencePrices } from '@/lib/queries';
import { requireUser } from '@/lib/session';

export default async function SellPage() {
  await requireUser('farmer');
  const [crops, gradings, referencePrices] = await Promise.all([getCrops(), getCurrentGradings(), getReferencePrices()]);
  return <SellWizard crops={crops.filter((c) => c.active)} gradings={gradings} referencePrices={referencePrices} />;
}
