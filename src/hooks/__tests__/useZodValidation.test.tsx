import { act, renderHook } from '@testing-library/react';
import { z } from 'zod';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { useZodValidation } from '@/hooks/useZodValidation';

const schema = z.object({
	name: z.string().min(2, 'Name must be at least 2 characters'),
	email: z.string().email('Invalid email address'),
});

type FormData = z.infer<typeof schema>;

describe('useZodValidation', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('starts with no errors and all fields untouched', () => {
		const { result } = renderHook(() =>
			useZodValidation<FormData>({ name: '', email: '' })
		);

		expect(result.current.errors).toEqual({});
		expect(result.current.getFieldError('name')).toBe('');
		expect(result.current.getFieldError('email')).toBe('');
		expect(result.current.touched).toEqual({ name: false, email: false });
	});

	it('validate returns parsed data and clears errors for valid input', () => {
		const { result } = renderHook(() =>
			useZodValidation<FormData>({ name: '', email: '' })
		);

		// Seed an error first to prove it gets cleared.
		act(() => {
			result.current.validate(schema, { name: 'a', email: 'bad' });
		});
		expect(result.current.errors.name).not.toBe('');

		let parsed: FormData | null = null;
		act(() => {
			parsed = result.current.validate(schema, {
				name: 'Alice',
				email: 'alice@example.com',
			});
		});

		expect(parsed).toEqual({ name: 'Alice', email: 'alice@example.com' });
		expect(result.current.errors).toEqual({});
	});

	it('validate returns null and populates per-field errors for invalid input', () => {
		const { result } = renderHook(() =>
			useZodValidation<FormData>({ name: '', email: '' })
		);

		let parsed: FormData | null = 'unset' as unknown as FormData | null;
		act(() => {
			parsed = result.current.validate(schema, { name: 'a', email: 'bad' });
		});

		expect(parsed).toBeNull();
		expect(result.current.errors.name).toBe(
			'Name must be at least 2 characters'
		);
		expect(result.current.errors.email).toBe('Invalid email address');
	});

	it('getFieldError returns the error for a field or an empty string', () => {
		const { result } = renderHook(() =>
			useZodValidation<FormData>({ name: '', email: '' })
		);

		expect(result.current.getFieldError('name')).toBe('');

		act(() => {
			result.current.validate(schema, { name: 'a', email: 'bad' });
		});

		expect(result.current.getFieldError('name')).toBe(
			'Name must be at least 2 characters'
		);
		expect(result.current.getFieldError('email')).toBe(
			'Invalid email address'
		);
	});

	it('clearErrors resets the errors object', () => {
		const { result } = renderHook(() =>
			useZodValidation<FormData>({ name: '', email: '' })
		);

		act(() => {
			result.current.validate(schema, { name: 'a', email: 'bad' });
		});
		expect(result.current.errors.name).not.toBe('');

		act(() => {
			result.current.clearErrors();
		});

		expect(result.current.errors).toEqual({});
		expect(result.current.getFieldError('name')).toBe('');
	});

	it('markAllTouched sets every field as touched', () => {
		const { result } = renderHook(() =>
			useZodValidation<FormData>({ name: '', email: '' })
		);

		act(() => {
			result.current.markAllTouched();
		});

		expect(result.current.touched).toEqual({ name: true, email: true });
	});

	it('validateAndTouch marks the target field touched before validating', () => {
		const { result } = renderHook(() =>
			useZodValidation<FormData>({ name: '', email: '' })
		);

		act(() => {
			result.current.validateAndTouch(
				schema,
				{ name: 'a', email: 'bad' },
				'name'
			);
		});

		expect(result.current.touched.name).toBe(true);
		expect(result.current.touched.email).toBe(false);
		expect(result.current.errors.name).not.toBe('');
	});

	it('only includes error keys for fields declared in the initial form data', () => {
		const { result } = renderHook(() =>
			useZodValidation<FormData>({ name: '', email: '' })
		);

		act(() => {
			result.current.validate(schema, { name: 'a', email: 'bad' });
		});

		// Errors object should have exactly the keys from initialFormData.
		expect(Object.keys(result.current.errors).sort()).toEqual([
			'email',
			'name',
		]);
	});
});
