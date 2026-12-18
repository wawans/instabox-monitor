import { LockIcon, PulseIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { LayerCard } from '@/components/ui/layer-card';
import { SensitiveInput } from '@/components/ui/sensitive-input';
import { api, ApiError } from '@/lib/api';

export function LoginPage({ onSuccess }: { onSuccess: (username: string) => void }) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(username, password);
      onSuccess(res.username ?? username);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-sm">
        <LayerCard>
          <LayerCard.Secondary className="gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary ring-1 ring-primary/25">
              <PulseIcon className="size-4" weight="bold" aria-hidden />
            </span>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-foreground">InstaBox Monitor</h1>
              <p className="text-xs font-normal text-muted-foreground">Sign in to access your VM fleet</p>
            </div>
          </LayerCard.Secondary>

          <LayerCard.Primary>
            <form onSubmit={(e) => void handleSubmit(e)} className="grid gap-4">
              <Field label="Username" required>
                <Input
                  name="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  autoComplete="username"
                />
              </Field>

              <Field label="Password" required>
                <SensitiveInput
                  name="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  toggleLabel="Toggle password visibility"
                />
              </Field>

              {error && (
                <Alert variant="destructive" title="Authentication failed">
                  {error}
                </Alert>
              )}

              <Button
                type="submit"
                variant="primary"
                loading={loading}
                icon={<LockIcon aria-hidden />}
                className="w-full"
              >
                {loading ? 'Signing in…' : 'Sign In'}
              </Button>
            </form>
          </LayerCard.Primary>
        </LayerCard>
      </div>
    </main>
  );
}
