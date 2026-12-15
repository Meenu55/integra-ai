# Component Library and Design System

This guide documents the shared components in `src/components/` and the design conventions visible in the current application. Component props and defaults below reflect the repository source; for inherited Radix, HTML, and third-party props, the linked component file is the definitive type reference.

## Design System Overview

Integra.AI uses Tailwind CSS v4, a CSS-first theme in [`src/app/globals.css`](../src/app/globals.css), and ShadCN-style wrappers around Radix UI and other focused primitives. [`components.json`](../components.json) identifies the `new-york` style, `neutral` base color, CSS variables, `lucide` icons, and the `@/components/ui` alias. [`postcss.config.mjs`](../postcss.config.mjs) enables `@tailwindcss/postcss`; there is no separate `tailwind.config.*` file.

Shared application-level components live directly in [`src/components/`](../src/components/). The lower-level controls and compound primitives live in [`src/components/ui/`](../src/components/ui/). Most styled wrappers combine default utilities with caller classes through `cn` from [`src/lib/utils.ts`](../src/lib/utils.ts), which uses `clsx` and `tailwind-merge`.

The relevant installed packages include `tailwindcss` and `@tailwindcss/postcss`; Radix UI primitives; `class-variance-authority`, `clsx`, `tailwind-merge`, and `lucide-react`; plus component-specific dependencies such as `cmdk`, `vaul`, `react-day-picker`, `embla-carousel-react`, `recharts`, `react-resizable-panels`, `sonner`, and `next-themes`. Forms use `react-hook-form`, `zod`, and `@hookform/resolvers`; tables use `@tanstack/react-table`. See [`package.json`](../package.json) for the complete dependency manifest.

Prefer composing these shared controls over creating a second dialog, button, form field, state screen, or table implementation. Keep feature-specific data fetching and business behavior in its module; use shared components for its presentation and common interaction patterns.

## Design Tokens and Styling

### Tailwind and composition

- Tailwind v4 is imported with `@import "tailwindcss"` and configured through CSS `@theme inline`, not a JavaScript configuration file.
- Use semantic utilities such as `bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, `border-border`, `bg-primary`, and `text-destructive` instead of hard-coding colors for ordinary surfaces and states.
- The source uses mobile-first responsive variants including `sm:`, `md:`, and `lg:`. The project does not define custom Tailwind breakpoints. `useIsMobile` uses `window.innerWidth < 768` (a max width of 767px) to switch `ResponsiveDialog`, `CommandResponsiveDialog`, and the sidebar to their mobile presentation.
- No custom spacing scale is defined. Follow Tailwind's spacing utilities already used in the code, for example `gap-2`, `gap-4`, `p-4`, `px-4`, and `md:px-8`.
- `--radius` is `0.625rem`; the theme maps `rounded-sm`, `rounded-md`, `rounded-lg`, and `rounded-xl` to `--radius - 4px`, `--radius - 2px`, `--radius`, and `--radius + 4px`, respectively.
- There are no project-specific shadow variables. Existing wrappers use Tailwind utilities such as `shadow-xs`, `shadow-sm`, `shadow-md`, `shadow-lg`, and `shadow-xl`.
- Keep class additions readable and local. For shared variants, use the existing component props (for example `Button`'s `variant` and `size`) rather than repeating long conditional class strings.

### Semantic color tokens

`globals.css` stores colors as OKLCH custom properties. The first value in each row is the `:root` (light) value and the second is the `.dark` value. The `.dark` set exists in CSS, but the root layout currently applies no theme provider or theme toggle; do not assume users can switch themes through the application.

| CSS variable | Light value | Dark value |
|---|---|---|
| `--background` | `oklch(1 0 0)` | `oklch(0.145 0 0)` |
| `--foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` |
| `--card` | `oklch(1 0 0)` | `oklch(0.205 0 0)` |
| `--card-foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` |
| `--popover` | `oklch(1 0 0)` | `oklch(0.205 0 0)` |
| `--popover-foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` |
| `--primary` | `oklch(0.63 0.1699 149.21)` | `oklch(0.922 0 0)` |
| `--primary-foreground` | `oklch(0.985 0 0)` | `oklch(0.205 0 0)` |
| `--secondary` | `oklch(0.97 0 0)` | `oklch(0.269 0 0)` |
| `--secondary-foreground` | `oklch(0.205 0 0)` | `oklch(0.985 0 0)` |
| `--muted` | `oklch(0.97 0 0)` | `oklch(0.269 0 0)` |
| `--muted-foreground` | `oklch(0.556 0 0)` | `oklch(0.708 0 0)` |
| `--accent` | `oklch(0.97 0 0)` | `oklch(0.269 0 0)` |
| `--accent-foreground` | `oklch(0.205 0 0)` | `oklch(0.985 0 0)` |
| `--destructive` | `oklch(0.577 0.245 27.325)` | `oklch(0.704 0.191 22.216)` |
| `--border` | `oklch(0.922 0 0)` | `oklch(1 0 0 / 10%)` |
| `--input` | `oklch(0.922 0 0)` | `oklch(1 0 0 / 15%)` |
| `--ring` | `oklch(0.708 0 0)` | `oklch(0.556 0 0)` |

Chart and sidebar tokens are also defined in both themes:

| CSS variable | Light value | Dark value |
|---|---|---|
| `--chart-1` | `oklch(0.646 0.222 41.116)` | `oklch(0.488 0.243 264.376)` |
| `--chart-2` | `oklch(0.6 0.118 184.704)` | `oklch(0.696 0.17 162.48)` |
| `--chart-3` | `oklch(0.398 0.07 227.392)` | `oklch(0.769 0.188 70.08)` |
| `--chart-4` | `oklch(0.828 0.189 84.429)` | `oklch(0.627 0.265 303.9)` |
| `--chart-5` | `oklch(0.769 0.188 70.08)` | `oklch(0.645 0.246 16.439)` |
| `--sidebar` | `oklch(0.2 0.0283 174.92)` | `oklch(0.205 0 0)` |
| `--sidebar-foreground` | `oklch(0.82 0.0057 182.99)` | `oklch(0.985 0 0)` |
| `--sidebar-primary` | `oklch(0.205 0 0)` | `oklch(0.488 0.243 264.376)` |
| `--sidebar-primary-foreground` | `oklch(0.985 0 0)` | `oklch(0.985 0 0)` |
| `--sidebar-accent` | `oklch(0.34 0.0601 171.21)` | `oklch(0.269 0 0)` |
| `--sidebar-accent-foreground` | `oklch(1 0 0)` | `oklch(0.985 0 0)` |
| `--sidebar-border` | `oklch(0.922 0 0)` | `oklch(1 0 0 / 10%)` |
| `--sidebar-ring` | `oklch(0.708 0 0)` | `oklch(0.556 0 0)` |

### Typography

The root layout in [`src/app/layout.tsx`](../src/app/layout.tsx) loads Inter with `next/font` and applies its generated class to `<body>`. `globals.css` maps Tailwind's `--font-sans` and `--font-mono` to `--font-geist-sans` and `--font-geist-mono`, but the root layout does not configure those Geist variables. Follow the actual inherited Inter body font and the existing Tailwind text utilities (`text-xs`, `text-sm`, `text-base`, `text-lg`, `font-medium`, `font-semibold`) rather than assuming Geist is active.

The base stylesheet applies `bg-background text-foreground` to the body and `border-border outline-ring/50` to all elements. Interactive shared controls add their own visible `focus-visible` rings and invalid-state styles.

## Shared Component Reference

Imports below use the repository alias, for example `@/components/ui/button`. Unless a row calls out extra props or defaults, each primitive's props are inherited from its Radix primitive, the corresponding HTML element, or the named dependency. Styled wrappers generally accept `className`; check the linked source for the exact exported TypeScript type.

### Application-level shared components

#### LoadingState

Use [`LoadingState`](../src/components/loading-state.tsx) for a page-level loading screen with a title and explanation. Its `Loader2Icon` spins, and the component occupies `h-screen`; use `Skeleton` for loading a region while retaining the surrounding layout.

| Prop | Type | Required |
|---|---|---|
| `title` | `string` | Yes |
| `description` | `string` | Yes |

```tsx
<LoadingState title="Loading Meetings" description="This may take a few seconds" />
```

The component renders visible text but does not set `role="status"` or `aria-live`. For an asynchronously inserted loading state that must be announced, provide appropriate status semantics at the call site.

#### ErrorState

Use [`ErrorState`](../src/components/error-state.tsx) for a page-level error with a title and description. It has the same required props and full-screen layout as `LoadingState`. The current `AlertCircle` icon is styled with `animate-spin`; it is not a retry control and the component has no action slot.

```tsx
<ErrorState title="Error Loading Meetings" description="Something went wrong" />
```

It renders the message but does not itself set `role="alert"` or `aria-live`. When the message appears dynamically, use alert semantics at the call site if immediate announcement is needed.

#### EmptyState

Use [`EmptyState`](../src/components/empty-state.tsx) when a successful query has no records. It accepts `title: string`, `description: string`, and optional `image: string`, defaulting to `"/empty.svg"`. It has no action prop; place a shared `Button` beside or below it when the empty state needs a next step.

```tsx
<EmptyState title="Create your first meeting" description="Schedule a meeting and invite an agent." />
```

The rendered image has the fixed alt text `"Empty"`; there is no `alt` prop. Keep the title and description informative, and do not rely on the image alone to communicate the state.

#### DataTable

[`DataTable`](../src/components/data-table.tsx) is a client component based on TanStack Table's core row model. It accepts:

| Prop | Type | Required |
|---|---|---|
| `columns` | `ColumnDef<TData, TValue>[]` | Yes |
| `data` | `TData[]` | Yes |
| `onRowClick` | `(row: TData) => void` | No |

It renders the supplied column headers and cells and shows `"No results."` when its data array is empty. It does not implement sorting or pagination. Its row click callback is optional, but the row has a pointer cursor even without a callback and does not become keyboard-focusable when the callback is used. Keep a real link or button in the row for keyboard users if row navigation is needed.

```tsx
<DataTable
  data={data.items}
  columns={columns}
  onRowClick={(row) => router.push(`/meetings/${row.id}`)}
