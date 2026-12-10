import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { getSiteSettings, saveSiteSettings } from '@/lib/site-settings'
import { normalizeSmsSettings } from '@/lib/sms-settings'

export async function GET() {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user || session.user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const settings = await getSiteSettings()
    return NextResponse.json(settings.sms, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('Admin SMS settings GET error:', error)
    return NextResponse.json(
      { error: 'Failed to load SMS settings' },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user || session.user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const body = await request.json()
    const nextSms = normalizeSmsSettings(body)
    const saved = await saveSiteSettings({ sms: nextSms })
    return NextResponse.json(saved.sms)
  } catch (error) {
    console.error('Admin SMS settings PUT error:', error)
    return NextResponse.json(
      { error: 'Failed to save SMS settings' },
      { status: 500 }
    )
  }
}
