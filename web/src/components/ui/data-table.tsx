"use client";

import * as React from "react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CaretUpDownIcon,
  ColumnsIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  TrayIcon,
  XIcon,
} from "@phosphor-icons/react";
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  constructFilterFn,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_arrHas,
  filterFn_arrIncludes,
  filterFn_arrIncludesAll,
  filterFn_arrIncludesSome,
  filterFn_equals,
  filterFn_equalsString,
  filterFn_inDateRange,
  filterFn_inNumberRange,
  filterFn_includesString,
  filterFn_includesStringSensitive,
  filterFn_weakEquals,
  flexRender,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_alphanumericCaseSensitive,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  sortFn_textCaseSensitive,
  tableFeatures,
  useTable,
  type Column,
  type ColumnDef,
  type Row,
  type RowData,
} from "@tanstack/react-table";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty } from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

/**
 * Per-column metadata supported by `DataTable` column definitions.
 */
export interface DataTableColumnMeta {
  /** Human-readable label shown in the column visibility menu when `header` is a render function. */
  label?: string;
  /** Optional class names merged onto both `<TableHead>` and `<TableCell>` for this column. */
  className?: string;
  /** Optional class names merged onto `<TableHead>` for this column. */
  headerClassName?: string;
  /** Optional class names merged onto `<TableCell>` for this column. */
  cellClassName?: string;
}

const facetedFilterFn = constructFilterFn({
  filter: (dataValue: unknown, filterValue: unknown) => {
    if (!Array.isArray(filterValue) || filterValue.length === 0) return true;
    if (Array.isArray(dataValue)) {
      return dataValue.some((item) => filterValue.includes(String(item)));
    }
    if (dataValue == null) return false;
    return filterValue.includes(String(dataValue));
  },
  autoRemove: (val: unknown) => !Array.isArray(val) || val.length === 0,
});

/**
 * TanStack Table v9 feature bundle powering `DataTable` (filtering, sorting,
 * pagination, column visibility, and row selection).
 */
export const dataTableFeatures = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: {
    includesString: filterFn_includesString,
    includesStringSensitive: filterFn_includesStringSensitive,
    equalsString: filterFn_equalsString,
    equals: filterFn_equals,
    weakEquals: filterFn_weakEquals,
    arrHas: filterFn_arrHas,
    arrIncludes: filterFn_arrIncludes,
    arrIncludesSome: filterFn_arrIncludesSome,
    arrIncludesAll: filterFn_arrIncludesAll,
    inNumberRange: filterFn_inNumberRange,
    inDateRange: filterFn_inDateRange,
    faceted: facetedFilterFn,
  },
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    alphanumericCaseSensitive: sortFn_alphanumericCaseSensitive,
    text: sortFn_text,
    textCaseSensitive: sortFn_textCaseSensitive,
    datetime: sortFn_datetime,
    basic: sortFn_basic,
  },
  columnMeta: {} as DataTableColumnMeta,
});

export type DataTableFeatures = typeof dataTableFeatures;

export type DataTableColumnDef<
  TData extends RowData,
  TValue = any,
> = ColumnDef<DataTableFeatures, TData, TValue>;

export type DataTableColumn<
  TData extends RowData,
  TValue = unknown,
> = Column<DataTableFeatures, TData, TValue>;

export type DataTableRow<TData extends RowData> = Row<
  DataTableFeatures,
  TData
>;

export interface DataTableFacetedFilterOption {
  label: string;
  value: string;
  icon?: React.ReactNode;
}

export interface DataTableFacetedFilterConfig {
  columnId: string;
  title: string;
  options: DataTableFacetedFilterOption[];
}

