'use client'

import { useMemo, useState } from 'react'
import { Check, ChevronsUpDown, PackageSearch } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export type ComboboxProduct = {
  id: string
  name?: string
  price?: number
  image?: string
  category?: string
  stock?: number
}

interface ProductComboboxProps {
  products: ComboboxProduct[]
  value: string
  onChange: (productId: string) => void
  currencySymbol?: string
  disabled?: boolean
  placeholder?: string
  className?: string
  /** Matches the compact 28px controls used across the order editor. */
  size?: 'sm' | 'md'
}

/**
 * Type-ahead product picker.
 *
 * Filtering runs against the already-loaded admin product list rather than a
 * network call, so results appear on each keystroke with no request latency.
 */
export function ProductCombobox({
  products,
  value,
  onChange,
  currencySymbol = '৳',
  disabled = false,
  placeholder = 'Search products…',
  className,
  size = 'sm',
}: ProductComboboxProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const selected = useMemo(
    () => products.find((p) => p.id === value),
    [products, value],
  )

  // cmdk's built-in filter only sees the item's text value, so matching is done
  // here to cover name + category together.
  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return products
    return products.filter((p) => {
      const name = (p.name || '').toLowerCase()
      const category = (p.category || '').toLowerCase()
      return name.includes(q) || category.includes(q)
    })
  }, [products, query])

  const triggerHeight = size === 'sm' ? 'h-9' : 'h-10'

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery('')
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            triggerHeight,
            'w-full justify-between gap-1 bg-white px-2.5 text-sm font-normal',
            !selected && 'text-slate-400',
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {/* Plain <img>: product images can be arbitrary remote URLs and this
                project configures no next/image remotePatterns. */}
            {selected?.image ? (
              <img
                src={selected.image}
                alt=""
                className="h-[18px] w-[18px] shrink-0 rounded object-cover"
              />
            ) : null}
            <span className="truncate">
              {selected ? selected.name || selected.id : placeholder}
            </span>
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className="w-[min(380px,calc(100vw-2rem))] p-0"
      >
        <Command shouldFilter={false}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={placeholder}
            className="text-sm"
          />
          <CommandList>
            <CommandEmpty>
              <div className="flex flex-col items-center gap-1 py-2 text-slate-500">
                <PackageSearch className="h-5 w-5 opacity-40" />
                <span className="text-sm">No products match “{query}”</span>
              </div>
            </CommandEmpty>
            <CommandGroup>
              {results.map((product) => {
                const isSelected = product.id === value
                const outOfStock =
                  product.stock !== undefined && product.stock <= 0
                return (
                  <CommandItem
                    key={product.id}
                    value={product.id}
                    onSelect={() => {
                      onChange(product.id)
                      setOpen(false)
                      setQuery('')
                    }}
                    className="gap-2 py-1.5"
                  >
                    {product.image ? (
                      <img
                        src={product.image}
                        alt=""
                        className="h-7 w-7 shrink-0 rounded-md object-cover"
                      />
                    ) : (
                      <span className="h-7 w-7 shrink-0 rounded-md bg-slate-100" />
                    )}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium text-slate-900">
                        {product.name || product.id}
                      </span>
                      <span className="truncate text-xs text-slate-500">
                        {product.category ? `${product.category} · ` : ''}
                        {currencySymbol}
                        {Math.round(product.price ?? 0).toLocaleString()}
                        {product.stock !== undefined
                          ? ` · ${outOfStock ? 'Out of stock' : `${product.stock} in stock`}`
                          : ''}
                      </span>
                    </span>
                    {isSelected ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : null}
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
