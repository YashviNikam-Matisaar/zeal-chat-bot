import { useState } from 'react'
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native'
import { LineChart, PieChart } from 'react-native-gifted-charts'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { Row } from './api'

const COLORS = ['#f59e0b', '#3b82f6', '#10b981', '#f43f5e', '#8b5cf6', '#94a3b8']
const pretty = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
const show = (v: unknown) => typeof v === 'number' ? v.toLocaleString('en-IN') : String(v ?? '-')
const isNumber = (v: unknown) => v !== null && v !== '' && typeof v !== 'boolean' && !isNaN(Number(v))

const shorten = (label: string, n = 8) => {
  const date = label.match(/^\d{4}-(\d{2})-(\d{2})/)
  const text = date ? `${date[2]}/${date[1]}` : label
  return text.length > n ? `${text.slice(0, n - 1)}…` : text
}

function Chart({ type, points, width }: { type: string, points: { label: string, value: number }[], width: number }) {
  const total = points.reduce((sum, p) => sum + p.value, 0) || 1

  if (type === 'bar')
    return (
      <>
        {points.map((p, i) => (
          <View key={i} style={{ marginBottom: 10 }}>
            <View style={styles.legendRow}>
              <Text style={[styles.small, { flex: 1 }]} numberOfLines={1}>{p.label}</Text>
              <Text style={styles.value}>{show(p.value)}</Text>
            </View>
            <View style={styles.track}><View style={[styles.bar, { width: `${Math.max(p.value / Math.max(...points.map(x => x.value), 1) * 100, 2)}%` }]} /></View>
          </View>
        ))}
      </>
    )

  if (type === 'pie') {
    const sorted = [...points].sort((a, b) => b.value - a.value)
    const others = sorted.slice(5).reduce((sum, p) => sum + p.value, 0)
    const slices = [...sorted.slice(0, 5), ...(sorted.length > 5 ? [{ label: 'Others', value: others }] : [])]
    return (
      <View style={{ alignItems: 'center' }}>
        <PieChart
          donut
          data={slices.map((p, i) => ({ value: p.value, color: COLORS[i] }))}
          radius={Math.min(width / 3.2, 90)}
          innerRadius={Math.min(width / 5.5, 52)}
          centerLabelComponent={() => <Text style={styles.big}>{show(total)}</Text>}
        />
        <View style={{ alignSelf: 'stretch', marginTop: 12 }}>
          {slices.map((p, i) => (
            <View key={i} style={styles.legendRow}>
              <View style={[styles.dot, { backgroundColor: COLORS[i] }]} />
              <Text style={[styles.small, { flex: 1 }]} numberOfLines={1}>{p.label}</Text>
              <Text style={styles.value}>{show(p.value)} · {Math.round(p.value / total * 100)}%</Text>
            </View>
          ))}
        </View>
      </View>
    )
  }

  // Line and area: fit the card for a few points, scroll sideways for many
  const spacing = Math.max(46, (width - 56) / Math.min(points.length, 6))
  return (
    <LineChart
      areaChart={type === 'area'}
      data={points.map(p => ({ ...p, label: shorten(p.label) }))}
      width={width - 44}
      height={160}
      spacing={spacing}
      initialSpacing={12}
      endSpacing={12}
      yAxisLabelWidth={34}
      noOfSections={4}
      hideRules
      curved
      thickness={2}
      color="#2563eb"
      dataPointsColor="#2563eb"
      dataPointsRadius={3}
      startFillColor="#2563eb"
      startOpacity={0.25}
      endOpacity={0.02}
      xAxisLabelTextStyle={styles.axis}
      yAxisTextStyle={styles.axis}
    />
  )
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
  bar: { height: 8, borderRadius: 4, backgroundColor: '#2563eb' },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { flexGrow: 1, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#fff' },
  big: { fontSize: 24, fontWeight: '700', color: '#0f172a' },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tab: { color: '#64748b', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: '#f1f5f9', overflow: 'hidden' },
  tabOn: { color: '#2563eb', fontWeight: '700', paddingVertical: 8, backgroundColor: '#eaf0ff' },
  legendRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  value: { fontSize: 12, fontWeight: '700', color: '#0f172a', marginLeft: 8 },
  track: { height: 8, borderRadius: 4, backgroundColor: '#eef2f7', marginTop: 3 },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#e2e8f0' },
  cell: { width: 110, padding: 6, fontSize: 12, color: '#0f172a' },
})