/>
```

This follows the actual usage in [`MeetingsView`](../src/modules/meetings/ui/views/meetings-view.tsx).

#### DataPagination

[`DataPagination`](../src/components/data-pagination.tsx) accepts `page: number`, `totalPages: number`, and `onPageChange: (page: number) => void`. It renders Previous/Next buttons, disables them at the bounds, and clamps the displayed page through the exported `getClampedPage(page, totalPages)` helper. Its effect also calls `onPageChange` when `page` is below 1 or above a positive `totalPages`. If `totalPages` is zero or negative, it displays `"Page 1 of 1"` and disables both buttons.

```tsx
<DataPagination
  page={filters.page}
  totalPages={data.totalPages}
  onPageChange={(page) => setFilters({ page })}
/>
```

The data table and pagination are separate: the feature owns the query and page state, then passes the current page's rows and total page count to these components.

#### CommandSelect

[`CommandSelect`](../src/components/command-select.tsx) is a button-triggered searchable selection control built from `CommandResponsiveDialog`. Its required props are:

| Prop | Type | Required |
|---|---|---|
| `options` | `Array<{ id: string; value: string; children: ReactNode }>` | Yes |
| `onSelect` | `(value: string) => void` | Yes |
| `value` | `string` | Yes |
| `onSearch` | `(value: string) => void` | No |
| `placeholder` | `string` | No; defaults to `"Select an option"` |
| `isSearchable` | `boolean` | No; declared but currently not read |
| `className` | `string` | No; applied to the trigger button |

Without `onSearch`, cmdk filters options locally. Supplying `onSearch` disables local filtering and forwards search text to the caller; the callback is also cleared with an empty string when the dialog open state changes. The implementation uses `onSearch`, not `isSearchable`, to choose the filtering behavior.

```tsx
<CommandSelect
  options={agents.map((agent) => ({
    id: agent.id,
    value: agent.id,
    children: agent.name,
  }))}
  value={field.value}
  onSelect={field.onChange}
  onSearch={setAgentSearch}
  placeholder="Select an agent"
