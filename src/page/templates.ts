import type { Doc } from '../lib/types';
import { HOMEPAGE } from '../mockup/homepage';
import { SHOWCASE } from '../mockup/showcase';
import { exampleDoc } from '../ideas/resolve';
import { newInstanceId } from '../export/state';
import type { MockSection } from '../mockup/homepage';

const build = (list: readonly MockSection[]): Doc[] => list.map((s) => ({ ...exampleDoc(s, 'photos', newInstanceId()), name: s.label }));

/** Starting points for a new page. The homepage and showcase are the earlier mockups. */
export const TEMPLATES: { id: string; name: string; sections: () => Doc[] }[] = [
  { id: 'blank', name: 'Blank page', sections: () => [] },
  { id: 'home', name: 'SIAT homepage', sections: () => build(HOMEPAGE) },
  { id: 'showcase', name: 'Showcase layouts', sections: () => build(SHOWCASE) },
];
