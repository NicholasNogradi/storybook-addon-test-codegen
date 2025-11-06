import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { Form } from './Form';

const meta: Meta<typeof Form> = {
	component: Form,
};
export default meta;

type Story = StoryObj<typeof Form>;

export const Default: Story = {
	play: async ({ canvasElement, step }) => {
		const canvas = within(canvasElement.ownerDocument.body);
		await step('Fill out form', async () => {
			await userEvent.click(
				await canvas.findByRole('textbox', { name: 'Email Address' }),
			);
			await userEvent.type(
				await canvas.findByRole('textbox', { name: 'Email Address' }),
				'test',
			);
			await userEvent.click(
				await canvas.findByPlaceholderText('Enter your username', { exact: true }),
			);
			await userEvent.type(
				await canvas.findByPlaceholderText('Enter your username', { exact: true }),
				'test',
			);
			await waitFor(() =>
				expect(
					canvas.queryByRole('textbox', { name: 'Email Address' }),
				).toHaveValue('test'),
			);
		});
	},
};
