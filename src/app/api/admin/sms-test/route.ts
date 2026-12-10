import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { sendOrderOtpSms } from '@/lib/sms'
import { normalizeSmsSettings } from '@/lib/sms-settings'

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user || session.user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const body = await request.json()
    const phone = String(body.phone || '').trim()
    if (!phone) {
      return NextResponse.json(
        { error: 'Please enter a test mobile number' },
        { status: 400 }
      )
    }

    const override = body.sms ? normalizeSmsSettings(body.sms) : undefined
    const result = await sendOrderOtpSms(phone, '123456', override)

    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: result.error || 'SMS gateway returned an error',
          status: result.status,
          responseText: result.responseText,
        },
        { status: 400 }
      )
    }

    return NextResponse.json({
      ok: true,
      status: result.status,
      responseText: result.responseText,
    })
  } catch (error) {
    console.error('Admin SMS test POST error:', error)
    return NextResponse.json(
      { ok: false, error: 'Failed to send test SMS' },
      { status: 500 }
    )
  }
}