/>
```

The trigger is a button and the command list uses cmdk's keyboard interaction. The responsive dialog supplies a title and description for its underlying dialog/drawer.

#### GeneratedAvatar

[`GeneratedAvatar`](../src/components/generated-avatar.tsx) creates a DiceBear data-URI and renders it with the shared `Avatar` components. Props are `seed: string`, `variant: "botttsNeutral" | "initials"`, and optional `className`.

- `botttsNeutral` uses DiceBear's Bottts Neutral collection, used by the app for agent avatars.
- `initials` uses DiceBear's initials collection with font weight `500` and font size `42`.
- There is no default variant; callers must select one.

```tsx
<GeneratedAvatar seed={agent.name} variant="botttsNeutral" className="size-8" />
<GeneratedAvatar seed={user.name} variant="initials" className="size-8" />
```

The image alt text is currently the generic `"Avatar"` and the fallback is the seed's first uppercase character. When the avatar represents a person or agent, ensure an accessible name is also present in adjacent text or an explicitly labelled control.

#### ResponsiveDialog

[`ResponsiveDialog`](../src/components/responsive-dialog.tsx) is a controlled wrapper. It requires `title: string`, `description: string`, `children: React.ReactNode`, `open: boolean`, and `onOpenChange: (open: boolean) => void`. It uses `useIsMobile`: at widths below 768px it renders a Vaul `Drawer`; otherwise it renders the shared Radix `Dialog`. The wrapper does not expose a custom class prop.

```tsx
<ResponsiveDialog
  title="New Agent"
  description="Create a new agent"
  open={open}
  onOpenChange={setOpen}
>
  <AgentForm onSuccess={() => setOpen(false)} onCancel={() => setOpen(false)} />
</ResponsiveDialog>
```

This composition follows [`NewAgentDialog`](../src/modules/agents/ui/components/new-agent-dialog.tsx). Provide a visible way to cancel or close the content; `ResponsiveDialog` itself only controls the container and heading.

### LoadingState vs Skeleton

[`Skeleton`](../src/components/ui/skeleton.tsx) is a visual placeholder for an individual block or repeated row. It accepts native `div` props, including `className`, and adds `bg-accent animate-pulse rounded-md`; the shape and dimensions come from caller classes. It has no built-in text, status role, or live announcement.

```tsx
<div role="status" aria-label="Loading transcript" className="space-y-4">
  <Loader2 className="size-5 animate-spin" aria-hidden="true" />
  <Skeleton className="h-20 w-full" />
  <Skeleton className="h-20 w-full" />