export interface DataTableProps<TData extends RowData, TValue = any> {
  /** Array of row records rendered by the table. */
  data: TData[];
  /** Column definitions built with `DataTableColumnDef<TData>`. */
  columns: ReadonlyArray<DataTableColumnDef<TData, TValue>>;
  /** Controls cell padding density passed through to Kumi `Table`. */
  density?: "default" | "compact";
  /** Renders a search input wired to global filtering (or `searchColumn` when provided). */
  searchable?: boolean;
  /** Placeholder and accessible label for the toolbar search input. */
  searchPlaceholder?: string;
  /** Restricts toolbar search to a specific column id instead of global search. */
  searchColumn?: string;
  /** Controlled search value for external/URL-synced filtering (bypasses internal table globalFilter). */
  searchValue?: string;
  /** Callback invoked when controlled search input changes. */
  onSearchChange?: (value: string) => void;
  /** Extra filter controls rendered alongside search inside the leading toolbar area. */
  toolbarFilters?: React.ReactNode;
  /** Optional multi-select faceted dropdown filter targeting a column id. */
  facetedFilter?: DataTableFacetedFilterConfig;
  /** Optional row click handler (ignores clicks inside buttons, links, inputs, and checkboxes). */
  onRowClick?: (row: TData) => void;
  /** Renders a "Columns" dropdown to toggle column visibility. */
  enableColumnVisibility?: boolean;
  /** Prepends a selection checkbox column with select-all and indeterminate states. */
  enableRowSelection?: boolean;
  /** Contextual bulk action controls shown in a bar above the table when 1+ rows are selected. */
  bulkActions?: (
    selectedRows: TData[],
    clearSelection: () => void,
  ) => React.ReactNode;
  /** Enables client-side pagination and footer controls (default `true`). */
  enablePagination?: boolean;
  /** Initial number of rows per page when pagination is enabled (default `10`). */
  pageSize?: number;
  /** Selectable rows-per-page options shown in the footer (default `[5, 10, 20, 50]`). */
  pageSizeOptions?: number[];
  /** Heading displayed inside the Empty state when no rows match. */
  emptyTitle?: string;
  /** Description displayed inside the Empty state when no rows match. */
  emptyDescription?: string;
  /** Custom action controls rendered at the trailing end of the toolbar. */
  toolbarActions?: React.ReactNode;
  /** Stable row identifier resolver (recommended when using row selection). */
  getRowId?: (row: TData, index: number) => string;
  /** Optional class name merged onto the root wrapper. */
  className?: string;
  /** Optional class name merged onto the underlying `<table>`. */
  tableClassName?: string;
  /** Accessible label applied to the `<table>` element. */
  "aria-label"?: string;
}

export interface DataTableColumnHeaderProps<
  TData extends RowData,
  TValue = unknown,
> extends Omit<React.ComponentProps<"div">, "title"> {
  /** TanStack column instance passed from a column `header` render callback. */
  column: DataTableColumn<TData, TValue>;
  /** Visible column title. */
  title: string;
  /** Horizontal alignment for the header label and sort button. */
  align?: "left" | "right";
}

/**
 * Sortable column header button for `DataTable` columns. Renders a ghost toggle
 * button with Phosphor directional indicators when the column is sortable, or a
 * plain label otherwise. `aria-sort` is managed on the parent `<TableHead>`.
 */
function DataTableColumnHeader<TData extends RowData, TValue = unknown>({
  column,
  title,
  align = "left",
  className,
  ...props
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return (
      <div
        data-slot="data-table-column-header"
        className={cn(
          "inline-flex items-center",
          align === "right" && "justify-end",
          className,
        )}
        {...props}
      >
        {title}
      </div>
    );
  }

  const sorted = column.getIsSorted();
  const toggleSorting = column.getToggleSortingHandler();

  return (
    <div
      data-slot="data-table-column-header"
      data-sort={sorted || "none"}
      className={cn(
        "inline-flex items-center",
        align === "right" && "justify-end",
        className,
      )}
      {...props}
    >
      <Button
        variant="ghost"
        size="xs"
        onClick={toggleSorting}
        className={cn(
          "h-7 gap-1 px-2 text-xs font-medium text-muted-foreground hover:text-foreground",
          align === "left" ? "-ml-2" : "-mr-2",
          sorted && "text-foreground",
        )}
      >
        <span>{title}</span>
        {sorted === "asc" ? (
          <ArrowUpIcon aria-hidden className="size-3.5 text-foreground" />
        ) : sorted === "desc" ? (
          <ArrowDownIcon aria-hidden className="size-3.5 text-foreground" />
        ) : (
          <CaretUpDownIcon
            aria-hidden
            className="size-3.5 text-muted-foreground/70"
          />
        )}
      </Button>
    </div>
  );
}

