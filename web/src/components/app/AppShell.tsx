import {
  ArrowUpRightIcon,
  GithubLogoIcon,
  GlobeIcon,
  HardDrivesIcon,
  KeyIcon,
  MoonIcon,
  PulseIcon,
  SignOutIcon,
  SunIcon,
  TerminalWindowIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CommandPaletteMenu } from '@/components/app/CommandPaletteMenu';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import type { SSEState } from '@/hooks/useSSE';
import { useTheme } from '@/hooks/useTheme';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import { cn } from '@/lib/utils';
import type { FleetMachine } from '@/types/instabox';

export interface AppShellProps {
  children: React.ReactNode;
  sseState: SSEState;
  authEnabled: boolean;
  username?: string;
  onLogout: () => void;
  vmCount: number;
  accountCount: number;
  degradedAccountCount: number;
  portCount: number;
  activeCommandCount: number;
  machines: FleetMachine[];
}

const GITHUB_REPO_URL = 'https://github.com/wawans/instabox-monitor';

function getSectionLabel(pathname: string): string {
  if (pathname === '/') return 'Fleet Overview';
  if (pathname.startsWith('/accounts/') && pathname.includes('/vms/')) return 'Sandbox Inspector';
  if (pathname.startsWith('/ports')) return 'Exposed Ports';
  if (pathname.startsWith('/commands')) return 'Shell Commands';
  if (pathname.startsWith('/accounts')) return 'Connected Accounts';
  return 'InstaBox Monitor';
}

function SSEStatusBadge({ sseState }: { sseState: SSEState }) {
  const variant =
    sseState === 'connected' ? 'success' : sseState === 'reconnecting' ? 'warning' : 'info';
  const label =
    sseState === 'connected' ? 'SSE Live' : sseState === 'reconnecting' ? 'Reconnecting' : 'Connecting';

  return (
    <Badge
      appearance="dot"
      variant={variant}
      title="Real-time Server-Sent Events stream status"
      className="font-mono text-[11px]"
    >
      {label}
    </Badge>
  );
}

