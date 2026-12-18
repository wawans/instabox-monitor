import {
  ArrowsClockwiseIcon,
  GlobeIcon,
  HardDrivesIcon,
  KeyIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  PlusIcon,
  SunIcon,
  TerminalWindowIcon,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { VMStateBadge } from '@/components/app/StatusBadges';
import { Button } from '@/components/ui/button';
import {
  CommandPalette,
  CommandPaletteCollection,
  CommandPaletteContent,
  CommandPaletteEmpty,
  CommandPaletteFooter,
  CommandPaletteGroup,
  CommandPaletteGroupLabel,
  CommandPaletteInput,
  CommandPaletteItem,
  CommandPaletteList,
  CommandPaletteSeparator,
  CommandPaletteShortcut,
  CommandPaletteTrigger,
} from '@/components/ui/command-palette';
import { Kbd } from '@/components/ui/kbd';
import { useAppToast } from '@/hooks/useAppToast';
import { useTheme } from '@/hooks/useTheme';
import { api, ApiError } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import type { FleetMachine } from '@/types/instabox';

interface PaletteItem {
  id: string;
  label: string;
  subtitle?: string;
  searchText: string;
  kind: 'route' | 'vm' | 'action';
  path?: string;
  actionId?: 'sync' | 'theme';
  vmState?: string;
  shortcut?: string;
  icon: React.ReactNode;
}

interface PaletteGroup {
  value: string;
  items: PaletteItem[];
}

export function CommandPaletteMenu({
  machines,
  compactTrigger = false,
}: {
  machines: FleetMachine[];
  compactTrigger?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { darkMode, toggleTheme } = useTheme();
  const toast = useAppToast();

  const groups = React.useMemo<PaletteGroup[]>(() => {
    const navGroup: PaletteGroup = {
      value: 'Navigation',
      items: [
        {
          id: 'nav-fleet',
          label: 'Fleet Overview',
          searchText: 'fleet overview vms sandboxes dashboard',
          kind: 'route',
          path: '/',
          shortcut: 'G F',
          icon: <HardDrivesIcon aria-hidden />,
        },
        {
          id: 'nav-ports',
          label: 'Exposed Ports',
          searchText: 'exposed ports ingress http tcp sni',
          kind: 'route',
          path: '/ports',
          shortcut: 'G P',
          icon: <GlobeIcon aria-hidden />,
        },
        {
          id: 'nav-commands',
          label: 'Shell Commands',
          searchText: 'shell commands exec bash terminal',
          kind: 'route',
          path: '/commands',
          shortcut: 'G C',
          icon: <TerminalWindowIcon aria-hidden />,
        },
        {
          id: 'nav-accounts',
          label: 'Connected Accounts',
          searchText: 'accounts api keys quotas activity',
          kind: 'route',
          path: '/accounts',
          shortcut: 'G A',
          icon: <KeyIcon aria-hidden />,
        },
      ],
    };

    const actionGroup: PaletteGroup = {
      value: 'Quick Actions',
      items: [
        {
          id: 'action-sync',
          label: 'Sync all enabled accounts',
          searchText: 'sync refresh poll all accounts fleet',
          kind: 'action',
          actionId: 'sync',
          icon: <ArrowsClockwiseIcon aria-hidden />,
        },
        {
          id: 'action-add-account',
          label: 'Add or bulk import InstaBox accounts',
          searchText: 'add bulk import account api key',
          kind: 'route',
          path: '/accounts?add=1',
          icon: <PlusIcon aria-hidden />,
        },
        {
          id: 'action-theme',
          label: darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode',
          searchText: 'theme dark mode light mode appearance toggle',
          kind: 'action',
          actionId: 'theme',
          icon: darkMode ? <SunIcon aria-hidden /> : <MoonIcon aria-hidden />,
        },
      ],
    };

    const result: PaletteGroup[] = [navGroup];

    if (machines.length > 0) {
      result.push({
        value: `Sandboxes (${machines.length})`,
        items: machines.map((m) => ({
          id: `vm-${m.accountId}-${m.id}`,
          label: m.name,
          subtitle: `${m.accountName} · ${m.id}`,
          searchText: `${m.name} ${m.id} ${m.accountName} ${m.state}`,
          kind: 'vm',
          path: `/accounts/${encodeURIComponent(m.accountId)}/vms/${encodeURIComponent(m.id)}`,
          vmState: m.state,
          icon: <HardDrivesIcon aria-hidden />,
        })),
      });
    }

    result.push(actionGroup);
    return result;
  }, [machines, darkMode]);

  const handleSelect = React.useCallback(
    async (item: PaletteItem) => {
      if ((item.kind === 'route' || item.kind === 'vm') && item.path) {
        navigate(item.path);
        return;
      }
      if (item.actionId === 'theme') {
        toggleTheme();
        return;
      }
      if (item.actionId === 'sync') {
        try {
          await api.syncAll();
          await queryClient.invalidateQueries({ queryKey: queryKeys.fleet });
          toast.success('Fleet sync completed');
        } catch (err) {
          toast.error('Sync failed', err instanceof ApiError ? err.message : undefined);
        }
      }
    },
    [navigate, toggleTheme, queryClient, toast],
  );

  return (
    <CommandPalette open={open} onOpenChange={setOpen}>
      <CommandPaletteTrigger
        render={
          compactTrigger ? (
            <Button
              variant="secondary"
              size="sm"
              aria-label="Open command palette"
              className="gap-2 text-muted-foreground hover:text-foreground"
            >
              <MagnifyingGlassIcon aria-hidden className="size-3.5" />
              <span className="hidden sm:inline">Search VMs &amp; actions…</span>
              <Kbd>⌘K</Kbd>
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              aria-label="Open command palette"
              className="w-full justify-between text-muted-foreground hover:text-foreground"
            >
              <span className="flex items-center gap-2 truncate">
                <MagnifyingGlassIcon aria-hidden className="size-3.5 shrink-0" />
                <span className="truncate">Quick jump…</span>
              </span>
              <Kbd>⌘K</Kbd>
            </Button>
          )
        }
      />

      <CommandPaletteContent
        items={groups}
        label="InstaBox Monitor Command Palette"
        itemToStringValue={(item) =>
          typeof item === 'object' && item !== null && 'label' in item && 'searchText' in item
            ? `${(item as PaletteItem).label} ${(item as PaletteItem).searchText}`
            : String(item)
        }
      >
        <CommandPaletteInput placeholder="Jump to a sandbox, page, or action…" />
        <CommandPaletteEmpty>No matching sandboxes, pages, or actions.</CommandPaletteEmpty>
        <CommandPaletteList>
          {(group: PaletteGroup, idx: number) => (
            <CommandPaletteGroup key={group.value} items={group.items}>
              {idx > 0 && <CommandPaletteSeparator />}
              <CommandPaletteGroupLabel>{group.value}</CommandPaletteGroupLabel>
              <CommandPaletteCollection>
                {(item: PaletteItem) => (
                  <CommandPaletteItem
                    key={item.id}
                    value={item}
                    onSelect={() => void handleSelect(item)}
                  >
                    {item.icon}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{item.label}</div>
                      {item.subtitle && (
                        <div className="truncate font-mono text-[11px] text-muted-foreground">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                    {item.vmState && <VMStateBadge state={item.vmState} />}
                    {item.shortcut && <CommandPaletteShortcut>{item.shortcut}</CommandPaletteShortcut>}
                  </CommandPaletteItem>
                )}
              </CommandPaletteCollection>
            </CommandPaletteGroup>
          )}
        </CommandPaletteList>
        <CommandPaletteFooter>
          <span className="flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            <span>Navigate</span>
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>↵</Kbd>
            <span>Select</span>
          </span>
        </CommandPaletteFooter>
      </CommandPaletteContent>
    </CommandPalette>
  );
}
