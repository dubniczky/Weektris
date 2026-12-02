export type WeekId = 'A' | 'B';
export type PlacementWeek = WeekId | 'AB';
export type ItemScope = 'both' | 'single';

export interface Item {
  id: string;
  name: string;
  color: string; // palette key or hex
  duration: number; // in 30-min slots
  scope: ItemScope; // both = placed blocks show in A and B weeks
  target?: number; // desired placements per week (hint, used by auto-pack)
  notes?: string;
}

export interface Placement {
  id: string;
  itemId: string;
  day: number; // 0 = Monday … 6 = Sunday
  start: number; // slot index 0..47 (30-min slots from 00:00)
  len?: number; // overrides item.duration when set
  week: PlacementWeek;
}

export interface PlanSettings {
  days: 5 | 7;
  startHour: number;
  endHour: number;
  abEnabled: boolean;
}

export interface Plan {
  id: string;
  name: string;
  items: Item[];
  placements: Placement[];
  settings: PlanSettings;
}

export interface Store {
  version: 1;
  plans: Plan[];
  activePlanId: string;
  theme: 'system' | 'light' | 'dark';
  viewWeek: WeekId;
  showSummary: boolean;
  clock24: boolean;
  aWeekParity: 'odd' | 'even';
}
