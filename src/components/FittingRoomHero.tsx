'use client'

import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  ShoppingBag, 
  ArrowRight, 
  Sparkles, 
  Check, 
  ShieldCheck, 
  Award, 
  Tag, 
  ChevronRight,
  Clock,
  MapPin,
  Eye,
  SlidersHorizontal,
  Flame
} from 'lucide-react'
import { useStore } from '@/lib/store'
import { useShopNavigation } from '@/hooks/use-shop-navigation'
import { toast } from 'sonner'

export interface BoutiqueOutletPiece {
  id: string
  shelfId: string
  title: string
  subtitle: string
  collection: string
  colorway: string
  outletPrice: number
  retailPrice: number
  discountPercent: number
  badge: string
  stockCount: number
  leatherType: string
  dimensions: string
  hardware: string
  image: string
  slug: string
  hotspots: {
    x: number // percentage
    y: number // percentage
    title: string
    description: string
  }[]
}

export const OUTLET_PIECES: BoutiqueOutletPiece[] = [
  {
    id: 'dumpling-bag',
    shelfId: 'PLINTH 01',
    title: 'GBB Prime Calfskin Dumpling Bag',
    subtitle: 'Sculpted cloud silhouette with gold clasp',
    collection: 'Signature Archive',
    colorway: 'Cognac Saddle Brown',
    outletPrice: 14990,
    retailPrice: 24990,
    discountPercent: 40,
    badge: 'Atelier Icon',
    stockCount: 3,
    leatherType: 'Full-Grain Tuscan Calfskin',
    dimensions: '32 × 18 × 12 cm',
    hardware: '24k Champagne Gold Dipped Brass',
    image: '/images/fitting-room/bag-dumpling-clean.png',
    slug: 'dumpling-bag',
    hotspots: [
      { x: 38, y: 34, title: 'Sculpted Top Fold', description: 'Hand-gathered cloud pleats in full-grain calfskin' },
      { x: 67, y: 48, title: 'Forged Clasp', description: 'Solid brass buckle dipped in 24k champagne gold' },
      { x: 50, y: 76, title: 'Structured Base', description: 'Double-thick bottom panel with protective studs' },
    ],
  },
  {
    id: 'briefcase',
    shelfId: 'PLINTH 02',
    title: 'Executive Burnished Leather Briefcase',
    subtitle: 'Dual-gusset business folio with brass lock',
    collection: 'Masterclass Vault',
    colorway: 'Espresso Hand-Burnished',
    outletPrice: 16500,
    retailPrice: 26000,
    discountPercent: 37,
    badge: 'Executive',
    stockCount: 2,
    leatherType: 'Hand-Burnished Bridle Leather',
    dimensions: '40 × 30 × 10 cm',
    hardware: 'Satin Brass Key Tumbler',
    image: '/images/fitting-room/bag-briefcase-clean.png',
    slug: 'men-messenger-bag',
    hotspots: [
      { x: 48, y: 26, title: 'Molded Grip', description: 'Triple-layer reinforced hand carry handle' },
      { x: 50, y: 54, title: 'Brass Lock', description: 'Custom keyed brass locking mechanism' },
      { x: 74, y: 68, title: 'Saddle Seam', description: 'Waxed hand-sewn stitching rated for decades' },
    ],
  },
  {
    id: 'twill-tote',
    shelfId: 'PLINTH 03',
    title: 'Structured Signature Leather Tote',
    subtitle: 'Architectural daily carry with burnished edge',
    collection: 'Runway Archive',
    colorway: 'Warm Honey & Black Trim',
    outletPrice: 9199,
    retailPrice: 15500,
    discountPercent: 41,
    badge: 'Editorial Choice',
    stockCount: 4,
    leatherType: 'Waxed Vegetable-Tanned Cowhide',
    dimensions: '36 × 28 × 14 cm',
    hardware: 'Brushed Light Champagne Gold',
    image: '/images/fitting-room/bag-twill-clean.png',
    slug: 'twill-bag',
    hotspots: [
      { x: 42, y: 32, title: 'Drop Handles', description: 'Reinforced dual straps with hand-painted edges' },
      { x: 54, y: 58, title: 'Architectural Gusset', description: 'Structured side panels that never sag' },
      { x: 30, y: 74, title: 'Waxed Base', description: 'Scratch-resistant protective leather treatment' },
    ],
  },
  {
    id: 'duffle-bag',
    shelfId: 'PLINTH 04',
    title: 'Rich Mahogany Leather Travel Duffle',
    subtitle: 'Cabin-size weekender with reinforced base',
    collection: 'Weekender Vault',
    colorway: 'Rich Mahogany Pull-Up',
    outletPrice: 12500,
    retailPrice: 19500,
    discountPercent: 36,
    badge: 'Vault Highlight',
    stockCount: 2,
    leatherType: 'Heavy Full-Grain Pull-Up Leather',
    dimensions: '52 × 30 × 26 cm',
    hardware: 'Antiqued Gunmetal Brass',
    image: '/images/fitting-room/bag-duffle-clean.png',
    slug: 'duffle-bag',
    hotspots: [
      { x: 35, y: 38, title: 'Continuous Webbing', description: 'Leather wraps fully underneath the luggage base' },
      { x: 70, y: 44, title: 'Heavy Duty Zip', description: 'Oversized two-way brass zip with leather pullers' },
      { x: 50, y: 80, title: 'Protective Base', description: 'Six brass feet with corner edge binding' },
    ],
  },
  {
    id: 'shoulder-bag',
    shelfId: 'PLINTH 05',
    title: 'Pebbled Ivory Texture Shoulder Bag',
    subtitle: 'Ergonomic crescent curve with custom clasp',
    collection: 'Atelier Signature',
    colorway: 'Ivory Pebble Leather',
    outletPrice: 6899,
    retailPrice: 11200,
    discountPercent: 38,
    badge: 'Signature',
    stockCount: 3,
    leatherType: 'Pebbled Tuscan Cowhide',
    dimensions: '29 × 22 × 9 cm',
    hardware: 'Satin Champagne Gold Clasp',
    image: '/images/fitting-room/bag-shoulder-clean.png',
    slug: 'shoulder-bag',
    hotspots: [
      { x: 40, y: 30, title: 'Crescent Curve', description: 'Ergonomically draped shoulder fit' },
      { x: 60, y: 55, title: 'Custom Clasp', description: 'Precision-machined magnetic closure' },
      { x: 45, y: 75, title: 'Pebble Grain', description: 'Rich natural pebbled texture resistant to wear' },
    ],
  },
]