</div>
```

This is the pattern used while loading a transcript in [`transcript.tsx`](../src/modules/meetings/ui/components/transcript.tsx). Use `LoadingState` when the entire page is waiting and needs explanatory text; use `Skeleton` when the rest of the page remains visible. Give the containing region accessible loading semantics as in the example.

### ShadCN/Radix and shared UI primitives

The following catalog covers every module in `src/components/ui/`. Compound components in a row are intended to be composed together. The props column records custom additions and defaults; other props are the source primitive/HTML props forwarded by the wrapper.

| Source | Exports and recommended use | Custom props, variants, or defaults | Composition example |
|---|---|---|---|
| [`accordion.tsx`](../src/components/ui/accordion.tsx) | `Accordion`, `AccordionItem`, `AccordionTrigger`, `AccordionContent` for expandable sections. | Radix Accordion props; each item requires its primitive `value`. | `<Accordion type="single" collapsible><AccordionItem value="details"><AccordionTrigger>Details</AccordionTrigger><AccordionContent>More information</AccordionContent></AccordionItem></Accordion>` |
| [`alert-dialog.tsx`](../src/components/ui/alert-dialog.tsx) | `AlertDialog`, `AlertDialogTrigger`, `AlertDialogPortal`, `AlertDialogOverlay`, `AlertDialogContent`, `AlertDialogHeader`, `AlertDialogFooter`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogAction`, `AlertDialogCancel` for an important confirmation. | Primitive props; Action uses default `Button` styles, Cancel uses `Button`'s `outline` variant. | `<AlertDialog><AlertDialogTrigger asChild><Button variant="destructive">Delete</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete item?</AlertDialogTitle><AlertDialogDescription>This cannot be undone.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>` |
| [`alert.tsx`](../src/components/ui/alert.tsx) | `Alert`, `AlertTitle`, `AlertDescription` for inline status or messages. | `Alert` is a `div` with `role="alert"`; `variant` is `"default"` (default) or `"destructive"`. Title/description accept `div` props. | `<Alert variant="destructive"><AlertTitle>Unable to save</AlertTitle><AlertDescription>Check the fields and try again.</AlertDescription></Alert>` |
| [`aspect-ratio.tsx`](../src/components/ui/aspect-ratio.tsx) | `AspectRatio` constrains media or content to a ratio. | Forwards Radix AspectRatio Root props, including `ratio`. | `<AspectRatio ratio={16 / 9}><img src="/preview.png" alt="Preview" className="size-full object-cover" /></AspectRatio>` |
| [`avatar.tsx`](../src/components/ui/avatar.tsx) | `Avatar`, `AvatarImage`, `AvatarFallback` for an image with a fallback. | Forwards Radix Avatar props; root defaults to `size-8`, circular, clipped layout. | `<Avatar><AvatarImage src={user.image ?? undefined} alt={user.name} /><AvatarFallback>{user.name[0]}</AvatarFallback></Avatar>` |
| [`badge.tsx`](../src/components/ui/badge.tsx) | `Badge`, `badgeVariants` for compact status/category labels. | `variant`: `default` (default), `secondary`, `destructive`, `outline`; `asChild` defaults `false`. | `<Badge variant="outline">Completed</Badge>` |
| [`button.tsx`](../src/components/ui/button.tsx) | `Button`, `buttonVariants` for actions and navigation triggers. | `variant`: `default` (default), `destructive`, `outline`, `secondary`, `ghost`, `link`; `size`: `default` (default), `sm`, `lg`, `icon`; `asChild=false`. | `<Button variant="outline" size="sm" type="button">Cancel</Button>` |
| [`breadcrumb.tsx`](../src/components/ui/breadcrumb.tsx) | `Breadcrumb`, `BreadcrumbList`, `BreadcrumbItem`, `BreadcrumbLink`, `BreadcrumbPage`, `BreadcrumbSeparator`, `BreadcrumbEllipsis`. | `Breadcrumb` sets `aria-label="breadcrumb"`; Link accepts anchor props and `asChild=false`; Page sets `aria-current="page"`; Separator and Ellipsis are presentation-only. | `<Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbLink href="/meetings">Meetings</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Details</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>` |
| [`calendar.tsx`](../src/components/ui/calendar.tsx) | `Calendar`, `CalendarDayButton` for a date picker. | Calendar forwards DayPicker props; `showOutsideDays=true`, `captionLayout="label"`, `buttonVariant="ghost"`. | `<Calendar mode="single" selected={date} onSelect={setDate} />` |
| [`card.tsx`](../src/components/ui/card.tsx) | `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter` for grouped content. | Each wrapper accepts native `div` props and a mergeable `className`; no extra variant prop. | `<Card><CardHeader><CardTitle>Meeting</CardTitle><CardDescription>Details</CardDescription></CardHeader><CardContent>Content</CardContent><CardFooter>Actions</CardFooter></Card>` |
| [`carousel.tsx`](../src/components/ui/carousel.tsx) | `Carousel`, `CarouselContent`, `CarouselItem`, `CarouselPrevious`, `CarouselNext`; also exports the `CarouselApi` type. | Root adds `opts`, `plugins`, `orientation` (`"horizontal"` default or `"vertical"`), and `setApi`; Previous/Next accept Button props and default to `variant="outline"`, `size="icon"`. | `<Carousel><CarouselContent><CarouselItem>Slide</CarouselItem></CarouselContent><CarouselPrevious /><CarouselNext /></Carousel>` |
| [`chart.tsx`](../src/components/ui/chart.tsx) | `ChartContainer`, `ChartTooltip`, `ChartTooltipContent`, `ChartLegend`, `ChartLegendContent`, `ChartStyle`; also exports `ChartConfig`. | Container requires `config` and ResponsiveContainer-compatible `children`; `ChartStyle` takes `{ id: string; config: ChartConfig }`; tooltip content adds `hideLabel=false`, `hideIndicator=false`, `indicator="dot"` (`"line" \| "dot" \| "dashed"`), `nameKey`, `labelKey`; legend content adds `hideIcon=false`, `nameKey`, `verticalAlign="bottom"`. `ChartTooltip` and `ChartLegend` are Recharts exports. | `<ChartContainer config={config}><BarChart data={data}><Bar dataKey="value" fill="var(--color-value)" /><ChartTooltip content={<ChartTooltipContent />} /><ChartLegend content={<ChartLegendContent />} /></BarChart></ChartContainer>` |
| [`checkbox.tsx`](../src/components/ui/checkbox.tsx) | `Checkbox` for a binary choice. | Forwards Radix Checkbox Root props; use its `checked`/`onCheckedChange` and disabled props. | `<Checkbox id="updates" checked={enabled} onCheckedChange={(checked) => setEnabled(checked === true)} />` |
| [`collapsible.tsx`](../src/components/ui/collapsible.tsx) | `Collapsible`, `CollapsibleTrigger`, `CollapsibleContent` for a locally expandable region. | Forwards Radix Collapsible props. | `<Collapsible><CollapsibleTrigger>Show details</CollapsibleTrigger><CollapsibleContent>Additional details</CollapsibleContent></Collapsible>` |
| [`command.tsx`](../src/components/ui/command.tsx) | `Command`, `CommandDialog`, `CommandResponsiveDialog`, `CommandInput`, `CommandList`, `CommandEmpty`, `CommandGroup`, `CommandItem`, `CommandShortcut`, `CommandSeparator`. | Dialog variants default title to `"Command Palette"` and description to `"Search for a command to run..."`; responsive variant has `shouldFilter=true` and `showCloseButton=true`. | `<Command><CommandInput placeholder="Search..." /><CommandList><CommandEmpty>No results</CommandEmpty><CommandGroup heading="Actions"><CommandItem>Open meeting</CommandItem></CommandGroup></CommandList></Command>` |
| [`context-menu.tsx`](../src/components/ui/context-menu.tsx) | `ContextMenu`, `ContextMenuTrigger`, `ContextMenuContent`, `ContextMenuItem`, `ContextMenuCheckboxItem`, `ContextMenuRadioItem`, `ContextMenuRadioGroup`, `ContextMenuGroup`, `ContextMenuLabel`, `ContextMenuSeparator`, `ContextMenuShortcut`, `ContextMenuPortal`, `ContextMenuSub`, `ContextMenuSubTrigger`, `ContextMenuSubContent`. | Item `variant` defaults to `"default"` and supports `"destructive"`; Item, Label, and SubTrigger accept optional `inset`. Other props follow Radix Context Menu. | `<ContextMenu><ContextMenuTrigger>Right-click</ContextMenuTrigger><ContextMenuContent><ContextMenuItem>Open</ContextMenuItem><ContextMenuSeparator /><ContextMenuItem variant="destructive">Delete</ContextMenuItem></ContextMenuContent></ContextMenu>` |
| [`dialog.tsx`](../src/components/ui/dialog.tsx) | `Dialog`, `DialogTrigger`, `DialogPortal`, `DialogClose`, `DialogOverlay`, `DialogContent`, `DialogHeader`, `DialogFooter`, `DialogTitle`, `DialogDescription`. | `DialogContent` adds `showCloseButton=true`; set a title and description for the Radix dialog. Header/Footer accept `div` props. | `<Dialog><DialogTrigger asChild><Button>Open</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Edit agent</DialogTitle><DialogDescription>Update the agent details.</DialogDescription></DialogHeader><AgentForm /></DialogContent></Dialog>` |
| [`drawer.tsx`](../src/components/ui/drawer.tsx) | `Drawer`, `DrawerTrigger`, `DrawerPortal`, `DrawerClose`, `DrawerOverlay`, `DrawerContent`, `DrawerHeader`, `DrawerFooter`, `DrawerTitle`, `DrawerDescription` for Vaul drawers. | Props follow Vaul's Root/Content/etc. `DrawerContent` adds styles for the primitive's top, bottom, left, or right direction. | `<Drawer open={open} onOpenChange={setOpen}><DrawerContent><DrawerHeader><DrawerTitle>Filters</DrawerTitle><DrawerDescription>Choose meeting filters.</DrawerDescription></DrawerHeader><MeetingFilters /></DrawerContent></Drawer>` |
| [`dropdown-menu.tsx`](../src/components/ui/dropdown-menu.tsx) | `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuPortal`, `DropdownMenuGroup`, `DropdownMenuLabel`, `DropdownMenuItem`, `DropdownMenuCheckboxItem`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`, `DropdownMenuSeparator`, `DropdownMenuShortcut`, `DropdownMenuSub`, `DropdownMenuSubTrigger`, `DropdownMenuSubContent`. | Content `sideOffset=4`; Item `variant="default"` or `"destructive"` and optional `inset`; Label and SubTrigger also accept `inset`. | `<DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline">Options</Button></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem>Edit</DropdownMenuItem><DropdownMenuItem variant="destructive">Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>` |
| [`form.tsx`](../src/components/ui/form.tsx) | `Form`, `FormField`, `FormItem`, `FormLabel`, `FormControl`, `FormDescription`, `FormMessage`, `useFormField` integrate React Hook Form with labels, control IDs, descriptions and errors. | `Form` is `FormProvider`; `FormField` takes `ControllerProps<TFieldValues, TName>`; the rest forward the corresponding HTML/Radix/Slot props. `FormControl` connects `aria-describedby` and `aria-invalid`; `FormMessage` renders the field error or its children. | `<Form {...form}><form onSubmit={form.handleSubmit(onSubmit)}><FormField name="name" control={form.control} render={({ field }) => <FormItem><FormLabel>Name</FormLabel><FormControl><Input {...field} /></FormControl><FormDescription>Shown in the meeting list.</FormDescription><FormMessage /></FormItem>} /></form></Form>` |
| [`hover-card.tsx`](../src/components/ui/hover-card.tsx) | `HoverCard`, `HoverCardTrigger`, `HoverCardContent` for supplementary preview content. | Content `align="center"` and `sideOffset=4`; other props follow Radix HoverCard. | `<HoverCard><HoverCardTrigger asChild><Button variant="link">Agent details</Button></HoverCardTrigger><HoverCardContent>Agent preview</HoverCardContent></HoverCard>` |
| [`input-otp.tsx`](../src/components/ui/input-otp.tsx) | `InputOTP`, `InputOTPGroup`, `InputOTPSlot`, `InputOTPSeparator`. | InputOTP adds `containerClassName`; InputOTPSlot requires `index: number`; separator has `role="separator"`. Other input props follow `input-otp`. | `<InputOTP maxLength={6} value={code} onChange={setCode}><InputOTPGroup>{Array.from({ length: 6 }, (_, index) => <InputOTPSlot key={index} index={index} />)}</InputOTPGroup></InputOTP>` |
| [`input.tsx`](../src/components/ui/input.tsx) | `Input` for single-line native input fields. | Forwards `React.ComponentProps<"input">`; defaults to the native input type when `type` is omitted. | `<Input id="meeting-name" name="name" placeholder="Meeting name" />` |
| [`label.tsx`](../src/components/ui/label.tsx) | `Label` for an accessible form label. | Forwards Radix Label Root props. | `<Label htmlFor="meeting-name">Meeting name</Label>` |
| [`menubar.tsx`](../src/components/ui/menubar.tsx) | `Menubar`, `MenubarMenu`, `MenubarTrigger`, `MenubarContent`, `MenubarItem`, `MenubarGroup`, `MenubarPortal`, `MenubarRadioGroup`, `MenubarRadioItem`, `MenubarCheckboxItem`, `MenubarLabel`, `MenubarSeparator`, `MenubarShortcut`, `MenubarSub`, `MenubarSubTrigger`, `MenubarSubContent`. | Content defaults `align="start"`, `alignOffset=-4`, `sideOffset=8`; Item uses `variant="default"` or `"destructive"` and optional `inset`; Label/SubTrigger accept `inset`. | `<Menubar><MenubarMenu><MenubarTrigger>File</MenubarTrigger><MenubarContent><MenubarItem>New meeting</MenubarItem><MenubarSeparator /><MenubarItem variant="destructive">Close</MenubarItem></MenubarContent></MenubarMenu></Menubar>` |
| [`navigation-menu.tsx`](../src/components/ui/navigation-menu.tsx) | `NavigationMenu`, `NavigationMenuList`, `NavigationMenuItem`, `NavigationMenuTrigger`, `NavigationMenuContent`, `NavigationMenuViewport`, `NavigationMenuLink`, `NavigationMenuIndicator`, `navigationMenuTriggerStyle`. | Root adds `viewport=true`; set false to omit its viewport. The trigger style helper returns the shared trigger class recipe. | `<NavigationMenu><NavigationMenuList><NavigationMenuItem><NavigationMenuTrigger>Product</NavigationMenuTrigger><NavigationMenuContent><NavigationMenuLink href="/meetings">Meetings</NavigationMenuLink></NavigationMenuContent></NavigationMenuItem></NavigationMenuList></NavigationMenu>` |
| [`pagination.tsx`](../src/components/ui/pagination.tsx) | `Pagination`, `PaginationContent`, `PaginationItem`, `PaginationLink`, `PaginationPrevious`, `PaginationNext`, `PaginationEllipsis` for link-based pagination. | Pagination sets `role="navigation"` and `aria-label="pagination"`; Link accepts `isActive`, anchor props and Button `size` (default `"icon"`). Previous/Next set accessible labels and use default button size; Ellipsis is hidden from assistive technology. | `<Pagination><PaginationContent><PaginationItem><PaginationPrevious href="?page=1" /></PaginationItem><PaginationItem><PaginationLink href="?page=2" isActive>2</PaginationLink></PaginationItem><PaginationItem><PaginationNext href="?page=3" /></PaginationItem></PaginationContent></Pagination>` |
| [`popover.tsx`](../src/components/ui/popover.tsx) | `Popover`, `PopoverTrigger`, `PopoverContent`, `PopoverAnchor` for anchored, interactive content. | Content `align="center"` and `sideOffset=4`; other props follow Radix Popover. | `<Popover><PopoverTrigger asChild><Button variant="outline">Filters</Button></PopoverTrigger><PopoverContent>Filter controls</PopoverContent></Popover>` |
| [`progress.tsx`](../src/components/ui/progress.tsx) | `Progress` for a determinate progress indicator. | Forwards Radix Progress Root props including `value`; the track is styled at `h-2`. | `<Progress value={65} aria-label="Upload progress" />` |
| [`radio-group.tsx`](../src/components/ui/radio-group.tsx) | `RadioGroup`, `RadioGroupItem` for one choice from a set. | Forwards Radix props; group defaults to a grid with `gap-3`. | `<RadioGroup value={choice} onValueChange={setChoice}><div><RadioGroupItem value="video" id="video" /><Label htmlFor="video">Video</Label></div></RadioGroup>` |
| [`resizable.tsx`](../src/components/ui/resizable.tsx) | `ResizablePanelGroup`, `ResizablePanel`, `ResizableHandle` for user-resizable panes. | Panel/group props follow `react-resizable-panels`; Handle adds optional `withHandle`. | `<ResizablePanelGroup direction="horizontal"><ResizablePanel defaultSize={50}>List</ResizablePanel><ResizableHandle withHandle /><ResizablePanel>Details</ResizablePanel></ResizablePanelGroup>` |
| [`scroll-area.tsx`](../src/components/ui/scroll-area.tsx) | `ScrollArea`, `ScrollBar` for a styled, bounded scroll region. | ScrollBar `orientation` defaults to `"vertical"`; ScrollArea renders its own scrollbar and corner. | `<ScrollArea className="h-64"><div className="p-4">Scrollable content</div></ScrollArea>` |
| [`select.tsx`](../src/components/ui/select.tsx) | `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectGroup`, `SelectLabel`, `SelectItem`, `SelectSeparator`, `SelectScrollUpButton`, `SelectScrollDownButton`. | Trigger `size="default"` or `"sm"`; Content `position="popper"` by default. Root/value and other props follow Radix Select. | `<Select value={value} onValueChange={setValue}><SelectTrigger><SelectValue placeholder="Choose a status" /></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem></SelectContent></Select>` |
| [`separator.tsx`](../src/components/ui/separator.tsx) | `Separator` for a visual or semantic divider. | `orientation="horizontal"` and `decorative=true` by default; forwards Radix Separator props. | `<Separator className="my-4" />` |
| [`sheet.tsx`](../src/components/ui/sheet.tsx) | `Sheet`, `SheetTrigger`, `SheetClose`, `SheetPortal`, `SheetOverlay`, `SheetContent`, `SheetHeader`, `SheetFooter`, `SheetTitle`, `SheetDescription`; a Radix Dialog-based side panel. | `SheetContent` adds `side="right"` by default; supported sides are `"top"`, `"right"`, `"bottom"`, `"left"`. | `<Sheet><SheetTrigger asChild><Button>Open filters</Button></SheetTrigger><SheetContent side="right"><SheetHeader><SheetTitle>Filters</SheetTitle><SheetDescription>Choose a status.</SheetDescription></SheetHeader></SheetContent></Sheet>` |
| [`sidebar.tsx`](../src/components/ui/sidebar.tsx) | `SidebarProvider`, `Sidebar`, `SidebarTrigger`, `SidebarRail`, `SidebarInset`, `SidebarHeader`, `SidebarFooter`, `SidebarContent`, `SidebarGroup`, `SidebarGroupLabel`, `SidebarGroupAction`, `SidebarGroupContent`, `SidebarInput`, `SidebarSeparator`, `SidebarMenu`, `SidebarMenuItem`, `SidebarMenuButton`, `SidebarMenuAction`, `SidebarMenuBadge`, `SidebarMenuSkeleton`, `SidebarMenuSub`, `SidebarMenuSubItem`, `SidebarMenuSubButton`, `useSidebar`. | Provider `defaultOpen=true`, optionally controlled with `open`/`onOpenChange`; Sidebar defaults `side="left"`, `variant="sidebar"`, `collapsible="offcanvas"`; MenuButton defaults to `variant="default"`, `size="default"`, `isActive=false`, `asChild=false`; MenuSubButton defaults `size="md"`, `isActive=false`; MenuAction `showOnHover=false`; MenuSkeleton `showIcon=false`. GroupLabel and GroupAction support `asChild=false`. | `<SidebarProvider><Sidebar><SidebarHeader>Integra.AI</SidebarHeader><SidebarContent><SidebarGroup><SidebarMenu><SidebarMenuItem><SidebarMenuButton asChild><a href="/meetings">Meetings</a></SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarGroup></SidebarContent></Sidebar><SidebarInset>Page content</SidebarInset></SidebarProvider>` |
| [`skeleton.tsx`](../src/components/ui/skeleton.tsx) | `Skeleton` for arbitrary loading placeholders; see the comparison above. | Native `div` props; caller controls shape with classes. | `<Skeleton className="h-4 w-40" />` |
| [`slider.tsx`](../src/components/ui/slider.tsx) | `Slider` for a numeric range/value input. | Radix Slider props; `min=0`, `max=100`; absent both `value` and `defaultValue`, the wrapper renders two thumbs. Set an array value explicitly to control thumb positions and count. | `<Slider value={range} onValueChange={setRange} min={0} max={100} aria-label="Price range" />` |
| [`sonner.tsx`](../src/components/ui/sonner.tsx) | `Toaster` provides the app's toast host, using Sonner `ToasterProps`. | Reads `theme` from `next-themes`, defaulting to `"system"`; caller props are forwarded. The root layout renders it once. | `<Toaster position="top-right" />` |
| [`switch.tsx`](../src/components/ui/switch.tsx) | `Switch` for an on/off setting. | Forwards Radix Switch Root props including `checked`/`onCheckedChange`. | `<Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Enable notifications" />` |
| [`table.tsx`](../src/components/ui/table.tsx) | `Table`, `TableHeader`, `TableBody`, `TableFooter`, `TableHead`, `TableRow`, `TableCell`, `TableCaption` native table wrappers. | Each accepts props for its matching HTML element. Table wraps the native table in `overflow-x-auto`; `TableHead`/`TableCell` use `whitespace-nowrap`. | `<Table><TableCaption>Recent meetings</TableCaption><TableHeader><TableRow><TableHead>Name</TableHead></TableRow></TableHeader><TableBody><TableRow><TableCell>Weekly sync</TableCell></TableRow></TableBody></Table>` |
| [`tabs.tsx`](../src/components/ui/tabs.tsx) | `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` for switching related panels. | Forwards Radix Tabs props; root is a flex column. Provide `defaultValue` or controlled `value`. | `<Tabs defaultValue="details"><TabsList><TabsTrigger value="details">Details</TabsTrigger><TabsTrigger value="transcript">Transcript</TabsTrigger></TabsList><TabsContent value="details">Meeting details</TabsContent><TabsContent value="transcript">Transcript</TabsContent></Tabs>` |
| [`textarea.tsx`](../src/components/ui/textarea.tsx) | `Textarea` for multiline native input. | Forwards `React.ComponentProps<"textarea">`; has `min-h-16`, `w-full`, and `field-sizing-content` defaults. | `<Textarea name="instructions" rows={6} placeholder="Describe the agent's role" />` |
| [`toggle-group.tsx`](../src/components/ui/toggle-group.tsx) | `ToggleGroup`, `ToggleGroupItem` for a related set of toggle buttons. | Both accept the shared Toggle `variant` (`"default" \| "outline"`) and `size` (`"default" \| "sm" \| "lg"`); group values follow Radix single/multiple group props. | `<ToggleGroup type="single" value={view} onValueChange={setView} variant="outline"><ToggleGroupItem value="list">List</ToggleGroupItem><ToggleGroupItem value="grid">Grid</ToggleGroupItem></ToggleGroup>` |
| [`toggle.tsx`](../src/components/ui/toggle.tsx) | `Toggle`, `toggleVariants` for one pressed/unpressed control. | `variant="default"` or `"outline"`; `size="default"` (default), `"sm"`, or `"lg"`; props follow Radix Toggle Root. | `<Toggle pressed={pinned} onPressedChange={setPinned} aria-label="Pin meeting">Pin</Toggle>` |
| [`tooltip.tsx`](../src/components/ui/tooltip.tsx) | `TooltipProvider`, `Tooltip`, `TooltipTrigger`, `TooltipContent` for short supplemental hints. | Provider defaults `delayDuration=0`; Tooltip creates its own provider; Content `sideOffset=0`. | `<Tooltip><TooltipTrigger asChild><Button variant="outline">Help</Button></TooltipTrigger><TooltipContent>Help text</TooltipContent></Tooltip>` |

