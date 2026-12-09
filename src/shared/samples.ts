import type { SampleRequest } from './types.js';

export const SYNTHETIC_SAMPLES: readonly SampleRequest[] = [
  {
    id: 'vague',
    title: 'Vague request',
    description: 'Uses subjective adjectives and urgent phrasing with no concrete scope or dates.',
    text: 'Build a modern, clean website quickly. Make it simple, professional, and user-friendly.'
  },
  {
    id: 'partial',
    title: 'Partial facts',
    description: 'Gives a clear page count, stack, date, and owner, while leaving other details open.',
    text: "Build a 3-page portfolio website in React by May 15; I'll provide photos and copy."
  },
  {
    id: 'conflicting',
    title: 'Conflicting & hedged',
    description: 'Contains conflicting timelines, a hedge/conditional clause, and a negated feature.',
    text: "Need a landing page redesign. Deliver Friday for review, though we plan to launch Monday. Maybe include a pricing table if time allows, and we don't need a blog."
  }
];