export interface FittingRoomHeroProps {
  className?: string
}

export function FittingRoomHero({ className = '' }: FittingRoomHeroProps) {
  const { addToCart } = useStore()
  const { goToShop, goToProduct } = useShopNavigation()
  const [selectedPiece, setSelectedPiece] = useState<BoutiqueOutletPiece>(OUTLET_PIECES[0])
  const [activeHotspot, setActiveHotspot] = useState<number | null>(null)

  const handleAddToCart = () => {
    addToCart(
      {
        productId: selectedPiece.id,
        name: selectedPiece.title,
        price: selectedPiece.outletPrice,
        image: selectedPiece.image,
      },
      1
    )
    toast.success('Added to Bag at Outlet Price!', {
      description: `${selectedPiece.title} (৳${selectedPiece.outletPrice.toLocaleString()})`,
    })
  }

  return (
    <section
      className={`relative w-full bg-[#fdfbf7] text-stone-900 overflow-hidden select-none border-b border-stone-200/90 ${className}`}
    >
      {/* ARCHITECTURAL BOUTIQUE WALL AMBIANCE */}
      {/* Directional Warm Gallery Spotlight from top right */}
      <div 
        className="pointer-events-none absolute -top-24 right-1/4 w-[850px] h-[650px] bg-gradient-to-b from-amber-200/30 via-amber-100/10 to-transparent blur-[120px] rounded-full"
        aria-hidden="true"
      />
      {/* Secondary Soft Ambient Fill from top left */}
      <div 
        className="pointer-events-none absolute -top-40 left-0 w-[600px] h-[500px] bg-gradient-to-br from-stone-200/40 via-amber-50/20 to-transparent blur-[140px] rounded-full"
        aria-hidden="true"
      />

      {/* Subtle Micro-Fluted Architectural Wall Grooves */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.25]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to right, rgba(120, 113, 108, 0.04) 0px, rgba(120, 113, 108, 0.04) 1px, transparent 1px, transparent 48px)',
        }}
        aria-hidden="true"
      />

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-14 lg:py-14 relative z-10">
        
        {/* BOUTIQUE OUTLET HEADER BAR */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 mb-8 border-b border-stone-200/80">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-600 animate-pulse" />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-black uppercase tracking-[0.22em] text-stone-900">
                  GBB Flagship Outlet Atelier
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 text-[10px] font-bold uppercase tracking-wider border border-amber-500/20">
                  Vault Archive
                </span>
              </div>
              <p className="text-[11px] text-stone-500 tracking-wide font-medium mt-0.5">
                Authentic Full-Grain Leather • Direct From Atelier Vault • Dhaka, Bangladesh
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-stone-600 text-[11px] font-medium">
            <div className="flex items-center gap-1.5 bg-white/90 px-3.5 py-1.5 rounded-full border border-stone-200/90 shadow-xs">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>Vault Allocation: Real-Time</span>
            </div>
            <div className="hidden md:flex items-center gap-1.5 bg-white/90 px-3.5 py-1.5 rounded-full border border-stone-200/90 shadow-xs">
              <MapPin className="w-3.5 h-3.5 text-stone-600" />
              <span>Flagship Showroom Stock</span>
            </div>
          </div>
        </div>

        {/* MAIN LUXURY SHOWROOM GRID: 2 COLUMNS */}
        <div className="grid grid-cols-1 lg:grid-cols-[480px_1fr] items-center gap-10 lg:gap-14 min-h-[580px]">
          
          {/* COLUMN 1: EDITORIAL OUTLET STORY, PRICING & CONVERSION */}
          <div className="flex flex-col items-start z-20">
            
            {/* Exclusive Archive Badge */}
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-900 text-[11px] font-bold tracking-wider uppercase mb-4"
            >
              <Sparkles className="w-3 h-3 text-amber-600" />
              <span>{selectedPiece.badge} • Save {selectedPiece.discountPercent}%</span>
            </motion.div>

            {/* High-Impact Luxury Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-4xl sm:text-5xl lg:text-[3.2rem] font-serif tracking-tight text-stone-950 leading-[1.08] mb-3.5"
            >
              Flagship Luxury. <br />
              <span className="italic font-normal text-amber-800">
                Outlet Exclusivity.
              </span>
            </motion.h1>

            {/* Subtitle */}
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="text-stone-600 text-sm sm:text-base leading-relaxed mb-6 font-normal max-w-md"
            >
              Discover archival masterworks, runway prototypes, and signature full-grain leather 
              silhouettes presented at exclusive boutique outlet pricing.
            </motion.p>

            {/* ACTIVE OUTLET PIECE STATUS CARD */}
            <motion.div
              key={selectedPiece.id}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35 }}
              className="w-full bg-white/95 backdrop-blur-md rounded-2xl p-5 border border-stone-200/90 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.06)] mb-6"
            >
              <div className="flex items-start justify-between gap-3 mb-2">
                <div>
                  <span className="text-[10px] font-bold tracking-widest uppercase text-stone-400">
                    {selectedPiece.collection} • {selectedPiece.shelfId}
                  </span>
                  <h3 className="text-base sm:text-lg font-bold text-stone-950 leading-snug">
                    {selectedPiece.title}
                  </h3>
                  <p className="text-xs text-stone-500 font-medium mt-0.5">
                    {selectedPiece.colorway} • {selectedPiece.leatherType}
                  </p>
                </div>

                {/* Stock Indicator */}
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse" />
                  <span>{selectedPiece.stockCount} in Vault</span>
                </div>
              </div>

              {/* Pricing Architecture */}
              <div className="pt-3 border-t border-stone-100 flex items-baseline justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-stone-400 block tracking-wider">
                    Outlet Price
                  </span>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-2xl font-black text-amber-800 tracking-tight font-serif">
                      ৳{selectedPiece.outletPrice.toLocaleString()}
                    </span>
                    <span className="text-xs text-stone-400 line-through">
                      ৳{selectedPiece.retailPrice.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 inline-block">
                    Save ৳{(selectedPiece.retailPrice - selectedPiece.outletPrice).toLocaleString()} ({selectedPiece.discountPercent}% OFF)
                  </span>
                </div>
              </div>
            </motion.div>

            {/* ACTION BUTTONS */}
            <div className="flex flex-wrap items-center gap-3 w-full mb-6">
              <button
                type="button"
                onClick={handleAddToCart}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-stone-950 hover:bg-stone-800 text-white text-xs font-bold tracking-wide shadow-md hover:shadow-xl transition-all duration-300 active:scale-95 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4 text-amber-400" />
                <span>Acquire Piece • ৳{selectedPiece.outletPrice.toLocaleString()}</span>
              </button>

              <button
                type="button"
                onClick={() => goToProduct(selectedPiece.slug)}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-3.5 rounded-xl bg-white hover:bg-stone-50 text-stone-900 border border-stone-300 text-xs font-bold tracking-wide shadow-xs hover:shadow-md transition-all duration-300 active:scale-95 cursor-pointer"
              >
                <span>Inspect Silhouette</span>
                <ChevronRight className="w-3.5 h-3.5 text-stone-500" />
              </button>
            </div>

            {/* OUTLET ASSURANCES */}
            <div className="grid grid-cols-2 gap-3 pt-4 border-t border-stone-200/80 w-full max-w-md text-[11px] text-stone-600">
              <div className="flex items-center gap-2">
                <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Certified Genuine Leather</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>White-Glove Delivery Included</span>
              </div>
            </div>

          </div>

          {/* COLUMN 2: ARCHITECTURAL GALLERY ALCOVE, SPOTLIGHT & TRAVERTINE PLINTH */}
          <div className="flex flex-col items-center">
            
            {/* THE ARCHITECTURAL GALLERY NICHE */}
            <div className="relative w-full max-w-[540px] aspect-[1/1] sm:aspect-[4/3.7] rounded-[2.5rem] bg-gradient-to-b from-[#f5f1ea] via-[#efeae1] to-[#e7e1d5] p-6 sm:p-8 flex items-center justify-center border border-stone-300/80 shadow-[inset_0_4px_28px_rgba(0,0,0,0.06),0_24px_50px_-15px_rgba(0,0,0,0.08)] overflow-hidden">
              
              {/* Overhead Directional Gallery Spotlight */}
              <div className="absolute top-0 inset-x-0 h-32 bg-gradient-to-b from-stone-900/10 to-transparent pointer-events-none" />
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-80 h-80 bg-radial from-amber-200/50 via-amber-300/15 to-transparent blur-2xl pointer-events-none" />

              {/* Gallery Sconce Trim */}
              <div className="absolute top-4 left-1/2 -translate-x-1/2 w-56 h-3 rounded-full bg-gradient-to-r from-transparent via-amber-400/35 to-transparent blur-xs pointer-events-none" />

              {/* HONED TRAVERTINE STONE PEDESTAL PLINTH */}
              <div className="absolute bottom-6 sm:bottom-8 left-1/2 -translate-x-1/2 w-4/5 max-w-[420px] pointer-events-none select-none z-10">
                {/* Floor Ambient Occlusion Shadow */}
                <div className="w-full h-8 bg-radial from-stone-950/25 via-stone-900/10 to-transparent rounded-full blur-lg transform translate-y-3" />
                
                {/* Plinth Extruded Edge in Honed Travertine & Champagne Gold Rim */}
                <div className="relative w-full h-11 rounded-[100%] bg-gradient-to-b from-amber-200 via-stone-300 to-stone-400 shadow-[0_12px_28px_rgba(0,0,0,0.18)] p-[1.5px]">
                  {/* Plinth Top Polished Marble Surface */}
                  <div className="w-full h-full rounded-[100%] bg-gradient-to-tr from-[#ece7de] via-[#faf8f5] to-[#ffffff] shadow-inner flex items-center justify-center overflow-hidden border border-white/90">
                    <div className="w-2/3 h-2/3 rounded-[100%] bg-gradient-to-r from-amber-900/5 via-stone-900/10 to-amber-900/5 blur-xs" />
                  </div>
                </div>
              </div>

              {/* CENTERPIECE: THE FEATURED LUXURY LEATHER BAG */}
              <div className="relative z-20 w-4/5 max-w-[340px] aspect-square flex items-center justify-center mb-6">
                
                {/* Contact Shadow directly under the leather bag */}
                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-48 sm:w-56 h-8 bg-radial from-stone-950/40 via-stone-900/15 to-transparent rounded-full blur-md pointer-events-none" />

                {/* Animated Bag Crossfade with Subtle Elevation */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={selectedPiece.id}
                    initial={{ opacity: 0, scale: 0.9, y: 12 }}
                    animate={{ 
                      opacity: 1, 
                      scale: 1, 
                      y: [0, -6, 0] 
                    }}
                    exit={{ opacity: 0, scale: 0.92, y: -12 }}
                    transition={{
                      opacity: { duration: 0.35 },
                      scale: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
                      y: { duration: 4.5, repeat: Infinity, ease: 'easeInOut' },
                    }}
                    className="relative w-full h-full flex items-center justify-center filter drop-shadow-[0_20px_32px_rgba(0,0,0,0.32)]"
                  >
                    <img
                      src={selectedPiece.image}
                      alt={selectedPiece.title}
                      className="w-full h-full object-contain pointer-events-none select-none transition-transform duration-300 hover:scale-104"
                    />

                    {/* Specular Light Gleam on Hardware */}
                    <motion.div
                      animate={{ opacity: [0, 1, 0], scale: [0.8, 1.25, 0.8] }}
                      transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute top-1/3 right-1/4 pointer-events-none"
                    >
                      <Sparkles className="w-5 h-5 text-amber-400 drop-shadow-[0_0_8px_rgba(245,158,11,0.8)]" />
                    </motion.div>
                  </motion.div>
                </AnimatePresence>

                {/* INTERACTIVE CRAFTSMANSHIP HOTSPOTS ON THE DISPLAYED BAG */}
                {selectedPiece.hotspots.map((spot, idx) => (
                  <div
                    key={idx}
                    style={{
                      position: 'absolute',
                      top: `${spot.y}%`,
                      left: `${spot.x}%`,
                    }}
                    className="z-30"
                  >
                    <button
                      type="button"
                      onClick={() => setActiveHotspot(activeHotspot === idx ? null : idx)}
                      onMouseEnter={() => setActiveHotspot(idx)}
                      onMouseLeave={() => setActiveHotspot(null)}
                      className="relative w-5 h-5 rounded-full bg-white/95 text-stone-900 border border-stone-300 shadow-md flex items-center justify-center text-[10px] font-bold hover:scale-125 transition-transform cursor-pointer"
                      aria-label={`View ${spot.title}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                      <span className="absolute -inset-1 rounded-full border border-amber-500/40 animate-ping pointer-events-none" />
                    </button>

                    {/* Hotspot Floating Detail Card */}
                    <AnimatePresence>
                      {activeHotspot === idx && (
                        <motion.div
                          initial={{ opacity: 0, y: 8, scale: 0.9 }}
                          animate={{ opacity: 1, y: -8, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.9 }}
                          className="absolute bottom-full left-1/2 -translate-x-1/2 w-48 p-2.5 rounded-xl bg-stone-950/95 text-white backdrop-blur-md shadow-2xl border border-white/10 z-40 pointer-events-none"
                        >
                          <span className="block text-[11px] font-bold text-amber-400 mb-0.5">
                            {spot.title}
                          </span>
                          <span className="block text-[10px] text-stone-300 leading-tight">
                            {spot.description}
                          </span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ))}
              </div>

              {/* Boutique Alcove Serial Tag Plaque */}
              <div className="absolute top-4 right-4 z-20">
                <span className="px-2.5 py-1 rounded-md bg-stone-900/80 text-white/90 text-[9px] font-mono tracking-wider backdrop-blur-md border border-white/10">
                  {selectedPiece.shelfId}
                </span>
              </div>
            </div>

            {/* CURATED BOUTIQUE DISPLAY SHELF (INTERACTIVE PEDESTAL SELECTOR) */}
            <div className="w-full mt-5">
              <div className="flex items-center justify-between mb-2.5 px-1">
                <span className="text-[10px] font-bold uppercase tracking-widest text-stone-500">
                  Outlet Display Pedestals • Select To Inspect
                </span>
                <span className="text-[10px] font-semibold text-amber-700">
                  {OUTLET_PIECES.length} Vault Silhouettes
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 w-full">
                {OUTLET_PIECES.map((piece) => {
                  const isSelected = selectedPiece.id === piece.id
                  return (
                    <button
                      key={piece.id}
                      type="button"
                      onClick={() => {
                        setSelectedPiece(piece)
                        setActiveHotspot(null)
                      }}
                      className={`relative p-2 rounded-xl text-left transition-all duration-300 cursor-pointer border ${
                        isSelected
                          ? 'bg-white shadow-md border-amber-500 ring-2 ring-amber-500/20'
                          : 'bg-white/70 hover:bg-white border-stone-200/80 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <div className="w-full aspect-square rounded-lg bg-stone-100/70 p-1.5 mb-1.5 flex items-center justify-center overflow-hidden">
                        <img
                          src={piece.image}
                          alt={piece.title}
                          className="w-full h-full object-contain filter drop-shadow-xs transition-transform duration-300 hover:scale-105"
                        />
                      </div>
                      <p className="text-[10px] font-bold text-stone-900 truncate">
                        {piece.title}
                      </p>
                      <div className="flex items-baseline gap-1 mt-0.5">
                        <span className="text-xs font-black text-amber-800">
                          ৳{piece.outletPrice.toLocaleString()}
                        </span>
                        <span className="text-[9px] text-stone-400 line-through">
                          ৳{piece.retailPrice.toLocaleString()}
                        </span>
                      </div>
                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 w-3.5 h-3.5 rounded-full bg-amber-500 text-stone-950 flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

          </div>

        </div>

      </div>
    </section>
  )
}

export default FittingRoomHero
