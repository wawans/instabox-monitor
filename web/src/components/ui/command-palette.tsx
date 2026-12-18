"use client";

import * as React from "react";
import { Autocomplete as BaseAutocomplete } from "@base-ui/react/autocomplete";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";

import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

interface CommandPaletteContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
}

const CommandPaletteContext =
  React.createContext<CommandPaletteContextValue | null>(null);

function useCommandPaletteContext() {
  return React.useContext(CommandPaletteContext);
}

export interface CommandPaletteProps
  extends Omit<
    React.ComponentProps<typeof BaseDialog.Root>,
    "open" | "defaultOpen" | "onOpenChange"
  > {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Bind ⌘K / Ctrl+K to toggle the palette (default true). */
  shortcut?: boolean;
}

/**
 * Modal spotlight search / command palette built on Base UI Dialog +
 * Autocomplete (inline mode) with ⌘K / Ctrl+K keyboard shortcut support.
 */
function CommandPalette({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  shortcut = true,
  children,
  ...props
}: CommandPaletteProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  React.useEffect(() => {
    if (!shortcut || typeof window === "undefined") return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(!open);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shortcut, open, setOpen]);

  const contextValue = React.useMemo(
    () => ({ open, setOpen }),
    [open, setOpen],
  );

  return (
    <CommandPaletteContext.Provider value={contextValue}>
      <BaseDialog.Root
        open={open}
        onOpenChange={(next) => setOpen(next)}
        {...props}
      >
        {children}
      </BaseDialog.Root>
    </CommandPaletteContext.Provider>
  );
}

function CommandPaletteTrigger({
  className,
  children,
  render,
  ...props
}: React.ComponentProps<typeof BaseDialog.Trigger>) {
  if (render) {
    return (
      <BaseDialog.Trigger
        data-slot="command-palette-trigger"
        render={render}
        className={className}
        {...props}
      >
        {children}
      </BaseDialog.Trigger>
    );
  }

  return (
    <BaseDialog.Trigger
      data-slot="command-palette-trigger"
      className={cn(
        "inline-flex h-9 w-full max-w-64 cursor-pointer items-center justify-between gap-2 rounded-md bg-secondary px-2.5 text-sm text-muted-foreground ring-1 ring-input transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[1.5px] focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <span className="flex items-center gap-2 truncate">
            <MagnifyingGlassIcon className="size-4 shrink-0" aria-hidden />
            <span className="truncate">Search commands…</span>
          </span>
          <Kbd>⌘K</Kbd>
        </>
      )}
    </BaseDialog.Trigger>
  );
}

type AutocompleteRootBaseProps = React.ComponentProps<
  typeof BaseAutocomplete.Root
>;

export interface CommandPaletteContentProps
  extends Omit<React.ComponentProps<typeof BaseDialog.Popup>, "className"> {
  className?: string;
  items?: AutocompleteRootBaseProps["items"];
  value?: string;
  defaultValue?: string;
  onValueChange?: AutocompleteRootBaseProps["onValueChange"];
  filter?: AutocompleteRootBaseProps["filter"];
  itemToStringValue?: AutocompleteRootBaseProps["itemToStringValue"];
  autoHighlight?: AutocompleteRootBaseProps["autoHighlight"];
  /** Accessible title for screen readers (default "Command Palette"). */
  label?: string;
}

function CommandPaletteContent({
  className,
  children,
  items,
  value,
  defaultValue,
  onValueChange,
  filter,
  itemToStringValue,
  autoHighlight = "always",
  label = "Command Palette",
  ...props
}: CommandPaletteContentProps) {
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop
        data-slot="command-palette-overlay"
        className="fixed inset-0 z-50 bg-foreground/40 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0"
      />
      <BaseDialog.Popup
        data-slot="command-palette-content"
        className={cn(
          "fixed top-[18%] left-1/2 z-50 flex w-full max-w-[calc(100%-2rem)] -translate-x-1/2 flex-col overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-lg ring-1 ring-border transition-[opacity,transform] duration-150 outline-none sm:max-w-xl",
          "data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0",
          className,
        )}
        {...props}
      >
        <BaseDialog.Title className="sr-only">{label}</BaseDialog.Title>
        <BaseAutocomplete.Root
          inline
          open
          autoHighlight={autoHighlight}
          items={items as never}
          value={value}
          defaultValue={defaultValue}
          onValueChange={onValueChange}
          filter={filter}
          itemToStringValue={itemToStringValue}
        >
          {children}
        </BaseAutocomplete.Root>
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  );
}

