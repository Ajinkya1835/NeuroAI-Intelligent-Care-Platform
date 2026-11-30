import {
  Activity, BarChart3, CalendarCheck, ClipboardCheck, ClipboardList, FileText, GraduationCap, Home, Moon, Pencil,
  Puzzle, Smile, Sparkles, Stethoscope, Target, Users, type LucideIcon
} from 'lucide-react';
import type { Role } from '@/lib/types';

export interface NavItem { href: string; label: string; icon: LucideIcon; roles: Role[]; needsChild?: boolean }
export interface NavGroup { label: string; items: NavItem[] }

const both: Role[] = ['parent', 'therapist'];

export const NAV: NavGroup[] = [
  {
    label: 'Daily',
    items: [
      { href: '/caseload', label: 'Caseload', icon: ClipboardList, roles: ['therapist'] },
      { href: '/dashboard', label: 'Today', icon: Home, roles: both, needsChild: true },
      { href: '/episodes', label: 'Episodes', icon: Activity, roles: both, needsChild: true },
      { href: '/routines', label: 'Routines', icon: CalendarCheck, roles: both, needsChild: true },
      { href: '/checkins', label: 'Sleep & mood', icon: Moon, roles: both, needsChild: true }
    ]
  },
  {
    label: 'Understand',
    items: [
      { href: '/patterns', label: 'Patterns', icon: BarChart3, roles: both, needsChild: true },
      { href: '/insights', label: 'Insights', icon: Sparkles, roles: both, needsChild: true }
    ]
  },
  {
    label: 'Grow',
    items: [
      { href: '/goals', label: 'Goals', icon: Target, roles: both, needsChild: true },
      { href: '/homework', label: 'Home practice', icon: ClipboardCheck, roles: both, needsChild: true },
      { href: '/teach', label: 'Teach', icon: Pencil, roles: both, needsChild: true },
      { href: '/activities', label: 'Activities', icon: Puzzle, roles: both, needsChild: true },
      { href: '/learn', label: 'Learn', icon: GraduationCap, roles: ['parent'] }
    ]
  },
  {
    label: 'Care team',
    items: [
      { href: '/sessions', label: 'Sessions', icon: Stethoscope, roles: both, needsChild: true },
      { href: '/team', label: 'Notes & team', icon: Users, roles: both, needsChild: true },
      { href: '/child', label: 'Child profile', icon: Smile, roles: both, needsChild: true },
      { href: '/reports', label: 'Reports', icon: FileText, roles: both, needsChild: true }
    ]
  }
];

export const navFor = (role: Role) => NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.roles.includes(role)) })).filter((g) => g.items.length);

export const BOTTOM_NAV: Record<Role, string[]> = {
  parent: ['/dashboard', '/episodes', '/routines', '/insights'],
  therapist: ['/caseload', '/dashboard', '/sessions', '/goals']
};

export const allItems = NAV.flatMap((g) => g.items);