Additional exported API details:

- `CalendarDayButton` forwards `react-day-picker`'s `DayButton` props, including `day` and `modifiers`.
- `ChartConfig` maps series keys to an optional `label`, `icon`, and either a `color` or light/dark `theme` map.
- `useFormField()` returns the field name/state, item ID, and IDs for the form control, description, and message.
- `useSidebar()` returns `state`, `open`/`setOpen`, `openMobile`/`setOpenMobile`, `isMobile`, and `toggleSidebar`.
- `buttonVariants`, `badgeVariants`, `toggleVariants`, and `navigationMenuTriggerStyle` are class/style helpers, not rendered components. `CarouselApi` and `ChartConfig` are exported types.

### Common UI Patterns

#### Consistent dialogs

Prefer `ResponsiveDialog` for feature dialogs that should become a drawer on mobile. Keep the caller's `open` state controlled and close it on success or cancel, as in [`new-meeting-dialog.tsx`](../src/modules/meetings/ui/components/new-meeting-dialog.tsx). For a destructive decision without a form, use `AlertDialog` and its `AlertDialogAction`/`AlertDialogCancel` rather than a generic dialog.

#### Forms and validation

The established feature form pattern uses React Hook Form, `zodResolver`, a module schema, and the shared Form wrappers. [`MeetingForm`](../src/modules/meetings/ui/components/meeting-form.tsx) and [`AgentForm`](../src/modules/agents/ui/components/agent-form.tsx) use this structure:

