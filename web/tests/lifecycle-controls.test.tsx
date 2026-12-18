import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { LifecycleControls } from '@/components/app/LifecycleControls';
import { api } from '@/lib/api';
import { renderWithProviders } from './test-utils';

describe('LifecycleControls', () => {
  it('triggers 1-click start for stopped VM', async () => {
    const actionSpy = vi.spyOn(api, 'vmAction').mockResolvedValueOnce({
      id: 'op-1',
      machineId: 'vm-1',
      type: 'start',
      state: 'queued',
      createdAt: new Date().toISOString(),
    });
    const onStarted = vi.fn();

    const { container } = renderWithProviders(
      <LifecycleControls
        accountId="acc-1"
        machineId="vm-1"
        machineName="alpha-box"
        state="stopped"
        canWrite={true}
        onOperationStarted={onStarted}
      />,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /start/i }));

    await waitFor(() => {
      expect(actionSpy).toHaveBeenCalledWith('acc-1', 'vm-1', 'start', {
        force: false,
        machineName: 'alpha-box',
      });
      expect(onStarted).toHaveBeenCalled();
    });
    expect(await axe(container)).toHaveNoViolations();
    actionSpy.mockRestore();
  });

  it('opens LayerDialog.Alert for Stop with explicit Force Stop checkbox', async () => {
    const actionSpy = vi.spyOn(api, 'vmAction').mockResolvedValueOnce({
      id: 'op-2',
      machineId: 'vm-1',
      type: 'stop',
      state: 'running',
      createdAt: new Date().toISOString(),
    });

    renderWithProviders(
      <LifecycleControls
        accountId="acc-1"
        machineId="vm-1"
        machineName="alpha-box"
        state="running"
        canWrite={true}
      />,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^stop$/i }));
    expect(await screen.findByText(/stop sandbox/i)).toBeInTheDocument();

    const checkbox = screen.getByRole('checkbox', { name: /force stop immediately/i });
    await user.click(checkbox);
    await user.click(screen.getByRole('button', { name: /force stop/i }));

    await waitFor(() => {
      expect(actionSpy).toHaveBeenCalledWith('acc-1', 'vm-1', 'stop', {
        force: true,
        machineName: 'alpha-box',
      });
    });
    actionSpy.mockRestore();
  });
});
