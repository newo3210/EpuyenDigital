import { act, render } from '@testing-library/react';
import { AutoRefresh } from './auto-refresh';

// Router mock - counts refresh() calls.
const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

// Visibility control - jsdom document.visibilityState is read-only, so it is redefined per test.
function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
}

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockClear();
  setVisibility('visible');
});

afterEach(() => {
  vi.useRealTimers();
});

// Auto-refresh - router.refresh() every 15 s while the tab is visible.
describe('AutoRefresh', () => {
  it('refreshes every 15 seconds while visible', () => {
    render(<AutoRefresh />);

    act(() => vi.advanceTimersByTime(14_999));
    expect(refresh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(15_000));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('skips refreshes while the tab is hidden', () => {
    render(<AutoRefresh />);
    setVisibility('hidden');

    act(() => vi.advanceTimersByTime(45_000));
    expect(refresh).not.toHaveBeenCalled();
  });

  it('stops after unmount', () => {
    const { unmount } = render(<AutoRefresh />);
    unmount();

    act(() => vi.advanceTimersByTime(30_000));
    expect(refresh).not.toHaveBeenCalled();
  });
});
