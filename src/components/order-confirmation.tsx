'use client'

import { useStore } from '@/lib/store'
import { orderStatusLabel } from '@/lib/order-status'
import { useCurrency } from '@/hooks/use-currency'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { motion } from 'framer-motion'
import { CheckCircle, Package, ArrowRight } from 'lucide-react'
import { useState, useEffect } from 'react'
import {
  paymentMethodLabel,
  paymentStatusLabel,
} from '@/lib/payment'
import { trackPurchase } from '@/lib/gtm'

interface OrderData {
  id: string
  customerName: string
  customerEmail: string
  totalAmount: number
  status: string
  paymentMethod?: string
  paymentStatus?: string
  sslCardType?: string | null
  items: Array<{
    id: string
    productName: string
    quantity: number
    price: number
  }>
  createdAt: string
}

export function OrderConfirmation() {
  const { orderId, setView, clearCart } = useStore()
  const { format } = useCurrency()
  const [order, setOrder] = useState<OrderData | null>(null)

  useEffect(() => {
    // Online payments land here after gateway redirect — clear cart once
    clearCart()
  }, [clearCart])

  useEffect(() => {
    if (orderId) {
      fetch(`/api/orders/${orderId}`)
        .then((res) => res.json())
        .then((data) => {
          if (!data || data.error || !data.id) return
          setOrder(data)
          trackPurchase({
            transaction_id: data.id,
            value: Number(data.totalAmount) || 0,
            items: Array.isArray(data.items)
              ? data.items.map(
                  (item: {
                    productId: string
                    productName: string
                    quantity: number
                    price: number
                  }) => ({
                    item_id: item.productId,
                    item_name: item.productName,
                    price: item.price,
                    quantity: item.quantity,
                  })
                )
              : [],
          })
        })
        .catch(console.error)
    }
  }, [orderId])

  const isCod = order?.paymentMethod === 'cod'
  const isPaid = order?.paymentStatus === 'paid'

  return (
    <section className="py-16 sm:py-24 bg-white min-h-[60vh]">
      <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="text-center"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
            className="mx-auto w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center mb-6"
          >
            <CheckCircle className="h-10 w-10 text-emerald-600" />
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="text-3xl font-bold text-slate-900"
          >
            {isPaid ? 'Payment successful!' : 'Order confirmed!'}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="mt-2 text-slate-500"
          >
            {isCod
              ? 'Thank you! Please keep cash ready for delivery.'
              : isPaid
                ? 'Your payment was received securely.'
                : 'Thank you for your purchase.'}
          </motion.p>
        </motion.div>

        {order && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
          >
            <Card className="rounded-xl border-slate-200 mt-8">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Package className="h-5 w-5 text-amber-700" />
                    <h2 className="text-lg font-semibold text-slate-900">Order Details</h2>
                  </div>
                  <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-amber-100 text-amber-700">
                    {orderStatusLabel(order.status)}
                  </span>
                </div>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Order ID</span>
                    <span className="font-mono text-slate-700">{order.id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Customer</span>
                    <span className="text-slate-700">{order.customerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Email</span>
                    <span className="text-slate-700">{order.customerEmail}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Payment</span>
                    <span className="text-slate-700">
                      {paymentMethodLabel(order.paymentMethod)} ·{' '}
                      {paymentStatusLabel(order.paymentStatus)}
                    </span>
                  </div>
                  {order.sslCardType ? (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Paid via</span>
                      <span className="text-slate-700">{order.sslCardType}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Date</span>
                    <span className="text-slate-700">
                      {new Date(order.createdAt).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                </div>

                <div className="border-t my-4" />

                <h3 className="text-sm font-semibold text-slate-900 mb-3">Items</h3>
                <div className="space-y-2">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex justify-between text-sm">
                      <span className="text-slate-600">
                        {item.productName} x{item.quantity}
                      </span>
                      <span className="font-medium text-slate-700">
                        {format(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="border-t my-4" />

                <div className="flex justify-between">
                  <span className="text-lg font-semibold text-slate-900">Total</span>
                  <span className="text-lg font-bold text-amber-700">
                    {format(order.totalAmount)}
                  </span>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className="text-center mt-8 flex flex-col sm:flex-row items-center justify-center gap-4"
        >
          <Button
            onClick={() => setView('shop')}
            className="bg-slate-900 hover:bg-slate-800 text-white rounded-xl"
          >
            Continue Shopping
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            onClick={() => setView('home')}
            className="rounded-xl border-slate-200"
          >
            Back to Home
          </Button>
        </motion.div>
      </div>
    </section>
  )
}
