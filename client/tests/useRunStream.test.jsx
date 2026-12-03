import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useRunStream } from '../src/hooks/useRunStream.js';
import { useRunStore } from '../src/store/runStore.js';
import { ev, FakeEventSource, makeClient } from './helpers/kit.jsx';

const setup = (runId = 'r1') => {
  const client = makeClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = renderHook(({ id }) => useRunStream(id), { wrapper, initialProps: { id: runId } });
  return { ...hook, invalidate, source: () => FakeEventSource.last };
};

beforeEach(() => {
  FakeEventSource.reset();
  vi.stubGlobal('EventSource', FakeEventSource);
  useRunStore.getState().reset(null);
});

describe('useRunStream', () => {
  it('opens the stream of the run and starts with a clean state', () => {
    const { source } = setup('abc123');
    expect(source().url).toMatch(/\/research\/abc123\/stream$/);
    expect(useRunStore.getState()).toMatchObject({ runId: 'abc123', connection: 'connecting' });
  });

  it('feeds events into the store', () => {
    const { source } = setup();
    act(() => {
      source().onopen();
      source().emit(
        ev(1, 'plan:created', {
          tasks: [{ id: 't1', agent: 'researcher', goal: 'A', dependsOn: [] }],
        }),
      );
      source().emit(ev(2, 'task:started', { taskId: 't1', goal: 'A' }, 'researcher'));
    });

    const state = useRunStore.getState();
    expect(state.connection).toBe('open');
    expect(state.tasks.t1.status).toBe('running');
    expect(state.lastEventId).toBe(2);
  });

  it('refreshes the saved run after a fact check', () => {
    const { source, invalidate } = setup();
    act(() =>
      source().emit(
        ev(1, 'factcheck:result', { checked: 1, verified: 1, conflicting: 0, uncertain: 0 }),
      ),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['research', 'r1'] });
  });

  it.each(['report:ready', 'run:failed'])(
    'closes on %s and refreshes the run and history',
    (type) => {
      const { source, invalidate } = setup();
      act(() => source().emit(ev(1, type, { error: 'x', cancelled: false })));

      expect(source().readyState).toBe(FakeEventSource.CLOSED);
      expect(useRunStore.getState().connection).toBe('closed');
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['research', 'r1'] });
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['research', 'history'] });
    },
  );

  it('shows reconnecting while the browser retries, and error when it gives up', () => {
    const { source } = setup();
    act(() => source().onerror());
    expect(useRunStore.getState().connection).toBe('reconnecting');

    act(() => {
      source().readyState = FakeEventSource.CLOSED;
      source().onerror();
    });
    expect(useRunStore.getState().connection).toBe('error');
  });

  it('ignores events it already has after a reconnect', () => {
    const { source } = setup();
    act(() => {
      source().emit(ev(1, 'claim:added', { id: 'c1', text: 'A', sourceIds: [] }));
      source().emit(ev(2, 'claim:added', { id: 'c2', text: 'B', sourceIds: [] }));
      // After a reconnect the server may repeat what we saw.
      source().emit(ev(1, 'claim:added', { id: 'c1', text: 'A', sourceIds: [] }));
      source().emit(ev(2, 'claim:added', { id: 'c2', text: 'B', sourceIds: [] }));
    });
    expect(useRunStore.getState().claims).toHaveLength(2);
  });

  it('closes the stream on unmount and when the run changes', () => {
    const { source, unmount, rerender } = setup('r1');
    const first = source();

    rerender({ id: 'r2' });
    expect(first.readyState).toBe(FakeEventSource.CLOSED);
    expect(source().url).toMatch(/r2\/stream$/);
    expect(useRunStore.getState().runId).toBe('r2');

    const second = source();
    unmount();
    expect(second.readyState).toBe(FakeEventSource.CLOSED);
  });

  it('does nothing without a run id', () => {
    setup(null);
    expect(FakeEventSource.instances).toHaveLength(0);
  });
});
