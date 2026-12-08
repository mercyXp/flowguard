import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App';

describe('FlowGuard Custom UI App', () => {
  it('shows clear non-Forge live error banner and switches cleanly to Demo Preview across all 5 screens', async () => {
    render(<App />);

    // Outside Forge iframe, live mode reports clearly rather than faking live data
    await waitFor(() => {
      expect(screen.getByText(/Switch to Demo Preview/i)).toBeInTheDocument();
    });

    // Switch to Demo Preview
    fireEvent.click(screen.getByText(/Switch to Demo Preview/i));

    // Screen 1: Overview
    await waitFor(() => {
      expect(screen.getByText(/DEMONSTRATION MODE/i)).toBeInTheDocument();
      expect(screen.getByText(/Core Platform API \(CORE\) — Delivery Health/i)).toBeInTheDocument();
    });

    // Screen 2: Delivery Risks & filtering + Follow-up Modal confirmation guard
    fireEvent.click(screen.getByRole('button', { name: /Delivery Risks/i }));
    await waitFor(() => {
      expect(screen.getByText(/Delivery Risk Register — CORE/i)).toBeInTheDocument();
      expect(screen.getByText(/CORE-101 is 5 day\(s\) overdue/i)).toBeInTheDocument();
    });

    const createButtons = screen.getAllByRole('button', { name: /Create Follow-Up Task/i });
    fireEvent.click(createButtons[0]!);
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    const confirmSubmit = screen.getByRole('button', { name: /Confirm & Create Task/i });
    expect(confirmSubmit).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox'));
    expect(confirmSubmit).toBeEnabled();
    fireEvent.click(confirmSubmit);

    await waitFor(() => {
      expect(screen.getByText(/Simulated follow-up task CORE-DEMO-109/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Done/i }));

    // Screen 3: Project Context
    fireEvent.click(screen.getByRole('button', { name: /Project Context/i }));
    await waitFor(() => {
      expect(screen.getByText(/Project Context & Knowledge — CORE/i)).toBeInTheDocument();
      expect(screen.getByText(/ADR-014: Multi-Region KMS Key Rotation/i)).toBeInTheDocument();
    });

    // Screen 4: Delivery Assistant
    fireEvent.click(screen.getByRole('button', { name: /Delivery Assistant/i }));
    await waitFor(() => {
      expect(screen.getByText(/Ask FlowGuard Delivery Assistant/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /What is putting this project at risk\?/i }));
    await waitFor(() => {
      expect(screen.getByText(/Verified Facts/i)).toBeInTheDocument();
      expect(screen.getByText(/Recommended Next Steps/i)).toBeInTheDocument();
    });

    // Screen 5: Settings
    fireEvent.click(screen.getByRole('button', { name: /Settings/i }));
    await waitFor(() => {
      expect(screen.getByText(/Risk Detection & Project Settings/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/Aging Work Threshold/i)).toHaveValue(14);
    });
  });
});
