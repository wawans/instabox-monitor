import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { AppShell } from '@/components/app/AppShell';
import { LoginPage } from '@/features/auth/LoginPage';
import { api } from '@/lib/api';
import { renderWithProviders } from './test-utils';

describe('LoginPage and AppShell', () => {
  it('submits credentials on LoginPage and passes axe accessibility check', async () => {
    const loginSpy = vi
      .spyOn(api, 'login')
      .mockResolvedValueOnce({ authEnabled: true, authenticated: true, username: 'admin' });
    const onSuccess = vi.fn();

    const { container } = renderWithProviders(<LoginPage onSuccess={onSuccess} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/^password/i, { selector: 'input' }), 'super-secret');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith('admin', 'super-secret');
      expect(onSuccess).toHaveBeenCalledWith('admin');
    });

    expect(await axe(container)).toHaveNoViolations();
    loginSpy.mockRestore();
  });

  it('renders AppShell with Sidebar nav, SSE badge, and CommandPalette', async () => {
    const healthSpy = vi.spyOn(api, 'getHealth').mockResolvedValueOnce({
      status: 'ok',
      version: 'v2.0.0',
      appEnv: 'production',
      uptimeSeconds: 42,
      accountsTotal: 1,
      accountsHealthy: 1,
    });

    const { container } = renderWithProviders(
      <AppShell
        sseState="connected"
        authEnabled={true}
        username="admin"
        onLogout={vi.fn()}
        vmCount={3}
        accountCount={1}
        degradedAccountCount={0}
        portCount={2}
        activeCommandCount={1}
        machines={[]}
      >
        <div>Workspace Content</div>
      </AppShell>,
    );

    expect(screen.getByText('InstaBox Monitor')).toBeInTheDocument();
    expect(screen.getByText('SSE Live')).toBeInTheDocument();
    expect(screen.getByText('Workspace Content')).toBeInTheDocument();

    const githubLink = screen.getByRole('link', { name: /open github repository/i });
    expect(githubLink).toHaveAttribute('href', 'https://github.com/wawans/instabox-monitor');
    expect(githubLink).toHaveAttribute('target', '_blank');
    expect(githubLink).toHaveAttribute('rel', 'noopener noreferrer');

    expect(await axe(container)).toHaveNoViolations();
    healthSpy.mockRestore();
  });

  it('matches "Dark Mode" in CommandPalette search and auto-collapses Sidebar on tablet viewports', async () => {
    const healthSpy = vi.spyOn(api, 'getHealth').mockResolvedValue({
      status: 'ok',
      version: 'v2.0.0',
      appEnv: 'production',
      uptimeSeconds: 42,
      accountsTotal: 1,
      accountsHealthy: 1,
    });

    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(min-width: 768px) and (max-width: 1023px)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      const { container } = renderWithProviders(
        <AppShell
          sseState="connected"
          authEnabled={false}
          onLogout={vi.fn()}
          vmCount={1}
          accountCount={1}
          degradedAccountCount={0}
          portCount={0}
          activeCommandCount={0}
          machines={[]}
        >
          <div>Tablet Workspace</div>
        </AppShell>,
      );

      // Tablet viewport starts collapsed to the 48px icon rail
      const sidebar = container.querySelector('[data-slot="sidebar"]');
      expect(sidebar).toHaveAttribute('data-state', 'collapsed');

      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: /open command palette/i }));

      const paletteInput = await screen.findByPlaceholderText(/jump to a sandbox, page, or action/i);
      // Starts in dark mode by default -> label is "Switch to Light Mode" and still matches "Dark Mode"
      await user.type(paletteInput, 'Light Mode');
      const lightItem = await screen.findByText('Switch to Light Mode');
      expect(lightItem).toBeInTheDocument();
      await user.click(lightItem);

      // Now in light mode -> reopen palette and verify "Dark Mode" matches "Switch to Dark Mode"
      await user.click(screen.getByRole('button', { name: /open command palette/i }));
      const paletteInput2 = await screen.findByPlaceholderText(/jump to a sandbox, page, or action/i);
      await user.type(paletteInput2, 'Dark Mode');
      expect(await screen.findByText('Switch to Dark Mode')).toBeInTheDocument();
    } finally {
      window.matchMedia = originalMatchMedia;
      healthSpy.mockRestore();
    }
  });
});