function CommandPaletteInput({
  className,
  inputClassName,
  placeholder = "Type a command or search…",
  showClear = true,
  ...props
}: Omit<React.ComponentProps<typeof BaseAutocomplete.Input>, "className"> & {
  className?: string;
  inputClassName?: string;
  showClear?: boolean;
}) {
  return (
    <div
      data-slot="command-palette-input-wrapper"
      className={cn(
        "flex items-center gap-2 border-b border-border px-3 py-2.5",
        className,
      )}
    >
      <MagnifyingGlassIcon
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
      <BaseAutocomplete.Input
        data-slot="command-palette-input"
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        placeholder={placeholder}
        className={cn(
          "h-6 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground",
          inputClassName,
        )}
        {...props}
      />
      {showClear && (
        <BaseAutocomplete.Clear
          data-slot="command-palette-clear"
          aria-label="Clear search"
          className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground [&_svg]:size-3.5"
        >
          <XIcon aria-hidden />
        </BaseAutocomplete.Clear>
      )}
      <Kbd className="shrink-0">Esc</Kbd>
    </div>
  );
}

function CommandPaletteList({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseAutocomplete.List>, "className"> & {
  className?: string;
}) {
  return (
    <BaseAutocomplete.List
      data-slot="command-palette-list"
      className={cn("max-h-80 overflow-y-auto p-1.5 outline-none", className)}
      {...props}
    />
  );
}

function CommandPaletteEmpty({
  className,
  children = "No results found.",
  ...props
}: Omit<React.ComponentProps<typeof BaseAutocomplete.Empty>, "className"> & {
  className?: string;
}) {
  return (
    <BaseAutocomplete.Empty
      data-slot="command-palette-empty"
      className={cn(
        "px-3 py-8 text-center text-xs text-muted-foreground empty:hidden",
        className,
      )}
      {...props}
    >
      {children}
    </BaseAutocomplete.Empty>
  );
}

function CommandPaletteGroup({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseAutocomplete.Group>, "className"> & {
  className?: string;
}) {
  return (
    <BaseAutocomplete.Group
      data-slot="command-palette-group"
      className={cn("py-0.5", className)}
      {...props}
    />
  );
}

function CommandPaletteGroupLabel({
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof BaseAutocomplete.GroupLabel>,
  "className"
> & {
  className?: string;
}) {
  return (
    <BaseAutocomplete.GroupLabel
      data-slot="command-palette-group-label"
      className={cn(
        "px-2.5 py-1 text-[11px] font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function CommandPaletteItem({
  className,
  children,
  onSelect,
  onClick,
  closeOnSelect = true,
  ...props
}: Omit<React.ComponentProps<typeof BaseAutocomplete.Item>, "className"> & {
  className?: string;
  onSelect?: () => void;
  closeOnSelect?: boolean;
}) {
  const ctx = useCommandPaletteContext();

  return (
    <BaseAutocomplete.Item
      data-slot="command-palette-item"
      className={cn(
        "relative flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground outline-none select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground data-[highlighted]:[&_svg]:text-foreground",
        className,
      )}
      onClick={(event) => {
        onClick?.(event);
        onSelect?.();
        if (closeOnSelect) {
          ctx?.setOpen(false);
        }
      }}
      {...props}
    >
      {children}
    </BaseAutocomplete.Item>
  );
}

function CommandPaletteShortcut({
  className,
  ...props
}: React.ComponentProps<typeof Kbd>) {
  return (
    <Kbd
      data-slot="command-palette-shortcut"
      className={cn("ml-auto shrink-0", className)}
      {...props}
    />
  );
}

function CommandPaletteSeparator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseAutocomplete.Separator>, "className"> & {
  className?: string;
}) {
  return (
    <BaseAutocomplete.Separator
      data-slot="command-palette-separator"
      className={cn("-mx-1.5 my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

function CommandPaletteFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="command-palette-footer"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-t border-border bg-elevated px-3 py-2 text-xs text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

const CommandPaletteCollection = BaseAutocomplete.Collection;
const useCommandPaletteFilter = BaseAutocomplete.useFilter;

export {
  CommandPalette,
  CommandPaletteTrigger,
  CommandPaletteContent,
  CommandPaletteInput,
  CommandPaletteList,
  CommandPaletteEmpty,
  CommandPaletteGroup,
  CommandPaletteGroupLabel,
  CommandPaletteItem,
  CommandPaletteShortcut,
  CommandPaletteSeparator,
  CommandPaletteFooter,
  CommandPaletteCollection,
  useCommandPaletteFilter,
};
