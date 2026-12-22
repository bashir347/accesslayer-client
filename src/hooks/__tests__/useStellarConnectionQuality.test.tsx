import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStellarConnectionQuality } from '@/hooks/useStellarConnectionQuality';

// ── Mock the provider hook at the module boundary ───────────────────────────
const mockGetBlockNumber = vi.fn();

vi.mock('@/hooks/useEthersProvider', () => ({
	useEthersProvider: vi.fn(),
}));

import { useEthersProvider } from '@/hooks/useEthersProvider';

const mockUseEthersProvider = vi.mocked(useEthersProvider);

// Flush pending promise microtasks without relying on real timers.
const flushMicrotasks = () => act(async () => {});

// ─────────────────────────────────────────────────────────────────────────────

describe('useStellarConnectionQuality', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mockGetBlockNumber.mockResolvedValue(12345);
		mockUseEthersProvider.mockReturnValue({
			getBlockNumber: mockGetBlockNumber,
		} as never);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('reports offline and stops checking when no provider is available', () => {
		mockUseEthersProvider.mockReturnValue(undefined as never);

		const { result } = renderHook(() => useStellarConnectionQuality());

		expect(result.current.quality.quality).toBe('offline');
		expect(result.current.isChecking).toBe(false);
		expect(result.current.latencyMs).toBeNull();
		expect(mockGetBlockNumber).not.toHaveBeenCalled();
	});

	it('samples the provider, records latency, and classifies quality after a successful check', async () => {
		const { result } = renderHook(() => useStellarConnectionQuality());

		// Initial state while the first sample is in flight.
		expect(result.current.isChecking).toBe(true);

		await waitFor(() => expect(result.current.isChecking).toBe(false));

		expect(mockGetBlockNumber).toHaveBeenCalledTimes(1);
		expect(typeof result.current.latencyMs).toBe('number');
		expect(result.current.latencyMs).not.toBeNull();
		expect(result.current.lastCheckedAt).not.toBeNull();
		// A single successful sample yields a healthy (non-offline) classification.
		expect(result.current.quality.quality).not.toBe('offline');
	});

	it('classifies a fast successful sample as excellent', async () => {
		// A resolved promise completes in a microtask → near-zero latency.
		mockGetBlockNumber.mockResolvedValue(1);

		const { result } = renderHook(() => useStellarConnectionQuality());

		await waitFor(() => expect(result.current.isChecking).toBe(false));

		expect(result.current.quality.quality).toBe('excellent');
	});

	it('reports offline and null latency when the provider call fails', async () => {
		mockGetBlockNumber.mockRejectedValue(new Error('network down'));

		const { result } = renderHook(() => useStellarConnectionQuality());

		await waitFor(() => expect(result.current.isChecking).toBe(false));

		expect(result.current.quality.quality).toBe('offline');
		expect(result.current.latencyMs).toBeNull();
		expect(result.current.lastCheckedAt).not.toBeNull();
	});

	it('re-samples on the configured poll interval', async () => {
		vi.useFakeTimers();

		const { result } = renderHook(() => useStellarConnectionQuality(1000));

		// Let the immediate first sample resolve.
		await flushMicrotasks();
		expect(mockGetBlockNumber).toHaveBeenCalledTimes(1);

		act(() => {
			vi.advanceTimersByTime(1000);
		});
		// Let the interval-triggered sample resolve.
		await flushMicrotasks();

		expect(mockGetBlockNumber).toHaveBeenCalledTimes(2);
		expect(result.current.quality.quality).not.toBe('offline');
	});

	it('clears the interval and stops sampling on unmount', async () => {
		vi.useFakeTimers();

		const { unmount } = renderHook(() => useStellarConnectionQuality(500));

		await flushMicrotasks();
		expect(mockGetBlockNumber).toHaveBeenCalledTimes(1);

		unmount();

		act(() => {
			vi.advanceTimersByTime(5000);
		});
		await flushMicrotasks();

		// No further samples after unmount.
		expect(mockGetBlockNumber).toHaveBeenCalledTimes(1);
	});
});
