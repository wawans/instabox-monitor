import { Alert } from '@/components/ui/alert';
import { DeleteResourceDialog } from '@/components/ui/delete-resource';
import type { Account } from '@/types/instabox';

export interface RemoveAccountDialogProps {
  account: Account | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void | Promise<void>;
  isDeleting?: boolean;
  errorMessage?: string | null;
}

export function RemoveAccountDialog({
  account,
  open,
  onOpenChange,
  onConfirm,
  isDeleting,
  errorMessage,
}: RemoveAccountDialogProps) {
  const accountName = account?.name ?? '';

  return (
    <DeleteResourceDialog
      open={open && Boolean(account)}
      onOpenChange={onOpenChange}
      resourceName={accountName}
      resourceType="account"
      title="Remove Account"
      description={
        account
          ? `Remove "${account.name}" from InstaBox Monitor? This only removes the API key from the dashboard; your sandboxes on InstaBox are unaffected.`
          : undefined
      }
      confirmLabel="Remove Account"
      requireConfirmation={false}
      isDeleting={isDeleting}
      errorMessage={errorMessage ?? undefined}
      onConfirm={onConfirm}
    >
      {account?.source === 'seed' && (
        <Alert variant="warning" title="Seeded from configuration">
          This account was seeded from config and will be re-created on restart unless removed from
          your seed file or environment.
        </Alert>
      )}
    </DeleteResourceDialog>
  );
}
