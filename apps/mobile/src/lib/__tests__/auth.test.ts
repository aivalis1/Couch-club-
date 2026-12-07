import { authRedirect } from '../auth';
import { cleanCode, looksLikeEmail } from '../authActions';
import { isSearchable, normalizeQuery } from '../search';
import { validName } from '@/components/NameForm';

const session = { user: { id: 'u1' } } as never;

describe('authRedirect', () => {
  it('never redirects in demo mode or while loading', () => {
    expect(authRedirect({ configured: false, loading: false, session: null }, false)).toBe('stay');
    expect(authRedirect({ configured: true, loading: true, session: null }, false)).toBe('stay');
  });

  it('sends signed-out people to sign-in and signed-in people home', () => {
    expect(authRedirect({ configured: true, loading: false, session: null }, false)).toBe('sign-in');
    expect(authRedirect({ configured: true, loading: false, session: null }, true)).toBe('stay');
    expect(authRedirect({ configured: true, loading: false, session }, true)).toBe('home');
    expect(authRedirect({ configured: true, loading: false, session }, false)).toBe('stay');
  });
});

describe('sign-in input', () => {
  it('checks emails loosely', () => {
    expect(looksLikeEmail(' steve@example.com ')).toBe(true);
    expect(looksLikeEmail('steve@')).toBe(false);
  });

  it('keeps only the digits of a pasted code', () => {
    expect(cleanCode('123 456')).toBe('123456');
    expect(cleanCode('code: 98-76-54')).toBe('987654');
  });
});

describe('search input', () => {
  it('collapses spaces and needs two characters', () => {
    expect(normalizeQuery('  world   at war ')).toBe('world at war');
    expect(isSearchable(' a ')).toBe(false);
    expect(isSearchable('ww')).toBe(true);
  });
});

it('shelf and category names must be 1 to 40 characters', () => {
  expect(validName('  WW2 docs ')).toBe('WW2 docs');
  expect(validName('   ')).toBeUndefined();
  expect(validName('x'.repeat(41))).toBeUndefined();
});