```tsx
const form = useForm<z.infer<typeof meetingsInsertSchema>>({
  resolver: zodResolver(meetingsInsertSchema),
  defaultValues: {
    name: initialValues?.name ?? "",
    agentId: initialValues?.agentId ?? "",
  },
});

return (
  <Form {...form}>
    <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
      <FormField
        name="name"
        control={form.control}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Name</FormLabel>
            <FormControl>
              <Input {...field} placeholder="Enter meeting name" />
            </FormControl>
            <FormDescription>Shown in your meeting list.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      <Button type="submit">Create</Button>
    </form>
  </Form>
);
```

Use a real `Label`/`FormLabel` for each control, keep validation in the schema, and show mutation errors through the existing notification/error pattern. In the shared Form wrapper, `FormControl` assigns an ID and `aria-describedby`; `FormMessage` supplies an error message when the field has one.

#### Data tables and pagination

Use TanStack `ColumnDef` values for the `DataTable` columns and manage server/query pagination in the feature. This mirrors [`MeetingsView`](../src/modules/meetings/ui/views/meetings-view.tsx):

```tsx
<DataTable
  data={data.items}
  columns={columns}
  onRowClick={(row) => router.push(`/meetings/${row.id}`)}
/>
<DataPagination
  page={filters.page}
  totalPages={data.totalPages}
  onPageChange={(page) => setFilters({ page })}
/>
```

