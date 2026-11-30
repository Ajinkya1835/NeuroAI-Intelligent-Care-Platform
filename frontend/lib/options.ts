// Suggested values for quick logging. People can always type their own.
export const TRIGGERS = ['Loud Noise / Crowds', 'Bright lights', 'Routine interruption', 'Transitions', 'Separation Anxiety', 'Waiting / Delays', 'Hunger', 'Tiredness', 'Demands / Instructions', 'Unexpected touch', 'Haircuts', 'Screen time ending', 'Unknown'];
export const LOCATIONS = ['Home', 'School', 'School Cafeteria', 'Classroom', 'Car', 'School Bus', 'Supermarket', 'Park', 'Clinic', "Relative's house", 'Shopping mall'];
export const ENVIRONMENTS = ['Calm', 'Normal', 'Loud / bright', 'Crowded', 'New place'];
export const BEHAVIORS = ['Crying', 'Screaming', 'Covering ears', 'Covering eyes', 'Rocking', 'Flapping', 'Running away', 'Hitting', 'Self-injury', 'Shutting down', 'Throwing things'];
export const CALMING = ['Noise Canceling Headphones', 'Weighted Blanket', 'Deep Breathing', 'Quiet Room', 'Favorite Toy', 'Deep Pressure Hug', 'Humming songs', 'Rocking chair', 'Squeeze ball', 'Visual timer', 'Dim lights'];
export const HUNGER = ['Normal', 'Hungry', 'Just ate'];
export const AFTER = ['Calm', 'Calm but tired', 'Clingy', 'Withdrawn', 'Still upset'];
export const INTENSITY_LABELS: Record<number, string> = { 1: 'Mild', 2: 'Low', 3: 'Moderate', 4: 'Strong', 5: 'Severe' };
export const MOODS: Record<number, { label: string; face: string }> = {
  1: { label: 'Very low', face: '😢' }, 2: { label: 'Low', face: '🙁' }, 3: { label: 'Okay', face: '😐' }, 4: { label: 'Good', face: '🙂' },
  5: { label: 'Great', face: '😄' }
};
export const SESSION_TYPES = { clinic: 'In clinic', online: 'Online', home: 'Home visit', school: 'School visit' } as const;
