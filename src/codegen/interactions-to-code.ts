import type { Interaction, StoredInteraction } from '../state';
import { argsToString, wrapInQuotes } from './args-to-string';

const EVENT_TO_USER_EVENT = {
	click: 'click',
	dblclick: 'dblClick',
	keydown: 'keyboard',
	keyup: 'keyup',
	type: 'type',
	select: 'selectOptions',
	upload: 'upload',
	focus: 'focus',
	assertion: 'assertion',
} as const;

export type Warning = 'ROLE_WITHOUT_NAME' | 'QUERY_SELECTOR' | 'TEST_ID';

export type GeneratedCodeLine = {
	text: string;
	warning?: Warning;
};

export type GeneratedCode = {
	imports: GeneratedCodeLine[];
	play: GeneratedCodeLine[];
};

export const convertInteractionsToCode = (
	interactions: StoredInteraction[],
	hasTypescript: boolean,
): GeneratedCode => {
	let usesBody = false;
	let usesCanvas = false;
	let needsExpect = false;
	// Pair only valid codeLines with their interactions
	const interactionCodePairs: {
		interaction: StoredInteraction;
		codeLine: GeneratedCodeLine;
	}[] = [];

	for (const interaction of interactions) {
		const { event } = interaction;
		if (
			event.type === 'keyup' ||
			(event.type === 'keydown' && ['shift', 'tab'].includes(event.key))
		) {
			continue;
		}

		if (event.type === 'assertion') {
			needsExpect = true;

			const { queryString, asElementPostfix, warning } = getQueryString(
				interaction.elementQuery,
				hasTypescript,
			);

			let assertCode = `expect(${queryString.replace(asElementPostfix, '')})`
				.replace('await ', '')
				.replace('canvas.find', 'canvas.query');

			if (event.args && event.args.length > 0) {
				// Handle args for all assertion types
				assertCode += `.${event.assertionType}(${argsToString(event.args)})`;
			} else {
				// No args provided
				assertCode += `.${event.assertionType}()`;
			}

			if (interaction.elementQuery.object === 'body') {
				usesBody = true;
			}

			if (interaction.elementQuery.object === 'canvas') {
				usesCanvas = true;
			}

			interactionCodePairs.push({
				interaction,
				codeLine: {
					text: `await waitFor(() => ${assertCode})`,
					warning,
				},
			});

			continue;
		}

		let beginning = `await userEvent.${EVENT_TO_USER_EVENT[event.type]}`;
		let { queryString, assertion, warning } = getQueryString(
			interaction.elementQuery,
			hasTypescript,
		);
		let valueStr = '';

		if (event.type === 'type') {
			if (event.value === '') {
				beginning = beginning.replace(EVENT_TO_USER_EVENT[event.type], 'clear');
				valueStr = '';
			} else {
				valueStr = `, ${wrapInQuotes(event.value)}`;
			}
		} else if (event.type === 'keydown') {
			queryString = '';
			assertion = null;
			warning = undefined;

			valueStr = `'${event.key}'`;
		} else if (event.type === 'select') {
			valueStr = `, [${event.options.map((option) => `'${option}'`).join(', ')}]`;
		} else if (event.type === 'upload') {
			valueStr = `, [${event.files.map((file) => `new File(['${file}'], '${file}')`).join(', ')}]`;
		} else if (event.type === 'focus') {
			beginning = beginning.replace('focus', 'tab');
			queryString = '';
			assertion = null;
			warning = undefined;
			valueStr = event.shift ? '{ shift: true }' : '';
		}

		if (queryString) {
			if (interaction.elementQuery.object === 'body') {
				usesBody = true;
			} else {
				usesCanvas = true;
			}
		}

		if (assertion) {
			interactionCodePairs.push({
				interaction,
				codeLine: {
					text: assertion,
					warning,
				},
			});
			needsExpect = true;
		}
		interactionCodePairs.push({
			interaction,
			codeLine: {
				text: `${beginning}(${queryString}${valueStr});`,
				warning,
			},
		});
	}

	if (!interactionCodePairs.length) {
		return {
			imports: [],
			play: [],
		};
	}

	const importNames = ['userEvent'];

	if (usesCanvas) {
		importNames.push('within');
	}

	// Always include waitFor and expect when we have assertions
	if (needsExpect || usesBody) {
		importNames.push('waitFor', 'expect');
	}

	const play: GeneratedCodeLine[] = [
		{
			text: 'play: async ({ canvasElement, step }) => {',
		},
	];

	if (usesBody) {
		play.push({
			text: tab('const body = canvasElement.ownerDocument.body;'),
		});
	}

	if (usesCanvas) {
		if (usesBody) {
			play.push({
				text: tab('const canvas = within(body);'),
			});
		} else {
			play.push({
				text: tab('const canvas = within(canvasElement.ownerDocument.body);'),
			});
		}
	}

	// Group interactions by step description
	const steps: { [description: string]: GeneratedCodeLine[] } = {};
	const ungroupedLines: GeneratedCodeLine[] = [];

	// Group only valid pairs
	for (const { interaction, codeLine } of interactionCodePairs) {
		if (interaction.stepDescription) {
			if (!steps[interaction.stepDescription]) {
				steps[interaction.stepDescription] = [];
			}
			steps[interaction.stepDescription].push(codeLine);
		} else {
			ungroupedLines.push(codeLine);
		}
	}

	// Add steps and ungrouped lines to play function
	if (Object.keys(steps).length > 0) {
		// Add grouped steps
		for (const description of Object.keys(steps)) {
			play.push({
				text: tab(`await step('${description}', async () => {`),
			});
			play.push(
				...steps[description].map((line) => ({
					text: tab(tab(line.text)),
					warning: line.warning,
				})),
			);
			play.push({
				text: tab('});'),
			});
		}

		// Add any ungrouped lines after the steps
		if (ungroupedLines.length > 0) {
			play.push(
				...ungroupedLines.map((line) => ({
					text: tab(line.text),
					warning: line.warning,
				})),
			);
		}
	} else {
		// If no steps defined, add all lines directly
		play.push(
			...interactionCodePairs.map(({ codeLine }) => ({
				text: tab(codeLine.text),
				warning: codeLine.warning,
			})),
		);
	}

	play.push({ text: '}' });

	return {
		imports: [
			{
				text: `import { ${importNames.join(', ')} } from 'storybook/test';`,
			},
		],
		play,
	};
};

