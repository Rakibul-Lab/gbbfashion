'use client'

import { useState } from 'react'
import { useShopNavigation } from '@/hooks/use-shop-navigation'
import { useStoreCommerce } from '@/hooks/use-store-commerce'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Instagram, Facebook, Send, ArrowUpRight } from 'lucide-react'
import { motion } from 'framer-motion'

function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .56.04.82.12V9.01a6.27 6.27 0 0 0-.82-.05A6.34 6.34 0 0 0 3.15 15.3a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.77a8.18 8.18 0 0 0 4.76 1.52V6.84a4.85 4.85 0 0 1-1-.15z" />
    </svg>
  )
}

export function Footer() {
  const { goToShop, goHome } = useShopNavigation()
  const { facebookUrl, instagramUrl, tiktokUrl, developerCredit } = useStoreCommerce()
  const [email, setEmail] = useState('')
  const [subscribed, setSubscribed] = useState(false)

  const handleCategoryClick = (category: string) => {
    goToShop({ category })
  }

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault()
    if (email.trim()) {
      setSubscribed(true)
      setEmail('')
      setTimeout(() => setSubscribed(false), 3000)
    }
  }

  return (
    <footer className="relative mt-auto overflow-hidden bg-[#0c0c0e] text-zinc-300 border-t border-white/10">
      {/* Main Footer Content */}
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-10">
          {/* Column 1: Brand Info */}
          <div className="lg:col-span-4 space-y-5">
            <button
              type="button"
              onClick={goHome}
              className="group inline-flex flex-col items-start text-left cursor-pointer"
            >
              <span className="text-3xl tracking-tight">
                <span className="font-extrabold text-[#fafaf9] tracking-wide">GBB</span>{' '}
                <span className="font-light text-zinc-400 italic">Fashion</span>
              </span>
              <span className="mt-1.5 h-[1px] w-10 bg-white/40 group-hover:w-24 group-hover:bg-white transition-all duration-300" />
            </button>

            <p className="text-sm text-zinc-400 leading-relaxed max-w-xs">
              Premium leather bags, shoes, and accessories crafted with care. Elevate your everyday style with our curated collection of Bangladeshi fashion essentials.
            </p>

            {(instagramUrl || facebookUrl || tiktokUrl) && (
              <div className="flex items-center gap-3 pt-1">
                {instagramUrl ? (
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-10 h-10 rounded-full bg-white/[0.04] border border-white/15 flex items-center justify-center text-zinc-300 hover:bg-[#fafaf9] hover:text-[#0c0c0e] hover:border-[#fafaf9] transition-all duration-300"
                    aria-label="Instagram"
                  >
                    <Instagram className="h-4 w-4" />
                  </a>
                ) : null}
                {facebookUrl ? (
                  <a
                    href={facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-10 h-10 rounded-full bg-white/[0.04] border border-white/15 flex items-center justify-center text-zinc-300 hover:bg-[#fafaf9] hover:text-[#0c0c0e] hover:border-[#fafaf9] transition-all duration-300"
                    aria-label="Facebook"
                  >
                    <Facebook className="h-4 w-4" />
                  </a>
                ) : null}
                {tiktokUrl ? (
                  <a
                    href={tiktokUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-10 h-10 rounded-full bg-white/[0.04] border border-white/15 flex items-center justify-center text-zinc-300 hover:bg-[#fafaf9] hover:text-[#0c0c0e] hover:border-[#fafaf9] transition-all duration-300"
                    aria-label="TikTok"
                  >
                    <TikTokIcon className="h-4 w-4" />
                  </a>
                ) : null}
              </div>
            )}
          </div>

          {/* Column 2: Quick Links */}
          <div className="lg:col-span-2">
            <h3 className="text-[11px] font-bold text-[#fafaf9] uppercase tracking-[0.22em] mb-2">
              Quick Links
            </h3>
            <div className="w-6 h-[1px] bg-white/30 mb-5" />
            <ul className="space-y-2.5">
              <li>
                <button
                  type="button"
                  onClick={() => handleCategoryClick('new-arrivals')}
                  className="group inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-[#fafaf9] transition-colors duration-200 cursor-pointer"
                >
                  <span>New Arrivals</span>
                  <ArrowUpRight className="h-3 w-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleCategoryClick('prime-drop')}
                  className="group inline-flex items-center gap-1.5 text-sm text-[#fafaf9] hover:text-zinc-200 transition-colors duration-200 font-semibold cursor-pointer"
                >
                  <span>Prime Drop</span>
                  <ArrowUpRight className="h-3 w-3 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleCategoryClick('women')}
                  className="text-sm text-zinc-400 hover:text-[#fafaf9] transition-colors duration-200 cursor-pointer"
                >
                  Shop Women
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleCategoryClick('men')}
                  className="text-sm text-zinc-400 hover:text-[#fafaf9] transition-colors duration-200 cursor-pointer"
                >
                  Shop Men
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleCategoryClick('shoes')}
                  className="text-sm text-zinc-400 hover:text-[#fafaf9] transition-colors duration-200 cursor-pointer"
                >
                  Shoes
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleCategoryClick('accessories')}
                  className="text-sm text-zinc-400 hover:text-[#fafaf9] transition-colors duration-200 cursor-pointer"
                >
                  Accessories
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleCategoryClick('belt')}
                  className="text-sm text-zinc-400 hover:text-[#fafaf9] transition-colors duration-200 cursor-pointer"
                >
                  Belt
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleCategoryClick('kids')}
                  className="text-sm text-zinc-400 hover:text-[#fafaf9] transition-colors duration-200 cursor-pointer"
                >
                  Kids
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Customer Service */}
          <div className="lg:col-span-2">
            <h3 className="text-[11px] font-bold text-[#fafaf9] uppercase tracking-[0.22em] mb-2">
              Customer Service
            </h3>
            <div className="w-6 h-[1px] bg-white/30 mb-5" />
            <ul className="space-y-2.5">
              <li>
                <span className="text-sm text-zinc-400 hover:text-[#fafaf9] cursor-pointer transition-colors duration-200">
                  Track Your Order
                </span>
              </li>
              <li>
                <span className="text-sm text-zinc-400 hover:text-[#fafaf9] cursor-pointer transition-colors duration-200">
                  Shipping &amp; Delivery
                </span>
              </li>
              <li>
                <span className="text-sm text-zinc-400 hover:text-[#fafaf9] cursor-pointer transition-colors duration-200">
                  Returns &amp; Refunds
                </span>
              </li>
              <li>
                <span className="text-sm text-zinc-400 hover:text-[#fafaf9] cursor-pointer transition-colors duration-200">
                  FAQs
                </span>
              </li>
              <li>
                <span className="text-sm text-zinc-400 hover:text-[#fafaf9] cursor-pointer transition-colors duration-200">
                  Size Guide
                </span>
              </li>
            </ul>
          </div>

          {/* Column 4: Newsletter */}
          <div className="lg:col-span-4">
            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-5 sm:p-6">
              <h3 className="text-[11px] font-bold text-[#fafaf9] uppercase tracking-[0.22em] mb-2">
                Subscribe to Our Newsletter
              </h3>
              <div className="w-6 h-[1px] bg-white/30 mb-4" />
              <form onSubmit={handleSubscribe} className="space-y-3">
                <div className="flex gap-2">
                  <Input
                    type="email"
                    placeholder="Enter your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-11 bg-[#141417] border-white/15 text-[#fafaf9] placeholder:text-zinc-500 rounded-xl text-sm focus:border-white/50 focus:ring-white/10 flex-1"
                    required
                  />
                  <Button
                    type="submit"
                    className="h-11 bg-[#fafaf9] hover:bg-zinc-200 text-[#0c0c0e] font-bold rounded-xl px-4 shrink-0 transition-all duration-200 cursor-pointer"
                    aria-label="Subscribe"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </form>
              {subscribed && (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-xs text-emerald-400 mt-2.5 font-medium"
                >
                  Thank you for subscribing!
                </motion.p>
              )}
              <div className="mt-4 pt-3.5 border-t border-white/10">
                <p className="text-xs text-zinc-500 leading-relaxed">
                  By subscribing, you agree to our Privacy Policy and consent to receive marketing emails from GBB Fashion.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="relative border-t border-white/10 bg-black/30">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-5 space-y-3">
          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-zinc-500 order-1 sm:order-none">
              &copy; {new Date().getFullYear()} GBB Fashion. All rights reserved.
            </p>
            <div className="flex items-center gap-5 text-xs text-zinc-500 order-3 sm:order-none">
              <span className="hover:text-[#fafaf9] cursor-pointer transition-colors duration-200">
                Privacy Policy
              </span>
              <span className="hover:text-[#fafaf9] cursor-pointer transition-colors duration-200">
                Terms of Service
              </span>
            </div>
          </div>
          {developerCredit ? (
            <p className="text-xs text-zinc-500 text-center">
              Developed by:{' '}
              <span className="text-zinc-300 font-medium">
                {developerCredit.replace(/^developed by:?\s*/i, '')}
              </span>
            </p>
          ) : null}
        </div>
      </div>
    </footer>
  )
}
