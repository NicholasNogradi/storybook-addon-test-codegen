import { useCallback } from 'react';
import { useChannel } from 'storybook/manager-api';
import { EVENTS } from './constants';
import { useCurrentStep } from './state';
import { StyledButton } from './styles';

export const StepManager = ({ isRecording }: { isRecording: boolean }) => {
	const emit = useChannel({});
	const [currentStep, setCurrentStep] = useCurrentStep();

	const startNewStep = useCallback(
		(description: string) => {
			const stepId = `step-${Date.now()}`;
			const stepInfo = { id: stepId, description };
			setCurrentStep(stepInfo);
			emit(EVENTS.START_STEP, stepInfo);
		},
		[emit, setCurrentStep],
	);

	const handleCreateStep = useCallback(() => {
		const description = prompt('Enter step description:');
		if (description) {
			startNewStep(description);
		}
	}, [startNewStep]);

	if (!isRecording) {
		return null;
	}

	return (
		<StyledButton onClick={handleCreateStep} disabled={!isRecording}>
			+ New Step
		</StyledButton>
	);
};
