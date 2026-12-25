import { describe, expect, it } from 'vitest';
import {
  formatCount,
  itemMatches,
  moduleCount,
  moduleHome,
  resolveActive,
  searchScreens,
  visibleModules,
  type NavModule,
} from './navigation';

const modules: NavModule[] = [
  {
    id: 'home',
    label: 'Home',
    icon: null,
    sections: [{ id: 'main', items: [{ to: '/admin', label: 'Overview', icon: null, end: true }] }],
  },
  {
    id: 'intake',
    label: 'Intake',
    icon: null,
    sections: [
      {
        id: 'main',
        items: [
          { to: '/admin/projects', label: 'Projects', icon: null, count: 3 },
          { to: '/admin/resumes', label: 'CVs', icon: null, count: 2 },
        ],
      },
    ],
  },
  {
    id: 'empty',
    label: 'Nothing granted',
    icon: null,
    sections: [{ id: 'main', items: [] }],
  },
];

describe('navigation', () => {
  it('matches an index link only exactly', () => {
    expect(itemMatches('/admin', modules[0].sections[0].items[0])).toBe(true);
    expect(itemMatches('/admin/projects', modules[0].sections[0].items[0])).toBe(false);
  });

  it('matches a detail screen to the list it belongs to', () => {
    const active = resolveActive('/admin/resumes/abc123', modules);
    expect(active?.module.id).toBe('intake');
    expect(active?.item?.label).toBe('CVs');
  });

  it('does not let a shorter prefix win', () => {
    // "/admin/projects" is not "/admin/project", and neither is the index.
    expect(itemMatches('/admin/projects-archive', modules[1].sections[0].items[0])).toBe(false);
    expect(resolveActive('/admin/projects', modules)?.item?.label).toBe('Projects');
  });

  it('tolerates a trailing slash', () => {
    expect(resolveActive('/admin/', modules)?.item?.label).toBe('Overview');
  });

  it('falls back to the home module for a path nothing links to', () => {
    const active = resolveActive('/admin/somewhere-else', modules);
    expect(active?.module.id).toBe('home');
    expect(active?.item).toBeNull();
  });

  it('hides a module with nothing the reader may open', () => {
    expect(visibleModules(modules).map((module) => module.id)).toEqual(['home', 'intake']);
  });

  it('gives a module its first screen as its home', () => {
    expect(moduleHome(modules[1])).toBe('/admin/projects');
  });

  it('adds up what is waiting in a module', () => {
    expect(moduleCount(modules[1])).toBe(5);
  });

  it('caps a count chip at 99+', () => {
    expect(formatCount(7, String)).toBe('7');
    expect(formatCount(240, String)).toBe('99+');
  });
});

describe('finding a screen by name', () => {
  const panel: NavModule[] = [
    modules[0],
    {
      id: 'money',
      label: 'Money',
      icon: null,
      sections: [
        {
          id: 'main',
          hint: 'What came in and what is owed',
          items: [
            { to: '/admin/payments', label: 'Payments', icon: null },
            { to: '/admin/crypto', label: 'Crypto', icon: null, hint: 'Wallets that take payments' },
            { to: '/admin/people', label: 'کاربران و نقش‌ها', icon: null },
          ],
        },
      ],
    },
  ];
  const found = (query: string) => searchScreens(panel, query).map(({ item }) => item.to);

  it('puts a match on the name before a match on what the screen is for', () => {
    expect(found('payment')).toEqual(['/admin/payments', '/admin/crypto']);
  });

  it('finds the screens of an area by the area name', () => {
    expect(found('money')).toEqual(['/admin/payments', '/admin/crypto', '/admin/people']);
  });

  it('reads Arabic letters and spaces as the Persian ones they stand for', () => {
    expect(found('نقش ها')).toEqual(['/admin/people']);
    expect(found('كاربران')).toEqual(['/admin/people']);
  });

  it('finds nothing for an empty field', () => {
    expect(found('  ')).toEqual([]);
  });
});