function AppShellInner({
  children,
  sseState,
  authEnabled,
  username,
  onLogout,
  vmCount,
  accountCount,
  degradedAccountCount,
  portCount,
  activeCommandCount,
  machines,
}: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { setOpenMobile, state: sidebarState, isMobile } = useSidebar();
  const { darkMode, toggleTheme } = useTheme();
  const isCollapsedRail = !isMobile && sidebarState === 'collapsed';

  const { data: health } = useQuery({
    queryKey: queryKeys.health,
    queryFn: api.getHealth,
    staleTime: 60_000,
    retry: false,
  });

  const handleNav = (path: string) => {
    navigate(path);
    setOpenMobile(false);
  };

  const isFleetActive =
    location.pathname === '/' ||
    (location.pathname.startsWith('/accounts/') && location.pathname.includes('/vms/'));
  const isPortsActive = location.pathname.startsWith('/ports');
  const isCommandsActive = location.pathname.startsWith('/commands');
  const isAccountsActive = location.pathname === '/accounts';

  const sectionLabel = getSectionLabel(location.pathname);

  return (
    <>
      <Sidebar collapsible="icon" className="sticky top-0 h-svh">
        <SidebarHeader>
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="flex items-center gap-2.5 rounded-md px-1 py-1 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-[1.5px] focus-visible:ring-ring/50"
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary ring-1 ring-primary/25">
              <PulseIcon className="size-4" weight="bold" aria-hidden />
            </span>
            <span className="min-w-0 truncate group-data-[collapsible=icon]/sidebar:sr-only">
              <span className="block truncate text-sm font-semibold tracking-tight text-foreground">
                InstaBox Monitor
              </span>
              <span className="block truncate text-[11px] text-muted-foreground">
                Multi-Account Fleet
              </span>
            </span>
          </button>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Monitoring</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={isFleetActive}
                  tooltip="Fleet"
                  icon={<HardDrivesIcon aria-hidden />}
                  onClick={() => handleNav('/')}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="truncate">Fleet</span>
                    <Badge variant="neutral" className="font-mono text-[11px] tabular-nums">
                      {vmCount}
                    </Badge>
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={isPortsActive}
                  tooltip="Ports"
                  icon={<GlobeIcon aria-hidden />}
                  onClick={() => handleNav('/ports')}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="truncate">Ports</span>
                    <Badge variant="neutral" className="font-mono text-[11px] tabular-nums">
                      {portCount}
                    </Badge>
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={isCommandsActive}
                  tooltip="Commands"
                  icon={<TerminalWindowIcon aria-hidden />}
                  onClick={() => handleNav('/commands')}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="truncate">Commands</span>
                    {activeCommandCount > 0 && (
                      <Badge variant="info" className="font-mono text-[11px] tabular-nums">
                        {activeCommandCount}
                      </Badge>
                    )}
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel>Administration</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={isAccountsActive}
                  tooltip="Accounts"
                  icon={<KeyIcon aria-hidden />}
                  onClick={() => handleNav('/accounts')}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="truncate">Accounts</span>
                    <Badge
                      variant={degradedAccountCount > 0 ? 'danger' : 'neutral'}
                      className="font-mono text-[11px] tabular-nums"
                    >
                      {accountCount}
                    </Badge>
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          {!isCollapsedRail && health && (
            <div className="flex items-center justify-between gap-2 px-1.5 py-1 text-[11px] text-muted-foreground">
              <span className="truncate font-mono">{health.version}</span>
              <div className="flex shrink-0 items-center gap-1">
                {health.appEnv?.toUpperCase() === 'DEBUG' && (
                  <Badge variant="warning" className="font-mono text-[10px]">
                    DEBUG
                  </Badge>
                )}
              </div>
            </div>
          )}

          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open GitHub repository"
            title="GitHub Repository (wawans/instabox-monitor)"
            className={cn(
              buttonVariants({
                variant: 'ghost',
                size: 'sm',
                shape: isCollapsedRail ? 'square' : 'base',
              }),
              'w-full justify-between text-muted-foreground hover:text-foreground group-data-[collapsible=icon]/sidebar:w-8 group-data-[collapsible=icon]/sidebar:justify-center',
            )}
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <GithubLogoIcon aria-hidden />
              <span className="truncate group-data-[collapsible=icon]/sidebar:sr-only">
                GitHub
              </span>
            </span>
            <ArrowUpRightIcon
              aria-hidden
              className="size-3.5 opacity-60 group-data-[collapsible=icon]/sidebar:hidden"
            />
          </a>

          <div className="flex items-center justify-between gap-1 group-data-[collapsible=icon]/sidebar:flex-col">
            <Button
              variant="ghost"
              size="sm"
              shape={isCollapsedRail ? 'square' : 'base'}
              aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              icon={darkMode ? <SunIcon aria-hidden /> : <MoonIcon aria-hidden />}
              onClick={toggleTheme}
              className="justify-start text-muted-foreground hover:text-foreground group-data-[collapsible=icon]/sidebar:justify-center"
            >
              <span className="group-data-[collapsible=icon]/sidebar:sr-only">
                {darkMode ? 'Light mode' : 'Dark mode'}
              </span>
            </Button>

            {authEnabled && (
              <Button
                variant="ghost"
                size="sm"
                shape="square"
                aria-label={`Sign out (${username || 'admin'})`}
                title={`Sign out (${username || 'admin'})`}
                onClick={onLogout}
                className="text-muted-foreground hover:text-foreground"
              >
                <SignOutIcon aria-hidden />
              </Button>
            )}
          </div>
        </SidebarFooter>

        <SidebarRail />
      </Sidebar>

      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-card/90 px-4 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger />
            <Separator orientation="vertical" className="h-4" />
            <span className="truncate text-sm font-medium text-foreground">{sectionLabel}</span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <CommandPaletteMenu machines={machines} compactTrigger />
            <SSEStatusBadge sseState={sseState} />
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-5 sm:px-6">
          {children}
        </div>
      </SidebarInset>
    </>
  );
}

const TABLET_MEDIA_QUERY = '(min-width: 768px) and (max-width: 1023px)';

function useResponsiveSidebarOpen() {
  const [open, setOpen] = React.useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return !window.matchMedia(TABLET_MEDIA_QUERY).matches;
  });

  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(TABLET_MEDIA_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      setOpen(!event.matches);
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  return [open, setOpen] as const;
}

export function AppShell(props: AppShellProps) {
  const [sidebarOpen, setSidebarOpen] = useResponsiveSidebarOpen();

  return (
    <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarOpen} className="min-h-svh">
      <AppShellInner {...props} />
    </SidebarProvider>
  );
}
