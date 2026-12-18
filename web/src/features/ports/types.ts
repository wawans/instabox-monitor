import type { FleetResponse, PublicPort } from '@/types/instabox';

export interface PortModalTarget {
  accountId: string;
  accountName?: string;
  machineId: string;
  machineName?: string;
  machineState?: string;
  portsCount?: number;
  canWrite?: boolean;
}

export interface PortActionTarget {
  accountId: string;
  machineId: string;
  machineName?: string;
  port: PublicPort;
}

export interface PublishPortDialogProps {
  isOpen: boolean;
  onClose: () => void;
  fleet?: FleetResponse | null;
  fixedTarget?: PortModalTarget;
  editingPort?: PublicPort | null;
  existingPorts?: PublicPort[];
  defaultAccountId?: string;
  defaultMachineId?: string;
  onSwitchToEdit?: (existing: PublicPort) => void;
  onPublished: (result: PublicPort) => void;
}

export interface TokenRevealDialogProps {
  port: PublicPort | null;
  machineName?: string;
  onClose: () => void;
}

export interface RotateTokenDialogProps {
  target: PortActionTarget | null;
  onClose: () => void;
  onRotated: (updated: PublicPort) => void;
}

export interface UnpublishPortDialogProps {
  target: PortActionTarget | null;
  onClose: () => void;
  onUnpublished: () => void;
}
