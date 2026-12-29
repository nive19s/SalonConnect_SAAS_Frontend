import { marqueeItems } from '@/data/content';
import Marquee from '@/components/motion/Marquee';
import CategoryTiles from './components/CategoryTiles';
import HowItWorks from './components/HowItWorks';
import ForSalons from './components/ForSalons';
import FinalCta from './components/FinalCta';

export default function HomeBelowFold() {
  return (
    <>
      <Marquee items={marqueeItems} />
      <CategoryTiles />
      <HowItWorks />
      <ForSalons />
      <FinalCta />
    </>
  );
}