The table supports only core row rendering; sorting, filtering, and server pagination remain the feature's responsibility. Provide keyboard-operable links/buttons in cells rather than making a clickable `<tr>` the only navigation method.

#### Loading, empty, and error states

Use `LoadingState` and `ErrorState` for page-level states, `Skeleton` for a loading subsection, and `EmptyState` only after a successful result contains no records. The meetings view exports separate loading and error components; the completed/active/processing meeting views also use `EmptyState` for states with explanatory copy. Avoid displaying an empty state while a request is still pending or failed.

#### Responsive layouts

Start with a single-column mobile layout, then add `sm:`, `md:`, or `lg:` changes as width allows. Existing examples use `grid-cols-1 sm:grid-cols-2` in [`AgentForm`](../src/modules/agents/ui/components/agent-form.tsx), `px-4 md:px-8` in list/detail views, and full-width buttons that become `lg:w-auto` in meeting states. The dashboard sidebar uses a Sheet on mobile and a collapsible fixed sidebar from `md` upward.

## Responsive Design Guidelines

- Build the base layout for narrow screens first; add columns, wider gutters, or horizontal action rows with responsive variants.
- Reuse `ResponsiveDialog` for modal content that needs the existing mobile Drawer treatment. Use `Sheet`/`Sidebar` when the UI is a side panel or navigation, not a centered dialog.
- Form controls (`Input`, `Textarea`, and `SelectTrigger`) should remain usable at the available width. Use `w-full`, allow long labels/content to wrap, and stack action buttons on narrow screens.
- `Table` provides an `overflow-x-auto` container. Keep it around table content and avoid making the whole page wider to accommodate columns. For especially dense tables, shorten or hide nonessential content at narrow widths rather than relying on page-level horizontal scrolling.
- `DataTable` adds a bordered, rounded container; `Table` supplies the horizontal scroll wrapper. Avoid adding another unnecessary overflow wrapper around both.
- The shared `Sidebar` changes to a mobile Sheet below 768px. Check both the mobile open state and desktop collapsed/expanded states when changing navigation.
- Test at narrow phone widths and a wide desktop viewport. Avoid fixed widths that exceed the viewport; use `min-w-0`, wrapping, truncation with an accessible full label, and max-width constraints where appropriate.

