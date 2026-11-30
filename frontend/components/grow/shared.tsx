'use client';
// Small helpers shared by the "Grow" pages (goals, home practice, teach, activities).
import { useSWRConfig } from 'swr';

/** Revalidate every cached API response for one child. */
export function useRefreshChild(childId: string | null | undefined) {
  const { mutate } = useSWRConfig();
  return () => (childId ? mutate((key) => typeof key === 'string' && key.startsWith(`/api/children/${childId}`)) : Promise.resolve());
}

/** Lesson and worksheet text uses light markdown (**bold**, *italic*, "- " bullets). Show it as plain text. */
export const stripMd = (s = '') => s.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1').replace(/- /gm, '• ');

/** "Circle the red box (target: RED)" -> { main: "Circle the red box", hint: "target: RED" } */
export function splitPrompt(prompt: string) {
  const m = prompt.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  return m ? { main: m[1], hint: m[2] } : { main: prompt, hint: '' };
}

/** Areas used by worksheets; matching a goal to one of these shows home practice next to this goal. */
export const WORKSHEET_AREAS = [
  'Colors', 'Shapes', 'Early Math', 'Visual Matching', 'Emotions', 'Daily Living',
  'Sensory Exploration', 'Fine Motor', 'Movement', 'Sensory Awareness', 'Early Thinking', 'Self-Advocacy',
  'Sequencing', 'Functional Communication', 'Imitation', 'Thinking Skills', 'Visual Attention', 'Play and Imagination'
];
export const OTHER_AREAS = ['Sensory Regulation', 'Social Skills', 'Self-Care', 'Speech and Language', 'Attention', 'Behaviour'];