function getColumnLabel<TData extends RowData>(
  column: DataTableColumn<TData, unknown>,
): string {
  const meta = column.columnDef.meta;
  if (meta?.label) return meta.label;
  if (typeof column.columnDef.header === "string") {
    return column.columnDef.header;
  }
  return column.id
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function matchesColumnId<TData extends RowData, TValue>(
  col: DataTableColumnDef<TData, TValue>,
  columnId: string,
): boolean {
  if ("id" in col && col.id === columnId) return true;
  if ("accessorKey" in col && String(col.accessorKey) === columnId) return true;
  return false;
}

const DEFAULT_PAGE_SIZE_OPTIONS = [5, 10, 20, 50];

/**
 * Full-featured enterprise Data Table block built on TanStack Table v9 and Kumi
 * primitives: global or per-column search, multi-select faceted filter,
 * sortable headers with `aria-sort`, column visibility toggles, row selection
 * with bulk action bar, empty state, and compact pagination.
 */
function DataTable<TData extends RowData, TValue = any>({
  data,
  columns,
  density = "default",
  searchable = false,
  searchPlaceholder = "Filter rows…",
  searchColumn,
  searchValue: controlledSearchValue,
  onSearchChange,
  toolbarFilters,
  facetedFilter,
  onRowClick,
  enableColumnVisibility = false,
  enableRowSelection = false,
  bulkActions,
  enablePagination = true,
  pageSize = 10,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  emptyTitle = "No results",
  emptyDescription,
  toolbarActions,
  getRowId,
  className,
  tableClassName,
  "aria-label": ariaLabel,
}: DataTableProps<TData, TValue>) {
  const facetedColumnId = facetedFilter?.columnId;

  const resolvedColumns = React.useMemo<
    ReadonlyArray<DataTableColumnDef<TData, unknown>>
  >(() => {
    const enhanced = columns.map((col) => {
      if (
        facetedColumnId &&
        matchesColumnId(col, facetedColumnId) &&
        (!("filterFn" in col) || col.filterFn == null || col.filterFn === "auto")
      ) {
        return {
          ...col,
          filterFn: "faceted" as const,
        } as DataTableColumnDef<TData, unknown>;
      }
      return col as DataTableColumnDef<TData, unknown>;
    });

    if (!enableRowSelection) {
      return enhanced;
    }

    const selectColumn: DataTableColumnDef<TData, unknown> = {
      id: "__select__",
      enableSorting: false,
      enableHiding: false,
      enableGlobalFilter: false,
      enableColumnFilter: false,
      header: ({ table }) => {
        const allSelected = table.getIsAllPageRowsSelected();
        const someSelected = !allSelected && table.getIsSomePageRowsSelected();
        return (
          <Checkbox
            size="sm"
            checked={allSelected}
            indeterminate={someSelected}
            onCheckedChange={(checked) =>
              table.toggleAllPageRowsSelected(Boolean(checked))
            }
            aria-label="Select all rows"
          />
        );
      },
      cell: ({ row }) => (
        <Checkbox
          size="sm"
          checked={row.getIsSelected()}
          disabled={!row.getCanSelect()}
          onCheckedChange={(checked) => row.toggleSelected(Boolean(checked))}
          aria-label={`Select row ${row.index + 1}`}
        />
      ),
    };

    return [selectColumn, ...enhanced];
  }, [columns, enableRowSelection, facetedColumnId]);

  const effectiveInitialPageSize = enablePagination ? pageSize : Infinity;

  const table = useTable({
    features: dataTableFeatures,
    data,
    columns: resolvedColumns,
    enableRowSelection,
    autoResetPageIndex: true,
    getRowId,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: effectiveInitialPageSize,
      },
    },
  });

  // Keep pagination pageSize in sync if enablePagination or pageSize prop changes after mount.
  const isFirstRenderRef = React.useRef(true);
  React.useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    const targetSize = enablePagination ? pageSize : Infinity;
    if (table.state.pagination.pageSize !== targetSize) {
      table.setPageSize(targetSize);
    }
  }, [enablePagination, pageSize, table]);

  // Search filter state (controlled URL-synced or internal column/global)
  const isSearchControlled = controlledSearchValue !== undefined;
  const searchTargetColumn = searchColumn
    ? table.getColumn(searchColumn)
    : undefined;
  const searchValue = isSearchControlled
    ? controlledSearchValue
    : searchTargetColumn
      ? String(searchTargetColumn.getFilterValue() ?? "")
      : String(table.state.globalFilter ?? "");

  const handleSearchChange = (value: string) => {
    if (isSearchControlled) {
      onSearchChange?.(value);
      return;
    }
    if (searchTargetColumn) {
      searchTargetColumn.setFilterValue(value || undefined);
    } else {
      table.setGlobalFilter(value);
    }
  };

  // Faceted filter state & option counts
  const facetedColumn = facetedFilter
    ? table.getColumn(facetedFilter.columnId)
    : undefined;
  const rawFacetedValue = facetedColumn?.getFilterValue();
  const selectedFacetValues = React.useMemo(
    () => (Array.isArray(rawFacetedValue) ? rawFacetedValue.map(String) : []),
    [rawFacetedValue],
  );

  const facetCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    if (!facetedFilter) return counts;
    const coreRows = table.getCoreRowModel().flatRows;
    for (const row of coreRows) {
      const value = row.getValue(facetedFilter.columnId);
      if (Array.isArray(value)) {
        for (const item of value) {
          const key = String(item);
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      } else if (value != null) {
        const key = String(value);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return counts;
  }, [facetedFilter, table, data]);

  const toggleFacetOption = (optionValue: string, checked: boolean) => {
    if (!facetedColumn) return;
    const next = checked
      ? Array.from(new Set([...selectedFacetValues, optionValue]))
      : selectedFacetValues.filter((val) => val !== optionValue);
    facetedColumn.setFilterValue(next.length > 0 ? next : undefined);
  };

  const hasActiveFilters =
    searchValue.length > 0 || selectedFacetValues.length > 0;

  const handleResetFilters = () => {
    if (isSearchControlled) {
      onSearchChange?.("");
    } else if (searchTargetColumn) {
      searchTargetColumn.setFilterValue(undefined);
    } else if (table.state.globalFilter) {
      table.setGlobalFilter("");
    }
    if (facetedColumn) {
      facetedColumn.setFilterValue(undefined);
    }
  };

  // Selection & bulk actions state
  const selectedRows = enableRowSelection
    ? table.getSelectedRowModel().rows.map((row) => row.original)
    : [];
  const filteredRowCount = table.getFilteredRowModel().rows.length;
  const filteredSelectedCount = enableRowSelection
    ? table.getFilteredSelectedRowModel().rows.length
    : 0;
  const clearSelection = React.useCallback(() => {
    table.resetRowSelection(true);
  }, [table]);

  // Pagination metrics
  const rowModel = table.getRowModel();
  const visibleRows = rowModel.rows;
  const visibleColumns = table.getVisibleLeafColumns();
  const hideableColumns = enableColumnVisibility
    ? table.getAllLeafColumns().filter((col) => col.getCanHide())
    : [];
  const pageIndex = table.state.pagination.pageIndex;
  const currentPageSize = table.state.pagination.pageSize;
  const pageCount = table.getPageCount();
  const rangeStart =
    filteredRowCount === 0 ? 0 : pageIndex * currentPageSize + 1;
  const rangeEnd = Math.min(filteredRowCount, (pageIndex + 1) * currentPageSize);

  const showToolbar =
    searchable ||
    Boolean(toolbarFilters) ||
    Boolean(facetedFilter) ||
    enableColumnVisibility ||
    Boolean(toolbarActions);
  const showBulkBar =
    enableRowSelection && Boolean(bulkActions) && selectedRows.length > 0;
  const showFooter = enablePagination || enableRowSelection;

  const resolvedEmptyDescription =
    emptyDescription ??
    (hasActiveFilters
      ? "No matching records found. Try adjusting your search or filters."
      : "There are no records to display yet.");

  return (
    <div
      data-slot="data-table"
      data-density={density}
      className={cn("grid min-w-0 gap-3", className)}
    >
      {showToolbar && (
        <div
          data-slot="data-table-toolbar"
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {searchable && (
              <InputGroup
                data-slot="data-table-search"
                className="w-full max-w-xs"
              >
                <InputGroupAddon className="pr-0">
                  <MagnifyingGlassIcon aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  size="sm"
                  value={searchValue}
                  onChange={(event) => handleSearchChange(event.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                />
                {searchValue.length > 0 && (
                  <span className="flex shrink-0 items-center pr-1">
                    <Button
                      variant="ghost"
                      size="xs"
                      shape="square"
                      onClick={() => handleSearchChange("")}
                      aria-label="Clear search"
                    >
                      <XIcon aria-hidden className="size-3.5" />
                    </Button>
                  </span>
                )}
              </InputGroup>
            )}

            {toolbarFilters}

            {facetedFilter && facetedColumn && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      data-slot="data-table-faceted-filter"
                      variant="secondary"
                      size="sm"
                      icon={<FunnelIcon aria-hidden />}
                    >
                      <span>{facetedFilter.title}</span>
                      {selectedFacetValues.length > 0 && (
                        <Badge
                          variant="info"
                          className="ml-0.5 px-1.5 py-0 text-[11px] tabular-nums"
                        >
                          {selectedFacetValues.length}
                        </Badge>
                      )}
                    </Button>
                  }
                />
                <DropdownMenuContent align="start" className="min-w-48">
                  <DropdownMenuLabel>{facetedFilter.title}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {facetedFilter.options.map((option) => {
                    const isSelected = selectedFacetValues.includes(
                      option.value,
                    );
                    const count = facetCounts.get(option.value) ?? 0;
                    return (
                      <DropdownMenuCheckboxItem
                        key={option.value}
                        checked={isSelected}
                        onCheckedChange={(checked) =>
                          toggleFacetOption(option.value, Boolean(checked))
                        }
                      >
                        <span className="flex flex-1 items-center gap-2 truncate">
                          {option.icon}
                          <span className="truncate">{option.label}</span>
                        </span>
                        <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                          {count}
                        </span>
                      </DropdownMenuCheckboxItem>
                    );
                  })}
                  {selectedFacetValues.length > 0 && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => facetedColumn.setFilterValue(undefined)}
                        className="justify-center text-xs font-medium text-muted-foreground"
                      >
                        Clear filter
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {hasActiveFilters && (
              <Button
                data-slot="data-table-reset-filters"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="text-muted-foreground hover:text-foreground"
              >
                <span>Reset</span>
                <XIcon aria-hidden className="size-3.5" />
              </Button>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {enableColumnVisibility && hideableColumns.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      data-slot="data-table-column-visibility"
                      variant="secondary"
                      size="sm"
                      icon={<ColumnsIcon aria-hidden />}
                    >
                      Columns
                    </Button>
                  }
                />
                <DropdownMenuContent align="end" className="min-w-44">
                  <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {hideableColumns.map((column) => (
                    <DropdownMenuCheckboxItem
                      key={column.id}
                      checked={column.getIsVisible()}
                      onCheckedChange={(checked) =>
                        column.toggleVisibility(Boolean(checked))
                      }
                    >
                      {getColumnLabel(column)}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {toolbarActions}
          </div>
        </div>
      )}

      {showBulkBar && (
        <div
          data-slot="data-table-bulk-bar"
          role="region"
          aria-label="Bulk actions"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-elevated px-3 py-2 text-xs ring-1 ring-border"
        >
          <div className="flex items-center gap-2">
            <span className="font-medium text-foreground tabular-nums">
              {`${selectedRows.length} ${selectedRows.length === 1 ? "row" : "rows"} selected`}
            </span>
            <Button
              variant="ghost"
              size="xs"
              onClick={clearSelection}
              className="text-muted-foreground hover:text-foreground"
            >
              Clear
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {bulkActions?.(selectedRows, clearSelection)}
          </div>
        </div>
      )}

      <Table
        density={density}
        className={tableClassName}
        aria-label={ariaLabel}
      >
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const canSort =
                  !header.isPlaceholder && header.column.getCanSort();
                const sorted = canSort ? header.column.getIsSorted() : false;
                const ariaSort: React.AriaAttributes["aria-sort"] = sorted
                  ? sorted === "asc"
                    ? "ascending"
                    : "descending"
                  : canSort
                    ? "none"
                    : undefined;
                const meta = header.column.columnDef.meta;

                return (
                  <TableHead
                    key={header.id}
                    colSpan={header.colSpan > 1 ? header.colSpan : undefined}
                    aria-sort={ariaSort}
                    className={cn(meta?.className, meta?.headerClassName)}
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {visibleRows.length > 0 ? (
            visibleRows.map((row) => (
              <TableRow
                key={row.id}
                data-state={
                  enableRowSelection && row.getIsSelected()
                    ? "selected"
                    : undefined
                }
                className={onRowClick ? "cursor-pointer" : undefined}
                onClick={
                  onRowClick
                    ? (event) => {
                        const target = event.target as HTMLElement | null;
                        if (
                          target?.closest(
                            "button, a, input, select, textarea, [role='checkbox'], [role='switch'], [role='menuitem'], [data-stop-row-click]",
                          )
                        ) {
                          return;
                        }
                        onRowClick(row.original);
                      }
                    : undefined
                }
              >
                {row.getVisibleCells().map((cell) => {
                  const meta = cell.column.columnDef.meta;
                  return (
                    <TableCell
                      key={cell.id}
                      className={cn(meta?.className, meta?.cellClassName)}
                    >
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))
          ) : (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={Math.max(visibleColumns.length, 1)}
                className="p-0"
              >
                <Empty
                  data-slot="data-table-empty"
                  className="rounded-none bg-transparent py-10 ring-0"
                  icon={<TrayIcon aria-hidden />}
                  title={emptyTitle}
                  description={resolvedEmptyDescription}
                >
                  {hasActiveFilters && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleResetFilters}
                    >
                      Clear filters
                    </Button>
                  )}
                </Empty>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {showFooter && (
        <div
          data-slot="data-table-footer"
          className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground"
        >
          <div data-slot="data-table-status" className="tabular-nums">
            {enableRowSelection ? (
              <span>
                {`${filteredSelectedCount} of ${filteredRowCount} row(s) selected`}
              </span>
            ) : filteredRowCount > 0 ? (
              <span>
                {`Showing ${rangeStart}–${rangeEnd} of ${filteredRowCount}`}
              </span>
            ) : (
              <span>0 results</span>
            )}
          </div>

          {enablePagination && (
            <div
              data-slot="data-table-pagination"
              className="flex flex-wrap items-center gap-3"
            >
              {pageSizeOptions.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">Rows</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="secondary"
                          size="xs"
                          aria-label="Rows per page"
                          className="min-w-12 justify-between gap-1 tabular-nums"
                        >
                          <span>{currentPageSize}</span>
                          <CaretUpDownIcon
                            aria-hidden
                            className="size-3 text-muted-foreground"
                          />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end" className="min-w-24">
                      <DropdownMenuRadioGroup
                        value={String(currentPageSize)}
                        onValueChange={(value) =>
                          table.setPageSize(Number(value))
                        }
                      >
                        {pageSizeOptions.map((option) => (
                          <DropdownMenuRadioItem
                            key={option}
                            value={String(option)}
                            className="tabular-nums"
                          >
                            {option}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}

              <span
                data-slot="data-table-page-indicator"
                className="tabular-nums"
              >
                {`Page ${pageCount === 0 ? 0 : pageIndex + 1} of ${pageCount}`}
              </span>

              <div className="flex items-center gap-1">
                <Button
                  variant="secondary"
                  size="xs"
                  shape="square"
                  onClick={() => table.previousPage()}
                  disabled={!table.getCanPreviousPage()}
                  aria-label="Previous page"
                >
                  <CaretLeftIcon aria-hidden className="size-3.5" />
                </Button>
                <Button
                  variant="secondary"
                  size="xs"
                  shape="square"
                  onClick={() => table.nextPage()}
                  disabled={!table.getCanNextPage()}
                  aria-label="Next page"
                >
                  <CaretRightIcon aria-hidden className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export { DataTable, DataTableColumnHeader };