## Accessibility Guidelines

- **Use semantic controls.** Use native buttons/links and the shared `Button`, `Input`, `Textarea`, `Label`, `Table`, and `Pagination` wrappers rather than clickable generic containers.
- **Label fields.** Pair each input/select with a visible `Label` or `FormLabel`, keep `htmlFor`/IDs connected, and add `FormDescription` for guidance. The Form wrappers connect descriptions and validation messages to the field.
- **Keep errors and status perceivable.** Include meaningful text, not just color or an icon. `Alert` already has `role="alert"`; `LoadingState`, `ErrorState`, and `Skeleton` do not add live-region roles themselves. Add `role="status"`/`aria-live` or `role="alert"` at the appropriate call site for dynamic announcements.
- **Preserve focus visibility.** Shared controls include focus-visible rings. Do not remove outlines without replacing them with an equally visible keyboard focus style.
- **Use primitive keyboard behavior.** Radix-backed dialogs, menus, tabs, select, checkbox, switch, and other controls provide their primitive interaction behavior. Keep the trigger, label, title, and description components in the composition so assistive technology can identify the control. Do not implement a parallel key handler unless the component requires it.
- **Carousel and sidebar controls.** The carousel handles left/right arrow keys and gives its region/slides carousel descriptions; its previous/next buttons include screen-reader labels. `SidebarProvider` supports Ctrl+B or Command+B, and `SidebarTrigger` has an `sr-only` name.
- **Dialogs and drawers.** Use the provided Dialog/Drawer/AlertDialog roots and title/description parts. They build on Radix Dialog or Vaul primitives for modal focus and dismissal behavior. Retain the close affordance and test Escape, outside dismissal where enabled, focus entry, and focus return.
- **Names for icon-only controls.** `Button` does not generate an accessible name. Provide visible text or `aria-label`; the built-in dialog close button has an `sr-only` `"Close"` label.
- **Tables and row actions.** Keep real table headers/captions where appropriate. `DataTable`'s optional `onRowClick` does not add keyboard focus or keyboard activation to its rows; include an explicit link/button for row navigation.
- **Images and avatars.** `GeneratedAvatar` always uses generic alt text `"Avatar"`; pair it with the person's name or provide an accessible name on the containing control. `EmptyState`'s image alt is fixed as `"Empty"`; its title/description should carry the actual message.
- **Tooltips are supplemental.** Do not put required instructions or a control's only accessible name in a hover-only tooltip.
- **Check contrast and reduced motion.** Use the semantic foreground/background tokens and ensure motion (including `animate-spin`/`animate-pulse`) is not the only signal. Respect user motion preferences when adding new animation behavior.

## Do's and Don'ts

### Do

- Reuse shared components before building a new loader, error message, empty view, avatar, form control, table, or dialog.
- Use semantic theme utilities and the existing component variants; use `cn` for class merging in a shared wrapper.
- Keep schemas, query state, and feature behavior in the owning module while composing the shared presentation primitives.
- Give dialogs descriptive titles/descriptions and forms labels, validation feedback, and explicit cancel/submit button types.
- Keep responsive behavior mobile-first and verify keyboard behavior and focus states.
- Add a new shared component only when it has a clear reusable purpose; document its props and defaults and use it in the relevant feature.

### Don't

- Duplicate `LoadingState`, `EmptyState`, dialogs, buttons, or form wrappers with slightly different styles.
- Treat `Skeleton` as a complete loading announcement, or show `EmptyState` for a failed/pending request.
- Assume a prop is implemented because it appears in a TypeScript interface. For example, `CommandSelect.isSearchable` is declared but currently unused; inspect the source and use `onSearch` for remote search.
- Rely only on `DataTable` row clicks for navigation or only on a spinner/color to communicate state.
- Hard-code colors, shadows, or radii where a semantic token or established utility is available.
- Assume the dark token set means a complete theme switcher is implemented; the current root layout does not mount a theme provider or toggle.

## Developer Checklist

- [ ] Inspect nearby module code and search for an existing shared component before creating a new one.
- [ ] Use semantic tokens and existing button/control variants; avoid introducing ad hoc color and radius values.
- [ ] Type component props explicitly and preserve the source primitive's types when wrapping it.
- [ ] For forms, use the module schema, React Hook Form resolver, shared `Form*` components, labels, descriptions, and error messages.
- [ ] For dialogs, use `ResponsiveDialog` when the content should become a mobile Drawer; include title, description, cancel/close, and submit actions.
- [ ] Render loading, error, and empty states only in the matching request state; use Skeleton for partial-content loading.
- [ ] Make controls keyboard-operable with visible focus and accessible names; do not rely on clickable table rows alone.
- [ ] Check responsive layouts at narrow and wide widths, including tables, forms, dialog/drawer, and navigation.
- [ ] Confirm local Markdown/source links and run `git diff --check` for documentation changes.
