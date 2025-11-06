import { describe, expect, test } from 'vitest';
import type { Interaction } from '../state';
import { convertInteractionsToCode } from './interactions-to-code';

describe('Step-based code generation', () => {
	test('generates code with steps when stepId is present', () => {
		const interactions: Interaction[] = [
			{
				elementQuery: {
					object: 'canvas',
					method: 'findByTestId',
					args: ['name'],
					nth: null,
				},
				event: {
					type: 'type',
					value: 'John Doe',
				},
				stepId: 'step-1',
			},
			{
				elementQuery: {
					object: 'canvas',
					method: 'findByRole',
					args: ['button', { name: 'Submit' }],
					nth: null,
				},
				event: {
					type: 'click',
				},
				stepId: 'step-1',
			},
		];

		const result = convertInteractionsToCode(interactions, true);

		expect(result.play).toContainEqual({
			text: expect.stringContaining('await step('),
		});
		expect(result.play).toContainEqual({
			text: expect.stringContaining('await userEvent.type'),
		});
		expect(result.play).toContainEqual({
			text: expect.stringContaining('await userEvent.click'),
		});
	});

	test('handles interactions without steps', () => {
		const interactions: Interaction[] = [
			{
				elementQuery: {
					object: 'canvas',
					method: 'findByTestId',
					args: ['name'],
					nth: null,
				},
				event: {
					type: 'type',
					value: 'John Doe',
				},
			},
		];

		const result = convertInteractionsToCode(interactions, true);

		expect(result.play).not.toContainEqual({
			text: expect.stringContaining('await step('),
		});
		expect(result.play).toContainEqual({
			text: expect.stringContaining('await userEvent.type'),
		});
	});
});
