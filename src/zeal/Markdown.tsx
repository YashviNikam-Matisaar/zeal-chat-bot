import { StyleSheet, Text, View } from 'react-native'

// Inline: **bold**, `code`
function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean).map((part, i) =>
        part.startsWith('**') ? <Text key={i} style={styles.bold}>{part.slice(2, -2)}</Text>
          : part.startsWith('`') ? <Text key={i} style={styles.code}>{part.slice(1, -1)}</Text>
          : part)}
    </>
  )
}

// The few Markdown parts the chatbot sends: headings, bullets, numbered lists, bold
export default function Markdown({ text }: { text: string }) {
   return (
    <View>
      {text.split('\n').map((line, i) => {
        if (!line.trim()) return <View key={i} style={{ height: 6 }} />
        const heading = line.match(/^#{1,6}\s+(.*)$/)
        const bullet = line.match(/^\s*[-*•]\s+(.*)$/)
        const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)$/)
        const body = heading?.[1] ?? bullet?.[1] ?? numbered?.[2] ?? line
        const content = <Text style={[styles.text, heading && styles.bold]}><Inline text={body} /></Text>

        // Normal lines: plain text, so the bubble sizes to the text
        if (!bullet && !numbered) return <View key={i}>{content}</View>

        return (
          <View key={i} style={styles.line}>
            <Text style={[styles.text, styles.mark]}>{bullet ? '•' : `${numbered![1]}.`}</Text>
            <View style={{ flexShrink: 1 }}>{content}</View>
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row' },
  text: { color: '#222936', fontSize: 15, lineHeight: 21 },
  mark: { width: 20 },
  bold: { fontWeight: '700' },
  code: { fontFamily: 'monospace', backgroundColor: '#f1f5f9' },
})
