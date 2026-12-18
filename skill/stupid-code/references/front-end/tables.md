# Tables

Assumes: React and the UI kit (`@ui/<module>`), with Phosphor icons drawn through `AppIcon` from `@ui/icon`.

Use `DataTable` from `@ui/datatable` for sortable, filterable, selectable or paged collections. It draws the header,
sort control and empty state. The host owns sort, page and size, orders and slices rows, and renders `DataTablePagination` below.
For single-record fields, totals breakdowns or short read-only logs, use `@ui/table` primitives (`Table`, `TableBody`,
`TableRow`, `TableCell`, plus `TableHeader` and `TableHead` for a header). Apply the same [number rules](#numbers).
Use [page reads](pages.md) and [form writes](forms.md).

## API

`@ui/datatable` exports `DataTable`, `ColumnDef`, `comparator`, `DataTablePagination` and the types `ColumnsConfig`
and `SortState`.

- `new ColumnDef({ label, sortFun, align?, className? })`: `label` is a `ReactNode`; `sortFun` is
  `(a: T, b: T) => number`, or `null` for a column nobody sorts; `align` is `"left"` or `"right"`. `className` styles
  only the header cell, while `align` reaches the cells too.
- `ColumnsConfig<T>` maps column ids to `ColumnDef<T>`.
- `SortState` is `{ sorting: "increasing" | "decreasing"; column: string }` or `{ sorting: "unsorted"; column: null }`.
- `DataTable` takes `columns` (what each column is), `columnOrder` (which columns render, in what order), `rows`,
  `emptyMessage`, `sort` and `onSortChange`, all required and nothing else, so the default sort and paging stay in the
  host. A header click emits the next `SortState`: a new column sorts increasing, then decreasing, then unsorted.
- A row is `{ key, value, contents, className?, selected?, onClick? }`: a stable key, the typed value that sort
  functions and `onClick` receive, and one cell per column. `onClick` makes the row focusable and fires on click, Enter
  and Space; `selected` sets `aria-selected` and the selected style.
- `comparator(columns, sort)` returns the sort function for `sort`, and keeps the given order for an unsorted, unknown
  or unsortable column.
- `DataTablePagination` takes `page`, `pages`, `onPage`, an optional `status`, and `sizes`, `size` and `onSize`
  together or not at all; without them it has no page-size menu.

The examples are fragments of one page and share these imports and this row type:

```tsx
import { useMemo, useState, type ReactNode, type SyntheticEvent } from "react";
import { CopyIcon } from "@phosphor-icons/react/dist/csr/Copy";
import { DotsThreeIcon } from "@phosphor-icons/react/dist/csr/DotsThree";
import { Id } from "@lib/id";
import { DateOnly } from "@lib/time";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Checkbox } from "@ui/checkbox";
import {
  ColumnDef,
  DataTable,
  DataTablePagination,
  comparator,
  type ColumnsConfig,
  type SortState,
} from "@ui/datatable";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@ui/dropdown-menu";
import { AppIcon } from "@ui/icon";

type Order = {
  id: Id<"Order">;
  customer: string;
  placedOn: DateOnly;
  items: number;
  status: "open" | "shipped" | "cancelled";
};
```

## Columns

- Define the column map, its sort functions and its default sort together, so `comparator` and the render read one
  object. Type the map with `satisfies ColumnsConfig<T>`, not an annotation, so its keys stay literal and every row must
  give exactly one cell per column.
- A sort function compares two typed row values in ascending order, never the rendered cell or a formatted string.
  `comparator` negates it for decreasing, so one written descending would flip against every other column. Static,
  selection and action columns have `sortFun: null`.
- `SortState`'s column is a plain string, so pin the default sort's column with `satisfies` on the column-id type; a
  bare literal compiles with a name no column has.

```ts
const byCustomer = (a: Order, b: Order): number => a.customer.localeCompare(b.customer);
const byPlacedOn = (a: Order, b: Order): number => a.placedOn.compare(b.placedOn);
const byItems = (a: Order, b: Order): number => a.items - b.items;

const ORDER_COLUMNS = {
  customer: new ColumnDef({
    label: "Customer",
    sortFun: byCustomer,
    className: "w-[40%]",
  }),
  placedOn: new ColumnDef({
    label: "Placed",
    sortFun: byPlacedOn,
    className: "w-32",
  }),
  items: new ColumnDef({ label: "Items", sortFun: byItems, align: "right" }),
  status: new ColumnDef({ label: "Status", sortFun: null }),
} satisfies ColumnsConfig<Order>;

type OrderColumnId = keyof typeof ORDER_COLUMNS;
const ORDER_COLUMN_IDS: readonly OrderColumnId[] = ["customer", "placedOn", "items", "status"];
const DEFAULT_ORDER_SORT: SortState = {
  sorting: "decreasing",
  column: "placedOn" satisfies OrderColumnId,
};
```

## Sorting and pages

- Sort a copy, because `sort` mutates its input, and sort before slicing a page, so the page shows the current order.
- The page sizes are a closed set ([lib](../lib/values.md#types)). `paginate` is in neither the kit nor `@lib`: it clamps the
  requested page to the pages that exist (always at least one) and returns the page it used, so the pager shows the
  page actually rendered.
- Reset to page 1 when the filter, the sort or the page size changes, because a stale page number points past the end
  of a smaller set.
- Omit `DataTablePagination` when the set fits on one page.

```tsx
const PAGE_SIZES = [25, 50, 100] as const;
type PageSize = (typeof PAGE_SIZES)[number];
type Paged<T> = { rows: readonly T[]; page: number; pages: number };

function paginate<T>(rows: readonly T[], page: number, size: number): Paged<T> {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const used = Math.min(Math.max(page, 1), pages);
  return {
    rows: rows.slice((used - 1) * size, used * size),
    page: used,
    pages,
  };
}

const [sort, setSort] = useState<SortState>(DEFAULT_ORDER_SORT);
const [page, setPage] = useState(1);
const [pageSize, setPageSize] = useState<PageSize>(PAGE_SIZES[0]);

const ordered = useMemo(() => orders.slice().sort(comparator(ORDER_COLUMNS, sort)), [orders, sort]);
const current = paginate(ordered, page, pageSize);

const changeSort = (next: SortState) => {
  setSort(next);
  setPage(1);
};

const changePageSize = (next: PageSize) => {
  setPageSize(next);
  setPage(1);
};

<DataTablePagination
  page={current.page}
  pages={current.pages}
  onPage={setPage}
  sizes={PAGE_SIZES}
  size={pageSize}
  onSize={changePageSize}
/>;
```

## Rows and cells

- Cells don't wrap (`TableCell` is `whitespace-nowrap`). A prose cell turns wrapping back on in its own content, because a column's `className`
  styles only the header cell.
- A status cell is a `Badge` from `@ui/badge`, whose variants are `default`, `secondary`, `destructive`, `success`,
  `outline`, `ghost` and `link`.
- `emptyMessage` is two lines, what is empty and how to change it, not one sentence.

```tsx
const STATUS_BADGE = { open: "outline", shipped: "success", cancelled: "destructive" } as const

<DataTable
  columns={ORDER_COLUMNS}
  columnOrder={ORDER_COLUMN_IDS}
  sort={sort}
  onSortChange={changeSort}
  emptyMessage={<><p>No orders match</p><p>Clear a filter to widen the set.</p></>}
  rows={current.rows.map((order) => ({
    key: order.id.value,
    value: order,
    onClick: openOrder,
    contents: {
      customer: <span className="block whitespace-normal">{order.customer}</span>,
      placedOn: <span className="font-mono">{order.placedOn.pretty()}</span>,
      items: <span className="tabular-nums">{order.items.toLocaleString()}</span>,
      status: <Badge variant={STATUS_BADGE[order.status]}>{order.status}</Badge>,
    },
  }))}
/>
```

## Column order

Derive the rendered order from the constant id tuple filtered by the visible set, so toggling a column never
reshuffles the rest. Selection and action columns stay outside the toggle and wrap that order:
`columnOrder={["select", ...shown, "actions"]}`.

```tsx
const [visible, setVisible] = useState<ReadonlySet<OrderColumnId>>(new Set(ORDER_COLUMN_IDS))
const shown = ORDER_COLUMN_IDS.filter((id) => visible.has(id))

<DropdownMenu>
  <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>Columns</DropdownMenuTrigger>
  <DropdownMenuContent align="end">
    {ORDER_COLUMN_IDS.map((id) => (
      <DropdownMenuCheckboxItem key={id} checked={visible.has(id)} onCheckedChange={() => toggleColumn(id)}>
        {ORDER_COLUMNS[id].values.label}
      </DropdownMenuCheckboxItem>
    ))}
  </DropdownMenuContent>
</DropdownMenu>
```

## Selection and row actions

- A control inside a clickable row stops both the click and the keydown from reaching the row (`StopClick` below),
  because the row fires on Enter and Space too.
- Selection: a `select` column whose header checkbox selects or clears the rows on the current page; each row has its
  own checkbox and passes `selected` to the table.
- Row actions: an `actions` column holding a `DropdownMenu` behind an icon-only ghost button.
- A URL from outside the app (user input, imported data) is parsed where it enters into an http(s)-only type
  ([edge](../edge.md)), and an action opens only that type, in a new context with no opener and no referrer, so no
  other scheme opens and the opened page cannot reach back to the app.

```tsx
function StopClick({ children }: { readonly children: ReactNode }) {
  const stop = (event: SyntheticEvent) => event.stopPropagation()
  return (
    <span className="flex items-center" onClick={stop} onKeyDown={stop}>
      {children}
    </span>
  )
}

const columns = {
  select: new ColumnDef({
    label: <Checkbox checked={allSelected} onCheckedChange={toggleAll} aria-label="Select all on this page" />,
    sortFun: null,
    className: "w-10",
  }),
  ...ORDER_COLUMNS,
  actions: new ColumnDef({ label: "", sortFun: null, className: "w-10" }),
} satisfies ColumnsConfig<Order>

// each row
selected: isSelected(order),
contents: {
  select: (
    <StopClick>
      <Checkbox checked={isSelected(order)} onCheckedChange={() => toggle(order)} aria-label={`Select ${order.customer}`} />
    </StopClick>
  ),
  // …the cells from Rows and cells
  actions: (
    <StopClick>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
          <span className="sr-only">Order actions</span>
          <AppIcon icon={DotsThreeIcon} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => duplicateOrder(order)}>
            <AppIcon icon={CopyIcon} />
            Duplicate
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </StopClick>
  ),
},
```

## Numbers

- Format a count with `toLocaleString()` and nothing else (no `toFixed`, `Intl.NumberFormat` or template literal), so
  every count reads the same way.
- Right-align a quantity, anything that could sensibly be summed, with `align: "right"` on its `ColumnDef` so the
  header aligns with the cells, and set its cells in `tabular-nums` so the digits line up. Identifiers made of digits
  stay left-aligned.
- A cell that pairs the figure with other content or a control (a score badge, a status menu) has no single right
  edge: keep `tabular-nums` and the default alignment.
- A figure that can be missing is a `Maybe`, and `Nothing` renders as an em dash (—) or a phrase saying why, never
  `0`, because no value is not a zero: `discount.maybe("—", (n) => n.toLocaleString())`.
- Drop a unit the header already names: a column titled "Items" shows `12`, not `12 items`.
