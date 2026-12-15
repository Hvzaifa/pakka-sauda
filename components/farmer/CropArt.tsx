// Pakka Sauda: flat crop picture for any crop. The picture is chosen by the crop's icon key (crops.icon, one of
// CROP_ICON_KEYS in lib/crops.ts), so a crop added by an admin gets a picture without code. 'potato' keeps its own
// drawn art (PotatoArt); the rest use a lucide icon on the same earth-tone tile; unknown keys get a generic plant.
// With a grade, the produce is drawn large (A), medium (B) or small and faded (C). Owner: Workstream B.
import {
  Apple, Bean, Candy, Carrot, Cherry, Citrus, Cloud, Flame, Flower2, Nut, Salad, Shrub, Sprout, TreeDeciduous, Wheat,
  type LucideIcon,
} from 'lucide-react';
import { isCropIconKey, type CropIconKey } from '@/lib/crops';
import type { Grade } from '@/lib/types';
import { PotatoArt } from './PotatoArt';

const ICON: Record<Exclude<CropIconKey, 'potato'>, LucideIcon> = {
  plant: Sprout,
  wheat: Wheat,
  rice: Sprout,
  cotton: Cloud,
  sugarcane: Candy,
  maize: Shrub,
  onion: Salad,
  tomato: Cherry,
  garlic: Nut,
  chilli: Flame,
  carrot: Carrot,
  peas: Bean,
  cauliflower: Flower2,
  mango: Apple,
  kinnow: Citrus,
  guava: TreeDeciduous,
  leafy: Salad,
  fruit_tree: TreeDeciduous,
  nut: Nut,
  flower: Flower2,
};

const GRADE_ICON: Record<Grade, string> = { A: 'size-[70%]', B: 'size-[52%]', C: 'size-[36%] opacity-60' };

/** icon: the crop's icon key (crop_info.icon). Without one, the crop id itself is tried as a key. */
export function CropArt({ crop, icon, grade, className }: { crop: string; icon?: string | null; grade?: Grade; className?: string }) {
  const key: CropIconKey = isCropIconKey(icon) ? icon : isCropIconKey(crop) ? crop : 'plant';
  if (key === 'potato') return <PotatoArt kind={grade ?? 'crop'} className={className} />;
  const Icon = ICON[key];
  return (
    <span className={`flex items-center justify-center overflow-hidden bg-earth-soft text-brand ${className ?? ''}`} aria-hidden>
      <Icon className={grade ? GRADE_ICON[grade] : 'size-[60%]'} strokeWidth={1.5} />
    </span>
  );
}
