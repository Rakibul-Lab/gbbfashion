'use client'

import { motion } from 'framer-motion'
import { Truck, ShieldCheck, Tag, Headphones } from 'lucide-react'

const features = [
  {
    code: '01',
    icon: Truck,
    title: 'Nationwide Shipping',
    description:
      'Fast, tracked delivery right to your doorstep across the country within 3–5 business days.',
  },
  {
    code: '02',
    icon: ShieldCheck,
    title: 'Money Back Guarantee',
    description:
      'Not satisfied? Return within 7 days for a full refund. No questions asked.',
  },
  {
    code: '03',
    icon: Tag,
    title: 'Exclusive Offers',
    description:
      'Save big with seasonal deals and limited-time discounts on premium collections.',
  },
  {
    code: '04',
    icon: Headphones,
    title: 'Customer Support',
    description:
      'Our dedicated team is here to help you with any questions or concerns.',
  },
]

export function TrustBar() {
  return (
    <section className="py-12 sm:py-16 bg-[#f7f6f3] border-t border-stone-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-white border border-stone-200/90 shadow-[0_20px_50px_-24px_rgba(12,12,14,0.12)] overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-200/80">
            {features.map((feature, index) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.08, duration: 0.4 }}
                className="group relative p-6 sm:p-7 lg:p-8 flex flex-col justify-between transition-colors duration-300 hover:bg-stone-50/70"
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#121214] text-[#fafaf9] shadow-sm transition-transform duration-300 group-hover:scale-105">
                      <feature.icon className="h-4 w-4" />
                    </div>
                    <span className="text-[10px] font-semibold tracking-[0.22em] text-stone-400">
                      {feature.code}
                    </span>
                  </div>

                  <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#121214] mb-2">
                    {feature.title}
                  </h3>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    {feature.description}
                  </p>
                </div>

                {/* Subtle bottom editorial rule on hover */}
                <div className="mt-5 h-[1.5px] w-8 bg-stone-200 group-hover:w-16 group-hover:bg-[#121214] transition-all duration-300" />
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