export const tab = (str: string) => `\t${str}`;

const getQueryString = (
	query: Interaction['elementQuery'],
	hasTypescript: boolean,
) => {
	const asElementPostfix = ' as HTMLElement';

	const beginning = `${query.object === 'canvas' ? 'await ' : ''}${query.object}.${query.method}`;
	const args = argsToString(query.args);

	let warning: Warning | undefined;

	if (query.method === 'querySelector') {
		warning = 'QUERY_SELECTOR';
	} else if (
		query.method.includes('ByRole') &&
		(!query.args[1] || !('name' in (query.args[1] as { name?: string })))
	) {
		warning = 'ROLE_WITHOUT_NAME';
	} else if (query.method.includes('ByTestId')) {
		warning = 'TEST_ID';
	}

	const asElement =
		query.object === 'body' && hasTypescript ? asElementPostfix : '';
	const queryString = `${beginning}(${args})${asElement}`;

	const result =
		query.nth === null ? queryString : `(${queryString})[${query.nth}]`;

	const queryStringWithoutAsElement = result.replace(asElement, '');

	const assertion =
		query.object === 'body'
			? `await waitFor(() => expect(${queryStringWithoutAsElement}).toBeInTheDocument());`
			: null;

	return {
		assertion,
		queryString: result,
		asElementPostfix,
		warning,
	};
};
