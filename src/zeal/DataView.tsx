import { useState } from 'react'
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native'
import { LineChart, PieChart } from 'react-native-gifted-charts'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { Row } from './api'

const COLORS = ['#f59e0b', '#3b82f6', '#10b981', '#f43f5e', '#8b5cf6', '#94a3b8']
const pretty = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
const show = (v: unknown) => typeof v === 'number' ? v.toLocaleString('en-IN') : String(v ?? '-')
const isNumber = (v: unknown) => v !== null && v !== '' && typeof v !== 'boolean' && !isNaN(Number(v))

function Chart({ type, points, width }: { type: string, points: { label: string, value: number }[], width: number }) {
  if (type === 'bar') {
    const max = Math.max(...points.map(p => p.value), 1)
    return <>{points.map((p, i) => (
      <View key={i} style={{ marginBottom: 8 }}>
        <Text style={styles.small}>{p.label}: {show(p.value)}</Text>
        <View style={[styles.bar, { width: `${Math.max(p.value / max * 100, 1)}%` }]} />
      </View>
    ))}</>
  }

  if (type === 'pie') {
    const sorted = [...points].sort((a, b) => b.value - a.value)
    const others = sorted.slice(5).reduce((sum, p) => sum + p.value, 0)
    const slices = [...sorted.slice(0, 5), ...(sorted.length > 5 ? [{ label: 'Others', value: others }] : [])]
    return (
      <View style={{ alignItems: 'center' }}>
        <PieChart data={slices.map((p, i) => ({ value: p.value, color: COLORS[i] }))} radius={Math.min(width / 3, 110)} />
        {slices.map((p, i) => (
          <Text key={i} style={[styles.small, { alignSelf: 'flex-start' }]}>
            <Text style={{ color: COLORS[i] }}>● </Text>{p.label}: {show(p.value)}
          </Text>
        ))}
      </View>
    )
  }

  return <LineChart areaChart={type === 'area'} data={points} width={width - 50} spacing={56} color="#2563eb"
    dataPointsColor="#2563eb" startFillColor="#2563eb" startOpacity={0.3} endOpacity={0.05}
    xAxisLabelTextStyle={styles.axis} yAxisTextStyle={styles.axis} />
}

function Content({ rows, width, limit }: { rows: Row[], width: number, limit: number }) {
  const keys = Object.keys(rows[0])
  const numeric = keys.filter(k => !/(^|_)id$|Id$|phone|mobile|pin/i.test(k) && rows.every(r => isNumber(r[k])))
  const label = keys.find(k => !numeric.includes(k) && rows.some(r => !isNumber(r[k])))
  const canChart = !!label && numeric.length > 0 && rows.length > 1
  const trend = !!label && /date|day|week|month|year/i.test(label)
  const [type, setType] = useState(trend ? 'line' : 'bar')

  // One row of numbers: show as number cards
  if (rows.length === 1 && numeric.length)
    return (
      <View style={styles.cards}>
        {keys.map(k => (
          <View key={k} style={styles.card}>
            <Text style={styles.big}>{show(rows[0][k])}</Text>
            <Text style={styles.small}>{pretty(k)}</Text>
          </View>
        ))}
      </View>
    )

  const points = canChart
    ? rows.slice(0, limit).map(r => ({ label: String(r[label!] ?? '-'), value: Number(r[numeric[0]]) }))
    : []

  return (
    <View>
      {canChart && (
        <>
          <View style={styles.tabs}>
            {['bar', 'line', 'area', 'pie'].map(t => (
              <TouchableOpacity key={t} onPress={() => setType(t)} hitSlop={8}>
                <Text style={[styles.tab, type === t && styles.tabOn]}>{pretty(t)}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Chart type={type} points={points} width={width} />
        </>
      )}
      <ScrollView horizontal>
        <View>
          {[null, ...rows.slice(0, limit)].map((row, i) => (
            <View key={i} style={styles.row}>
              {keys.map(k => (
                <Text key={k} numberOfLines={2} style={[styles.cell, !row && { fontWeight: '700' }]}>
                  {row ? show(row[k]) : pretty(k)}
                </Text>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
      {rows.length > limit && <Text style={styles.small}>Showing {limit} of {rows.length}</Text>}
    </View>
  )
}

export default function DataView({ rows }: { rows: Row[] }) {
  const { width } = useWindowDimensions()
  const [open, setOpen] = useState(false)

  const cardWidth = Math.min(Math.max(width - 72, 240), 560)
  const chartWidth = Math.min(Math.max(width - 92, 220), 540)

  return (
    <View style={{ width: cardWidth, padding: 10 }}>
      <Content rows={rows} width={chartWidth} limit={8} />
      <TouchableOpacity onPress={() => setOpen(true)}><Text style={styles.tabOn}>Expand</Text></TouchableOpacity>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, padding: 16, backgroundColor: '#fff' }}>
          <TouchableOpacity onPress={() => setOpen(false)}><Text style={styles.tabOn}>Close</Text></TouchableOpacity>
          <ScrollView>{open && <Content rows={rows} width={width - 32} limit={100} />}</ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  small: { fontSize: 12, color: '#475569', marginTop: 2 },
  axis: { fontSize: 10, color: '#64748b' },
  bar: { height: 10, borderRadius: 5, backgroundColor: '#2563eb', marginTop: 3 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { flexGrow: 1, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#fff' },
  big: { fontSize: 24, fontWeight: '700', color: '#0f172a' },
  tabs: { flexDirection: 'row', gap: 16, marginBottom: 12 },
  tab: { color: '#64748b' },
  tabOn: { color: '#2563eb', fontWeight: '700', paddingVertical: 8 },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#e2e8f0' },
  cell: { width: 110, padding: 6, fontSize: 12, color: '#0f172a' },
})
