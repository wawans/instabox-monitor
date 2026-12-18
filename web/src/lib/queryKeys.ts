export const queryKeys = {
  health: ['health'] as const,
  authStatus: ['auth', 'status'] as const,
  fleet: ['fleet'] as const,
  ports: ['ports'] as const,
  accounts: ['accounts'] as const,
  activity: ['activity'] as const,
  vm: (accountId: string, machineId: string) => ['vm', accountId, machineId] as const,
  vmMetrics: (accountId: string, machineId: string, since: string) =>
    ['vm', accountId, machineId, 'metrics', since] as const,
  vmDisk: (accountId: string, machineId: string) => ['vm', accountId, machineId, 'disk'] as const,
  vmProcesses: (accountId: string, machineId: string) => ['vm', accountId, machineId, 'processes'] as const,
  vmLogs: (accountId: string, machineId: string) => ['vm', accountId, machineId, 'logs'] as const,
  vmPorts: (accountId: string, machineId: string) => ['vm', accountId, machineId, 'ports'] as const,
  commands: ['commands'] as const,
  commandRuns: (q: string) => ['commands', 'runs', q] as const,
  commandSaved: (q: string) => ['commands', 'saved', q] as const,
  commandActiveCount: ['commands', 'active-count'] as const,
};
