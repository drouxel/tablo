import type { IconNode } from '../../../ui/icon/icon-node';
import {
  GitForkIcon,
  LayoutGridIcon,
  SettingsIcon,
  TrophyIcon,
  UsersIcon,
} from '../../../ui/icon/icons';

export interface NavigationItem {
  readonly label: string;
  readonly icon: IconNode;
  readonly path: string;
  readonly isActive: boolean;
  readonly count: number | null;
}

interface NavigationEntry {
  readonly label: string;
  readonly icon: IconNode;
  readonly pathSuffix: string;
  readonly isSection: boolean;
  readonly hasPlayerCount: boolean;
}

const NAVIGATION_ENTRIES: readonly NavigationEntry[] = [
  { label: 'Salle', icon: LayoutGridIcon, pathSuffix: '', isSection: false, hasPlayerCount: false },
  {
    label: 'Tableaux',
    icon: GitForkIcon,
    pathSuffix: '/tableaux',
    isSection: true,
    hasPlayerCount: false,
  },
  {
    label: 'Joueurs',
    icon: UsersIcon,
    pathSuffix: '/joueurs',
    isSection: true,
    hasPlayerCount: true,
  },
  {
    label: 'Classements',
    icon: TrophyIcon,
    pathSuffix: '/classements',
    isSection: false,
    hasPlayerCount: false,
  },
  {
    label: 'Réglages',
    icon: SettingsIcon,
    pathSuffix: '/reglages',
    isSection: false,
    hasPlayerCount: false,
  },
];

/**
 * Construit les entrées de navigation de l'espace juge-arbitre et marque celle de l'adresse courante.
 * `playerCount` alimente le compteur de l'entrée Joueurs ; `null` tant qu'il est inconnu.
 */
export function buildNavigationItems(
  tournamentId: string,
  currentUrl: string,
  playerCount: number | null,
): NavigationItem[] {
  const adminPath = `/t/${tournamentId}/admin`;
  const currentPath = extractPath(currentUrl);
  return NAVIGATION_ENTRIES.map((entry) => {
    const path = `${adminPath}${entry.pathSuffix}`;
    const isSectionPage = entry.isSection && currentPath.startsWith(`${path}/`);
    return {
      label: entry.label,
      icon: entry.icon,
      path,
      isActive: currentPath === path || isSectionPage,
      count: entry.hasPlayerCount ? playerCount : null,
    };
  });
}

function extractPath(url: string): string {
  const path = url.split(/[?#]/)[0] ?? '';
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
}
